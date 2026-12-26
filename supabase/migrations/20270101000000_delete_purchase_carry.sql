-- Deleting a refunded purchase also takes back the credit its refund had moved to later invoices.
-- Automatic credits (not the balances the user carried) are dropped from the first invoice the
-- purchase touched onwards, and settle() writes again the ones that are still owed.
create or replace function public.delete_purchase(p_purchase uuid, p_confirm_closed boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.purchases; c public.cards; first_month date;
begin
  select * into p from public.purchases where id = p_purchase and user_id = auth.uid();
  if not found then raise exception 'PURCHASE_NOT_FOUND'; end if;
  c := private.own_card(p.card_id);
  if exists (select 1 from public.card_entries e where e.purchase_id = p.id and private.is_settled(e.invoice_id)) then
    raise exception 'PAID_INVOICE_USE_REFUND';
  end if;
  if not p_confirm_closed and exists (
       select 1 from public.card_entries e join public.invoices i on i.id = e.invoice_id
        where e.purchase_id = p.id and i.closes_on <= private.app_today()) then
    raise exception 'CONFIRM_CLOSED_INVOICE';
  end if;

  select min(i.closing_month) into first_month
    from public.card_entries e join public.invoices i on i.id = e.invoice_id
   where e.purchase_id = p.id;
  delete from public.card_entries where purchase_id = p.id;
  -- an automatic credit is carry_out > 0 paired with carry_in < 0 on the next invoice
  delete from public.card_entries e using public.invoices i
   where i.id = e.invoice_id and i.card_id = c.id
     and ((e.kind = 'carry_out' and e.cents > 0 and i.closing_month >= first_month)
       or (e.kind = 'carry_in' and e.cents < 0 and i.closing_month > first_month));

  update public.purchases set deleted_at = now() where id = p.id and deleted_at is null;
  perform private.settle(c);
end $$;
