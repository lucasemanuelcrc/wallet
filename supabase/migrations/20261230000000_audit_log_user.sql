-- Deleting a person now takes their history with them.

-- What was left behind by people already deleted.
delete from public.audit_log a where not exists (select 1 from auth.users u where u.id = a.user_id);

alter table public.audit_log
  add constraint audit_log_user_id_fkey foreign key (user_id) references auth.users (id) on delete cascade;

-- While a person is being deleted the cascade fires these triggers for rows whose owner is already gone.
create or replace function private.audit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (user_id, table_name, action, old_row)
  select old.user_id, tg_table_name, tg_op, to_jsonb(old)
   where exists (select 1 from auth.users where id = old.user_id);
  return null;
end $$;
