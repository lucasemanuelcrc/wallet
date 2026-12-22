-- How much the person receives per month, used as the month's spending ceiling.
create table public.budgets (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  cents bigint not null check (cents > 0 and cents <= 100000000000000)
);

alter table public.budgets enable row level security;
create policy own_write on public.budgets for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger audit after update or delete on public.budgets for each row execute function private.audit();

revoke all on public.budgets from anon, authenticated;
grant select, insert, update on public.budgets to authenticated;
