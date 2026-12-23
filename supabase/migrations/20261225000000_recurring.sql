-- Subscriptions and fixed costs: registered once, paid every month from an account or on a card.
create table public.recurring (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 40),
  cents bigint not null check (cents between 1 and 100000000000000),
  category text not null check (length(category) between 1 and 40),
  day int not null check (day between 1 and 31),
  account_id uuid,
  card_id uuid,
  paused_at timestamptz,
  check (num_nonnulls(account_id, card_id) = 1),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade,
  foreign key (card_id, user_id) references public.cards (id, user_id) on delete cascade
);

alter table public.recurring enable row level security;
create policy own_write on public.recurring for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger audit after update or delete on public.recurring for each row execute function private.audit();

revoke all on public.recurring from anon, authenticated;
grant select, insert, update, delete on public.recurring to authenticated;
