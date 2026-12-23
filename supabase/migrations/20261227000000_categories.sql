-- Each person's own list of categories. Entries keep the name as text, so renaming rewrites them.
create table public.categories (
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 40 and name = btrim(name)),
  primary key (user_id, name)
);
create unique index on public.categories (user_id, lower(name));

alter table public.categories enable row level security;
create policy own_read on public.categories for select to authenticated using (user_id = auth.uid());
revoke all on public.categories from anon, authenticated;
grant select on public.categories to authenticated;

create function private.default_categories() returns text[] language sql immutable as $$
  select array['Alimentação', 'Assinaturas', 'Compras', 'Educação', 'Lazer', 'Mercado', 'Moradia',
               'Pets', 'Salário', 'Saúde', 'Transporte', 'Viagem', 'Outros']
$$;

create function private.seed_categories() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.categories (user_id, name) select new.id, unnest(private.default_categories());
  return new;
end $$;
create trigger seed_categories after insert on auth.users for each row execute function private.seed_categories();

insert into public.categories (user_id, name)
select u.id, unnest(private.default_categories()) from auth.users u;

-- No p_old creates, no p_new deletes (what used it moves to "Outros"), both rename everywhere.
create function public.save_category(p_old text, p_new text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  new_name text := btrim(p_new);
begin
  if me is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_old in ('Outros', 'Salário') then raise exception 'CATEGORY_LOCKED'; end if;
  if p_old is not null then
    perform 1 from public.categories where user_id = me and name = p_old for update;
    if not found then raise exception 'CATEGORY_NOT_FOUND'; end if;
  end if;
  if new_name is not null and exists (
    select 1 from public.categories
     where user_id = me and lower(name) = lower(new_name) and name is distinct from p_old
  ) then raise exception 'CATEGORY_EXISTS'; end if;

  if p_old is null then
    insert into public.categories (user_id, name) values (me, new_name);
    return;
  end if;

  update public.account_entries set category = coalesce(new_name, 'Outros') where user_id = me and category = p_old;
  update public.purchases set category = coalesce(new_name, 'Outros') where user_id = me and category = p_old;
  update public.recurring set category = coalesce(new_name, 'Outros') where user_id = me and category = p_old;
  if new_name is null then
    delete from public.category_limits where user_id = me and category = p_old;
    delete from public.categories where user_id = me and name = p_old;
  else
    update public.category_limits set category = new_name where user_id = me and category = p_old;
    update public.categories set name = new_name where user_id = me and name = p_old;
  end if;
end $$;
revoke all on function public.save_category from public, anon;
grant execute on function public.save_category to authenticated;
