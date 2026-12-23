-- Which month of each fixed cost was already dealt with: paid (entry or purchase) or skipped (neither).
create table public.recurring_posts (
  recurring_id uuid not null references public.recurring (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  month date not null,
  account_entry_id uuid references public.account_entries (id) on delete cascade,
  purchase_id uuid references public.purchases (id) on delete cascade,
  primary key (recurring_id, month)
);

alter table public.recurring_posts enable row level security;
create policy own_read on public.recurring_posts for select to authenticated using (user_id = auth.uid());
revoke all on public.recurring_posts from anon, authenticated;
grant select on public.recurring_posts to authenticated;

-- A deleted purchase is only marked, so its month is released here; a deleted account entry cascades.
create function private.release_post() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.recurring_posts where purchase_id = new.id;
  return new;
end $$;
create trigger release_post after update of deleted_at on public.purchases
  for each row when (new.deleted_at is not null) execute function private.release_post();

-- Records this month of a fixed cost. A null amount skips the month without recording money.
create function public.confirm_recurring(p_id uuid, p_recurring uuid, p_cents bigint, p_date date,
                                         p_confirm_closed boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.recurring;
  this_month date := date_trunc('month', private.app_today())::date;
begin
  -- the lock makes a second tap wait, then find the month already recorded
  select * into r from public.recurring where id = p_recurring and user_id = auth.uid() for update;
  if not found then raise exception 'RECURRING_NOT_FOUND'; end if;
  if exists (select 1 from public.recurring_posts where recurring_id = r.id and month = this_month) then return; end if;

  if p_cents is null then
    insert into public.recurring_posts (recurring_id, user_id, month) values (r.id, r.user_id, this_month);
    return;
  end if;
  if p_cents <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  perform private.require_past(p_date);

  if r.card_id is null then
    perform public.add_account_entry(p_id, r.account_id, -p_cents, p_date, r.name, r.category);
    insert into public.recurring_posts (recurring_id, user_id, month, account_entry_id) values (r.id, r.user_id, this_month, p_id);
  else
    perform public.register_purchase(p_id, r.card_id, p_date, r.name, r.category, p_cents, 1, p_confirm_closed);
    insert into public.recurring_posts (recurring_id, user_id, month, purchase_id) values (r.id, r.user_id, this_month, p_id);
  end if;
end $$;
revoke all on function public.confirm_recurring from public, anon;
grant execute on function public.confirm_recurring to authenticated;
