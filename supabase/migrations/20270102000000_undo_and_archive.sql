-- A payment typed wrong can be undone even after its excess moved forward as credit, while no later
-- invoice has a payment of its own. Accounts and cards that still pay a fixed cost are not archived.

create or replace function public.delete_account_entry(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare e public.account_entries; inv public.invoices; c public.cards;
begin
  select * into e from public.account_entries where id = p_id and user_id = auth.uid();
  if not found then return; end if;
  if e.invoice_id is not null then
    select * into inv from public.invoices where id = e.invoice_id;
    select * into c from public.cards where id = inv.card_id for update;
    -- the debt would come back on a card that is no longer on screen
    if c.archived_at is not null then raise exception 'CARD_ARCHIVED'; end if;
    -- a credit already moved forward depends on this payment
    if exists (select 1 from public.card_entries where invoice_id = inv.id and kind = 'carry_out' and cents > 0) then
      if exists (select 1 from public.invoices i
                  where i.card_id = c.id and i.closing_month > inv.closing_month and private.invoice_paid(i.id) > 0) then
        raise exception 'PAYMENT_HAS_CARRIED_CREDIT';
      end if;
      -- drop the automatic credits from this invoice on; settle() writes again the ones still owed
      delete from public.card_entries x using public.invoices i
       where i.id = x.invoice_id and i.card_id = c.id
         and ((x.kind = 'carry_out' and x.cents > 0 and i.closing_month >= inv.closing_month)
           or (x.kind = 'carry_in' and x.cents < 0 and i.closing_month > inv.closing_month));
    end if;
  end if;
  delete from public.account_entries
   where user_id = e.user_id and (id = e.id or transfer_id = e.transfer_id);
  if e.invoice_id is not null then perform private.settle(c); end if;
end $$;

create or replace function public.archive_card(p_card uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.cards := private.own_card(p_card);
begin
  if private.card_used(c.id) <> 0 then raise exception 'CARD_HAS_BALANCE'; end if;
  if exists (select 1 from public.recurring where card_id = c.id) then raise exception 'HAS_FIXED_COSTS'; end if;
  update public.cards set archived_at = now() where id = c.id;
end $$;

create or replace function public.archive_account(p_account uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_account(p_account);
  if exists (select 1 from public.cards where account_id = p_account and archived_at is null) then
    raise exception 'ACCOUNT_HAS_CARDS';
  end if;
  if exists (select 1 from public.recurring where account_id = p_account) then raise exception 'HAS_FIXED_COSTS'; end if;
  update public.accounts set archived_at = now() where id = p_account;
end $$;
