-- Editing changes the row in place; the audit triggers already keep every previous version.

-- Income or expense. The sign of p_cents says which one.
create function public.update_account_entry(p_id uuid, p_account uuid, p_cents bigint, p_date date,
                                            p_description text, p_category text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare e public.account_entries;
begin
  select * into e from public.account_entries where id = p_id and user_id = auth.uid() for update;
  if not found or e.kind not in ('income', 'expense') then raise exception 'ENTRY_NOT_FOUND'; end if;
  perform private.require_account(e.account_id);
  perform private.require_account(p_account);
  update public.account_entries
     set account_id = p_account, kind = case when p_cents > 0 then 'income' else 'expense' end,
         cents = p_cents, occurred_on = p_date, description = btrim(p_description), category = p_category
   where id = e.id
     and (account_id, cents, occurred_on, description, category)
         is distinct from (p_account, p_cents, p_date, btrim(p_description), p_category);
end $$;

-- Both sides of a transfer change together. p_id is either side.
create function public.update_transfer(p_id uuid, p_from uuid, p_to uuid, p_cents bigint, p_date date, p_description text)
returns void language plpgsql security definer set search_path = '' as $$
declare e public.account_entries; side public.account_entries;
begin
  select * into e from public.account_entries where id = p_id and user_id = auth.uid();
  if not found or e.transfer_id is null then raise exception 'ENTRY_NOT_FOUND'; end if;
  for side in select * from public.account_entries where user_id = e.user_id and transfer_id = e.transfer_id for update loop
    perform private.require_account(side.account_id);
  end loop;
  perform private.require_account(p_from);
  perform private.require_account(p_to);
  if p_from = p_to or p_cents is null or p_cents <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  update public.account_entries
     set account_id = case kind when 'transfer_out' then p_from else p_to end,
         cents = case kind when 'transfer_out' then -p_cents else p_cents end,
         occurred_on = p_date, description = btrim(p_description)
   where user_id = e.user_id and transfer_id = e.transfer_id
     and (account_id, cents, occurred_on, description) is distinct from
         (case kind when 'transfer_out' then p_from else p_to end,
          case kind when 'transfer_out' then -p_cents else p_cents end, p_date, btrim(p_description));
end $$;

-- Name and category change no amount, so they can change even on paid invoices.
create function public.rename_purchase(p_purchase uuid, p_description text, p_category text)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.purchases;
begin
  select * into p from public.purchases where id = p_purchase and user_id = auth.uid();
  if not found then raise exception 'PURCHASE_NOT_FOUND'; end if;
  perform private.own_card(p.card_id);
  select * into p from public.purchases where id = p_purchase;
  if p.deleted_at is not null or p.canceled_at is not null then raise exception 'PURCHASE_CLOSED'; end if;
  update public.purchases set description = btrim(p_description), category = p_category
   where id = p.id and (description, category) is distinct from (btrim(p_description), p_category);
  update public.card_entries
     set description = case kind when 'refund' then 'Estorno: ' else '' end || btrim(p_description)
   where purchase_id = p.id
     and description is distinct from case kind when 'refund' then 'Estorno: ' else '' end || btrim(p_description);
end $$;

-- Card, date, total or number of parcels: the parcels are worked out again.
create function public.update_purchase(p_purchase uuid, p_card uuid, p_date date, p_total_cents bigint,
                                       p_installments int, p_confirm_closed boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  p public.purchases; old_card public.cards; c public.cards;
  old_ids uuid[]; first_parcel int; first_month date; k int; part bigint; target record;
begin
  select * into p from public.purchases where id = p_purchase and user_id = auth.uid();
  if not found then raise exception 'PURCHASE_NOT_FOUND'; end if;
  old_card := private.own_card(p.card_id);
  c := private.own_card(p_card);
  select * into p from public.purchases where id = p_purchase; -- re-read under the card lock
  if p.deleted_at is not null or p.canceled_at is not null then raise exception 'PURCHASE_CLOSED'; end if;
  if (p.card_id, p.purchased_on, p.total_cents, p.installments)
     is not distinct from (p_card, p_date, p_total_cents, p_installments) then return; end if;
  if exists (select 1 from public.card_entries where purchase_id = p.id and kind = 'refund') then
    raise exception 'PURCHASE_REFUNDED';
  end if;
  if exists (select 1 from public.card_entries e where e.purchase_id = p.id and private.is_settled(e.invoice_id)) then
    raise exception 'PAID_INVOICE_USE_REFUND';
  end if;
  perform private.require_past(p_date);

  select array_agg(id), min(installment) into old_ids, first_parcel from public.card_entries where purchase_id = p.id;
  if p_installments is null or p_installments not between 1 and 99 or first_parcel > p_installments
     or p_total_cents is null or p_total_cents < p_installments then
    raise exception 'INVALID_AMOUNT';
  end if;
  if not p_confirm_closed and exists (
       select 1 from public.card_entries e join public.invoices i on i.id = e.invoice_id
        where e.purchase_id = p.id and i.closes_on <= private.app_today()) then
    raise exception 'CONFIRM_CLOSED_INVOICE';
  end if;

  -- a purchase registered while already in progress keeps the month its first parcel was on
  if first_parcel = 1 then
    first_month := (private.invoice_for_date(c, p_date)).closing_month;
  else
    select i.closing_month into first_month
      from public.card_entries e join public.invoices i on i.id = e.invoice_id
     where e.purchase_id = p.id and e.installment = first_parcel;
  end if;

  -- the old parcels are removed only afterwards, so they still count while the new places are chosen
  for k in first_parcel .. p_installments loop
    part := p_total_cents / p_installments + case when k = 1 then p_total_cents % p_installments else 0 end;
    target := private.place(c, private.invoice_for_month(c, private.add_months(first_month, k - first_parcel)), p_confirm_closed);
    insert into public.card_entries (user_id, invoice_id, purchase_id, kind, installment, cents, occurred_on, description, late)
    values (c.user_id, target.invoice_id, p.id, 'purchase', k, part, p_date, p.description, target.late);
  end loop;
  delete from public.card_entries where id = any (old_ids);

  update public.purchases
     set card_id = c.id, purchased_on = p_date, total_cents = p_total_cents, installments = p_installments
   where id = p.id;
  perform private.settle(old_card);
  perform private.settle(c);
end $$;

-- The history screen looks versions up by the id of the changed row.
create index on public.audit_log (user_id, (old_row ->> 'id'));

revoke all on function public.update_account_entry, public.update_transfer,
                       public.rename_purchase, public.update_purchase from public, anon;
grant execute on function public.update_account_entry, public.update_transfer,
                          public.rename_purchase, public.update_purchase to authenticated;
