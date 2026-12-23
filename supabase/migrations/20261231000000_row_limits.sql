-- A ceiling on how many rows each person can keep, far above normal use.
-- A counter per person and table is kept by triggers, so no write has to count rows.

-- The only free text without a size: the description of a card charge.
alter table public.card_entries add check (length(description) <= 100);

-- To find the oldest history of one person.
create index on public.audit_log (user_id, id);

create table private.row_counts (
  user_id uuid not null references auth.users (id) on delete cascade,
  table_name text not null,
  n int not null,
  primary key (user_id, table_name)
);

create function private.row_limit(p_table text) returns int language sql immutable as $$
  select case p_table
    when 'accounts' then 50
    when 'cards' then 30
    when 'purchases' then 10000
    when 'card_entries' then 40000
    when 'account_entries' then 20000
    when 'goals' then 100
    when 'category_limits' then 100
    when 'categories' then 100
    when 'recurring' then 200
    when 'audit_log' then 50000
  end
$$;

-- The balances carried forward are written while the app loads, so they are neither counted nor refused.
create function private.count_rows() returns trigger language plpgsql security definer set search_path = '' as $$
declare who uuid; total int;
begin
  if tg_op = 'DELETE' then
    update private.row_counts c set n = c.n - gone.n
      from (select r.user_id, count(*) as n from changed r
             where not (coalesce(to_jsonb(r) ->> 'kind', '') like 'carry%' and to_jsonb(r) ->> 'request_id' is null)
             group by r.user_id) gone
     where c.user_id = gone.user_id and c.table_name = tg_table_name;
    return null;
  end if;

  with added as (
    insert into private.row_counts as c (user_id, table_name, n)
    select r.user_id, tg_table_name, count(*) from changed r
     where not (coalesce(to_jsonb(r) ->> 'kind', '') like 'carry%' and to_jsonb(r) ->> 'request_id' is null)
     group by r.user_id
    on conflict (user_id, table_name) do update set n = c.n + excluded.n
    returning c.user_id, c.n
  )
  select user_id, n into who, total from added where n > private.row_limit(tg_table_name) limit 1;

  if found then
    if tg_table_name <> 'audit_log' then raise exception 'ROW_LIMIT'; end if;
    -- history never blocks a change: the oldest version makes room for the new one
    delete from public.audit_log where id in (
      select id from public.audit_log where user_id = who order by id limit total - private.row_limit('audit_log'));
  end if;
  return null;
end $$;
revoke all on function private.count_rows, private.row_limit from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['accounts', 'cards', 'purchases', 'card_entries', 'account_entries', 'goals',
                           'category_limits', 'categories', 'recurring', 'audit_log'] loop
    execute format('create trigger count_added after insert on public.%I referencing new table as changed
                    for each statement execute function private.count_rows()', t);
    execute format('create trigger count_gone after delete on public.%I referencing old table as changed
                    for each statement execute function private.count_rows()', t);
    -- what already exists
    execute format($q$insert into private.row_counts (user_id, table_name, n)
                    select r.user_id, %L, count(*) from public.%I r
                     where not (coalesce(to_jsonb(r) ->> 'kind', '') like 'carry%%' and to_jsonb(r) ->> 'request_id' is null)
                     group by r.user_id$q$, t, t);
  end loop;
end $$;
