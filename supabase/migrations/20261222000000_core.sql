-- Wallet: schema, row level security and financial rules.
-- The app only reads tables and views; every financial write goes through a function below.
-- Money is bigint cents. In card entries a positive value increases what is owed.

create schema private;

-- ---------------------------------------------------------------- tables

create table public.accounts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 40),
  kind text not null check (kind in ('checking', 'savings', 'cash')),
  opening_cents bigint not null check (abs(opening_cents) <= 100000000000000),
  archived_at timestamptz,
  unique (id, user_id)
);

create table public.cards (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 40),
  limit_cents bigint not null check (limit_cents between 0 and 100000000000000),
  closing_day int not null check (closing_day between 1 and 31),
  due_day int not null check (due_day between 1 and 31),
  archived_at timestamptz,
  check (closing_day <> due_day),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id)
);

-- An invoice covers [starts_on, closes_on). Invoices of a card form a chain without gaps.
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  card_id uuid not null,
  closing_month date not null,
  starts_on date not null,
  closes_on date not null,
  due_on date not null,
  effective_due_on date not null,
  check (starts_on < closes_on),
  unique (card_id, closing_month),
  unique (id, user_id),
  foreign key (card_id, user_id) references public.cards (id, user_id) on delete cascade
);

create table public.purchases (
  id uuid primary key,
  user_id uuid not null,
  card_id uuid not null,
  purchased_on date not null,
  description text not null check (length(btrim(description)) between 1 and 80),
  category text check (length(category) <= 40),
  total_cents bigint not null check (total_cents between 1 and 100000000000000),
  installments int not null check (installments between 1 and 99),
  canceled_at timestamptz,
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (card_id, user_id) references public.cards (id, user_id) on delete cascade
);

create table public.card_entries (
  id uuid primary key default gen_random_uuid(),
  request_id uuid, -- client id of a fee, refund or carry, so a retry is not applied twice
  user_id uuid not null,
  invoice_id uuid not null,
  purchase_id uuid,
  kind text not null check (kind in ('purchase', 'refund', 'fee', 'opening', 'carry_in', 'carry_out')),
  installment int,
  cents bigint not null check (cents <> 0),
  occurred_on date not null,
  description text not null,
  late boolean not null default false, -- entered after the invoice for its date had closed
  unique (user_id, request_id),
  foreign key (invoice_id, user_id) references public.invoices (id, user_id) on delete cascade,
  foreign key (purchase_id, user_id) references public.purchases (id, user_id) on delete cascade
);

create table public.account_entries (
  id uuid primary key,
  user_id uuid not null,
  account_id uuid not null,
  kind text not null check (kind in ('income', 'expense', 'transfer_in', 'transfer_out', 'invoice_payment')),
  cents bigint not null check (cents <> 0 and abs(cents) <= 100000000000000),
  occurred_on date not null,
  description text not null check (length(btrim(description)) between 1 and 80),
  category text check (length(category) <= 40),
  invoice_id uuid,
  transfer_id uuid,
  check ((kind in ('income', 'transfer_in')) = (cents > 0)),
  check ((kind = 'invoice_payment') = (invoice_id is not null)),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade,
  foreign key (invoice_id, user_id) references public.invoices (id, user_id)
);

create table public.goals (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 40),
  target_cents bigint not null check (target_cents > 0),
  saved_cents bigint not null check (saved_cents >= 0)
);

create table public.category_limits (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category text not null check (length(category) between 1 and 40),
  cents bigint not null check (cents > 0),
  primary key (user_id, category)
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  table_name text not null,
  action text not null,
  old_row jsonb not null,
  at timestamptz not null default now()
);

create index on public.card_entries (invoice_id);
create index on public.card_entries (purchase_id);
create index on public.account_entries (account_id);
create index on public.account_entries (invoice_id);

-- ---------------------------------------------------------------- calendar

create function private.app_today() returns date language sql stable as
$$ select (now() at time zone 'America/Sao_Paulo')::date $$;

create function private.clamp_day(month date, day int) returns date language sql immutable as
$$ select month + least(day, extract(day from month + interval '1 month - 1 day')::int) - 1 $$;

create function private.add_months(month date, n int) returns date language sql immutable as
$$ select (month + make_interval(months => n))::date $$;

-- Easter Sunday (Gregorian anonymous algorithm), base of the movable bank holidays.
create function private.easter(y int) returns date language plpgsql immutable as $$
declare
  a int := y % 19; b int := y / 100; c int := y % 100;
  h int := (19 * a + b - b / 4 - (b - (b + 8) / 25 + 1) / 3 + 15) % 30;
  l int := (32 + 2 * (b % 4) + 2 * (c / 4) - h - c % 4) % 7;
  m int := (a + 11 * h + 22 * l) / 451;
begin
  return make_date(y, (h + l - 7 * m + 114) / 31, (h + l - 7 * m + 114) % 31 + 1);
end $$;

-- National bank holidays. State and city holidays are not considered.
create function private.is_holiday(d date) returns boolean language sql immutable as $$
  select to_char(d, 'MM-DD') in ('01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25')
      or d - private.easter(extract(year from d)::int) in (-48, -47, -2, 60)
$$;

create function private.business_day(d date) returns date language plpgsql immutable as $$
begin
  while extract(isodow from d) > 5 or private.is_holiday(d) loop d := d + 1; end loop;
  return d;
end $$;

create function private.due_on(month date, closing_day int, due_day int) returns date language sql immutable as
$$ select private.clamp_day(private.add_months(month, case when due_day > closing_day then 0 else 1 end), due_day) $$;

-- ---------------------------------------------------------------- invoices

create function private.make_invoice(c public.cards, month date, starts date) returns void language plpgsql as $$
declare due date := private.due_on(month, c.closing_day, c.due_day);
begin
  insert into public.invoices (user_id, card_id, closing_month, starts_on, closes_on, due_on, effective_due_on)
  values (c.user_id, c.id, month, starts, private.clamp_day(month, c.closing_day), due, private.business_day(due));
end $$;

-- The invoice closing in that month, extending the chain forwards or backwards when needed.
create function private.invoice_for_month(c public.cards, month date) returns public.invoices language plpgsql as $$
declare edge public.invoices; found_invoice public.invoices;
begin
  loop
    select * into found_invoice from public.invoices where card_id = c.id and closing_month = month;
    if found then return found_invoice; end if;

    select * into edge from public.invoices where card_id = c.id order by closing_month desc limit 1;
    if not found then
      perform private.make_invoice(c, month, private.clamp_day(private.add_months(month, -1), c.closing_day));
    elsif month > edge.closing_month then
      perform private.make_invoice(c, private.add_months(edge.closing_month, 1), edge.closes_on);
    else
      select * into edge from public.invoices where card_id = c.id order by closing_month limit 1;
      perform private.make_invoice_before(c, edge);
    end if;
  end loop;
end $$;

create function private.make_invoice_before(c public.cards, first public.invoices) returns void language plpgsql as $$
declare
  month date := private.add_months(first.closing_month, -1);
  due date := private.due_on(month, c.closing_day, c.due_day);
begin
  insert into public.invoices (user_id, card_id, closing_month, starts_on, closes_on, due_on, effective_due_on)
  values (c.user_id, c.id, month,
          least(private.clamp_day(private.add_months(month, -1), c.closing_day), first.starts_on - 1),
          first.starts_on, due, private.business_day(due));
end $$;

-- A purchase made on the closing day already belongs to the next invoice.
create function private.invoice_for_date(c public.cards, d date) returns public.invoices language plpgsql as $$
declare inv public.invoices; month date; edge public.invoices;
begin
  loop
    select * into inv from public.invoices where card_id = c.id and starts_on <= d and d < closes_on;
    if found then return inv; end if;

    select * into edge from public.invoices where card_id = c.id order by closing_month desc limit 1;
    if not found then
      month := date_trunc('month', d)::date;
      if d >= private.clamp_day(month, c.closing_day) then month := private.add_months(month, 1); end if;
    elsif d >= edge.closes_on then
      month := private.add_months(edge.closing_month, 1);
    else
      select * into edge from public.invoices where card_id = c.id order by closing_month limit 1;
      month := private.add_months(edge.closing_month, -1);
    end if;
    perform private.invoice_for_month(c, month);
  end loop;
end $$;

create function private.invoice_total(p_invoice uuid) returns bigint language sql stable as
$$ select coalesce(sum(cents), 0)::bigint from public.card_entries where invoice_id = p_invoice $$;

create function private.invoice_paid(p_invoice uuid) returns bigint language sql stable as
$$ select coalesce(-sum(cents), 0)::bigint from public.account_entries where invoice_id = p_invoice $$;

create function private.is_settled(p_invoice uuid) returns boolean language sql stable as
$$ select private.invoice_paid(p_invoice) > 0 and private.invoice_total(p_invoice) <= private.invoice_paid(p_invoice) $$;

-- Where a line meant for `natural` really goes: a paid invoice never changes,
-- and a closed one only changes with the user's confirmation.
create function private.place(c public.cards, natural_inv public.invoices, confirm boolean,
                              out invoice_id uuid, out late boolean) language plpgsql as $$
begin
  if natural_inv.closes_on > private.app_today() then
    invoice_id := natural_inv.id; late := false;
  elsif private.is_settled(natural_inv.id) then
    invoice_id := (private.invoice_for_date(c, private.app_today())).id; late := true;
  elsif confirm then
    invoice_id := natural_inv.id; late := true;
  else
    raise exception 'CONFIRM_CLOSED_INVOICE';
  end if;
end $$;

-- Credit left on a closed invoice moves to the next one (two lines that add to zero).
create function private.settle(c public.cards) returns void language plpgsql as $$
declare inv public.invoices; nxt public.invoices; credit bigint;
begin
  loop
    select * into inv from public.invoices i
     where i.card_id = c.id and i.closes_on <= private.app_today()
       and private.invoice_total(i.id) - private.invoice_paid(i.id) < 0
     order by i.closing_month limit 1;
    exit when not found;
    credit := private.invoice_paid(inv.id) - private.invoice_total(inv.id);
    nxt := private.invoice_for_month(c, private.add_months(inv.closing_month, 1));
    insert into public.card_entries (user_id, invoice_id, kind, cents, occurred_on, description)
    values (c.user_id, inv.id, 'carry_out', credit, inv.closes_on, 'Crédito levado para a próxima fatura'),
           (c.user_id, nxt.id, 'carry_in', -credit, inv.closes_on, 'Crédito da fatura anterior');
  end loop;
end $$;

-- Locks the card so that two requests cannot change its invoices at the same time.
create function private.own_card(p_card uuid) returns public.cards language plpgsql as $$
declare c public.cards;
begin
  select * into c from public.cards
   where id = p_card and user_id = auth.uid() and archived_at is null for update;
  if not found then raise exception 'CARD_NOT_FOUND'; end if;
  return c;
end $$;

create function private.require_account(p_account uuid) returns void language plpgsql as $$
begin
  perform 1 from public.accounts where id = p_account and user_id = auth.uid() and archived_at is null;
  if not found then raise exception 'ACCOUNT_NOT_FOUND'; end if;
end $$;

create function private.require_past(d date) returns void language plpgsql as $$
begin
  if d is null or d > private.app_today() or d < date '2000-01-01' then raise exception 'INVALID_DATE'; end if;
end $$;

create function private.card_used(p_card uuid) returns bigint language sql stable as $$
  select coalesce(sum(private.invoice_total(id) - private.invoice_paid(id)), 0)::bigint
    from public.invoices where card_id = p_card
$$;

create function private.limit_status(c public.cards) returns jsonb language sql stable as $$
  select jsonb_build_object('used_cents', private.card_used(c.id),
                            'available_cents', c.limit_cents - private.card_used(c.id),
                            'over_limit', private.card_used(c.id) > c.limit_cents)
$$;

-- ---------------------------------------------------------------- write API

create function public.create_account(p_id uuid, p_name text, p_kind text, p_opening_cents bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if exists (select 1 from public.accounts where id = p_id and user_id = auth.uid()) then return; end if;
  insert into public.accounts (id, user_id, name, kind, opening_cents)
  values (p_id, auth.uid(), btrim(p_name), p_kind, p_opening_cents);
end $$;

create function public.create_card(p_id uuid, p_account uuid, p_name text, p_limit_cents bigint,
                                   p_closing_day int, p_due_day int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.cards where id = p_id and user_id = auth.uid()) then return; end if;
  perform private.require_account(p_account);
  insert into public.cards (id, user_id, account_id, name, limit_cents, closing_day, due_day)
  values (p_id, auth.uid(), p_account, btrim(p_name), p_limit_cents, p_closing_day, p_due_day);
end $$;

-- New closing/due days only apply to cycles that have not started yet.
create function public.update_card(p_card uuid, p_account uuid, p_name text, p_limit_cents bigint,
                                   p_closing_day int, p_due_day int)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.cards := private.own_card(p_card); inv public.invoices; starts date; due date; closes date;
begin
  perform private.require_account(p_account);
  if exists (select 1 from public.invoices where card_id = c.id) then
    perform private.invoice_for_date(c, private.app_today()); -- freeze the current cycle first
  end if;
  update public.cards set account_id = p_account, name = btrim(p_name), limit_cents = p_limit_cents,
         closing_day = p_closing_day, due_day = p_due_day
   where id = c.id returning * into c;

  for inv in select * from public.invoices
             where card_id = c.id and starts_on > private.app_today() order by closing_month loop
    select closes_on into starts from public.invoices
     where card_id = c.id and closing_month = private.add_months(inv.closing_month, -1);
    closes := private.clamp_day(inv.closing_month, c.closing_day);
    due := private.due_on(inv.closing_month, c.closing_day, c.due_day);
    update public.invoices set starts_on = starts, closes_on = closes, due_on = due,
           effective_due_on = private.business_day(due)
     where id = inv.id;
  end loop;
end $$;

create function public.archive_card(p_card uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.cards := private.own_card(p_card);
begin
  if private.card_used(c.id) <> 0 then raise exception 'CARD_HAS_BALANCE'; end if;
  update public.cards set archived_at = now() where id = c.id;
end $$;

create function public.archive_account(p_account uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_account(p_account);
  if exists (select 1 from public.cards where account_id = p_account and archived_at is null) then
    raise exception 'ACCOUNT_HAS_CARDS';
  end if;
  update public.accounts set archived_at = now() where id = p_account;
end $$;

-- p_from > 1 registers a purchase already in progress: parcels p_from.. start on the open invoice.
create function public.register_purchase(
  p_id uuid, p_card uuid, p_date date, p_description text, p_category text,
  p_total_cents bigint, p_installments int default 1,
  p_confirm_closed boolean default false, p_from int default 1)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.cards := private.own_card(p_card);
  first_month date; k int; part bigint; target record;
begin
  if exists (select 1 from public.purchases where id = p_id and user_id = c.user_id) then
    return private.limit_status(c);
  end if;
  perform private.require_past(p_date);
  if p_installments is null or p_installments not between 1 and 99 or p_from is null
     or p_from not between 1 and p_installments or p_total_cents is null or p_total_cents < p_installments then
    raise exception 'INVALID_AMOUNT';
  end if;

  insert into public.purchases (id, user_id, card_id, purchased_on, description, category, total_cents, installments)
  values (p_id, c.user_id, c.id, p_date, btrim(p_description), p_category, p_total_cents, p_installments);

  first_month := (private.invoice_for_date(c, case when p_from = 1 then p_date else private.app_today() end)).closing_month;

  for k in p_from .. p_installments loop
    -- leftover cents go to the first parcel, so the parcels always add up to the total
    part := p_total_cents / p_installments + case when k = 1 then p_total_cents % p_installments else 0 end;
    target := private.place(c, private.invoice_for_month(c, private.add_months(first_month, k - p_from)), p_confirm_closed);
    insert into public.card_entries (user_id, invoice_id, purchase_id, kind, installment, cents, occurred_on, description, late)
    values (c.user_id, target.invoice_id, p_id, 'purchase', k, part, p_date, btrim(p_description), target.late);
  end loop;

  perform private.settle(c);
  return private.limit_status(c);
end $$;

-- A bank charge (interest, fine, fee) or, with p_kind = 'opening', the balance a card already had.
create function public.add_card_charge(p_id uuid, p_card uuid, p_date date, p_description text,
                                       p_cents bigint, p_kind text default 'fee', p_confirm_closed boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.cards := private.own_card(p_card); target record;
begin
  if exists (select 1 from public.card_entries where user_id = c.user_id and request_id = p_id) then return; end if;
  perform private.require_past(p_date);
  if p_cents is null or p_cents <= 0 or p_cents > 100000000000000 or p_kind not in ('fee', 'opening') then
    raise exception 'INVALID_AMOUNT';
  end if;
  target := private.place(c, private.invoice_for_date(c, p_date), p_confirm_closed);
  insert into public.card_entries (request_id, user_id, invoice_id, kind, cents, occurred_on, description, late)
  values (p_id, c.user_id, target.invoice_id, p_kind, p_cents, p_date, btrim(p_description), target.late);
end $$;

-- The credit belongs to the invoice of the day the bank processed it.
create function public.refund_purchase(p_id uuid, p_purchase uuid, p_cents bigint, p_processed_on date,
                                       p_confirm_closed boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.purchases; c public.cards; target record; refunded bigint;
begin
  select * into p from public.purchases where id = p_purchase and user_id = auth.uid();
  if not found then raise exception 'PURCHASE_NOT_FOUND'; end if;
  c := private.own_card(p.card_id);
  if exists (select 1 from public.card_entries where user_id = c.user_id and request_id = p_id) then return; end if;
  select * into p from public.purchases where id = p_purchase; -- re-read under the card lock
  if p.deleted_at is not null or p.canceled_at is not null then raise exception 'PURCHASE_CLOSED'; end if;
  perform private.require_past(p_processed_on);
  if p_processed_on < p.purchased_on then raise exception 'INVALID_DATE'; end if;
  select coalesce(-sum(cents), 0) into refunded from public.card_entries where purchase_id = p.id and kind = 'refund';
  if p_cents is null or p_cents <= 0 or refunded + p_cents > p.total_cents then raise exception 'INVALID_AMOUNT'; end if;

  target := private.place(c, private.invoice_for_date(c, p_processed_on), p_confirm_closed);
  insert into public.card_entries (request_id, user_id, invoice_id, purchase_id, kind, cents, occurred_on, description, late)
  values (p_id, c.user_id, target.invoice_id, p.id, 'refund', -p_cents, p_processed_on, 'Estorno: ' || p.description, target.late);
  perform private.settle(c);
end $$;

-- Cancels a purchase: future parcels are reversed where they are, billed ones are credited on the open invoice.
create function public.cancel_purchase(p_purchase uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.purchases; c public.cards; remaining bigint;
begin
  select * into p from public.purchases where id = p_purchase and user_id = auth.uid();
  if not found then raise exception 'PURCHASE_NOT_FOUND'; end if;
  c := private.own_card(p.card_id);
  select * into p from public.purchases where id = p_purchase;
  if p.canceled_at is not null then return; end if;
  if p.deleted_at is not null then raise exception 'PURCHASE_CLOSED'; end if;

  insert into public.card_entries (user_id, invoice_id, purchase_id, kind, cents, occurred_on, description)
  select c.user_id, e.invoice_id, p.id, 'refund', -sum(e.cents), private.app_today(), 'Cancelamento: ' || p.description
    from public.card_entries e join public.invoices i on i.id = e.invoice_id
   where e.purchase_id = p.id and i.starts_on > private.app_today()
   group by e.invoice_id having sum(e.cents) <> 0;

  select coalesce(sum(cents), 0) into remaining from public.card_entries where purchase_id = p.id;
  if remaining <> 0 then
    insert into public.card_entries (user_id, invoice_id, purchase_id, kind, cents, occurred_on, description)
    values (c.user_id, (private.invoice_for_date(c, private.app_today())).id, p.id, 'refund',
            -remaining, private.app_today(), 'Cancelamento: ' || p.description);
  end if;
  update public.purchases set canceled_at = now() where id = p.id;
  perform private.settle(c);
end $$;

-- Removes a purchase typed by mistake (editing = delete + register). The old rows stay in audit_log.
create function public.delete_purchase(p_purchase uuid, p_confirm_closed boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.purchases; c public.cards;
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
  delete from public.card_entries where purchase_id = p.id;
  update public.purchases set deleted_at = now() where id = p.id and deleted_at is null;
  perform private.settle(c);
end $$;

-- Paying is not an expense: it settles what the purchases already recorded.
create function public.pay_invoice(p_id uuid, p_invoice uuid, p_account uuid, p_cents bigint, p_date date)
returns void language plpgsql security definer set search_path = '' as $$
declare inv public.invoices; c public.cards;
begin
  select * into inv from public.invoices where id = p_invoice and user_id = auth.uid();
  if not found then raise exception 'INVOICE_NOT_FOUND'; end if;
  c := private.own_card(inv.card_id);
  if exists (select 1 from public.account_entries where id = p_id and user_id = c.user_id) then return; end if;
  perform private.require_account(p_account);
  perform private.require_past(p_date);
  if inv.starts_on > private.app_today() then raise exception 'INVOICE_NOT_OPEN'; end if;
  if p_cents is null or p_cents <= 0 then raise exception 'INVALID_AMOUNT'; end if;

  insert into public.account_entries (id, user_id, account_id, kind, cents, occurred_on, description, invoice_id)
  values (p_id, c.user_id, p_account, 'invoice_payment', -p_cents, p_date, 'Pagamento de fatura ' || c.name, inv.id);
  perform private.settle(c);
end $$;

-- The unpaid balance only changes cycle when the user records that the bank carried it over.
create function public.carry_balance(p_id uuid, p_invoice uuid, p_cents bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare inv public.invoices; nxt public.invoices; c public.cards;
begin
  select * into inv from public.invoices where id = p_invoice and user_id = auth.uid();
  if not found then raise exception 'INVOICE_NOT_FOUND'; end if;
  c := private.own_card(inv.card_id);
  if exists (select 1 from public.card_entries where user_id = c.user_id and request_id = p_id) then return; end if;
  if inv.closes_on > private.app_today() then raise exception 'INVOICE_NOT_CLOSED'; end if;
  if p_cents is null or p_cents <= 0 or p_cents > private.invoice_total(inv.id) - private.invoice_paid(inv.id) then
    raise exception 'INVALID_AMOUNT';
  end if;
  nxt := private.invoice_for_month(c, private.add_months(inv.closing_month, 1));
  insert into public.card_entries (request_id, user_id, invoice_id, kind, cents, occurred_on, description)
  values (p_id, c.user_id, inv.id, 'carry_out', -p_cents, private.app_today(), 'Saldo levado para a próxima fatura'),
         (null, c.user_id, nxt.id, 'carry_in', p_cents, private.app_today(), 'Saldo da fatura anterior');
end $$;

-- Makes sure the open invoice exists and moves leftover credits. Call before listing a card.
create function public.refresh_card(p_card uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.cards := private.own_card(p_card);
begin
  perform private.invoice_for_date(c, private.app_today());
  perform private.settle(c);
  return private.limit_status(c);
end $$;

-- Income (positive) or expense (negative) straight on an account. A future date is a forecast.
create function public.add_account_entry(p_id uuid, p_account uuid, p_cents bigint, p_date date,
                                         p_description text, p_category text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.account_entries where id = p_id and user_id = auth.uid()) then return; end if;
  perform private.require_account(p_account);
  insert into public.account_entries (id, user_id, account_id, kind, cents, occurred_on, description, category)
  values (p_id, auth.uid(), p_account, case when p_cents > 0 then 'income' else 'expense' end,
          p_cents, p_date, btrim(p_description), p_category);
end $$;

create function public.transfer(p_id uuid, p_from uuid, p_to uuid, p_cents bigint, p_date date, p_description text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.account_entries where id = p_id and user_id = auth.uid()) then return; end if;
  perform private.require_account(p_from);
  perform private.require_account(p_to);
  if p_from = p_to or p_cents is null or p_cents <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  insert into public.account_entries (id, user_id, account_id, kind, cents, occurred_on, description, transfer_id)
  values (p_id, auth.uid(), p_from, 'transfer_out', -p_cents, p_date, btrim(p_description), p_id),
         (gen_random_uuid(), auth.uid(), p_to, 'transfer_in', p_cents, p_date, btrim(p_description), p_id);
end $$;

-- Deletes an income, expense, payment, or both sides of a transfer.
create function public.delete_account_entry(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare e public.account_entries; card uuid;
begin
  select * into e from public.account_entries where id = p_id and user_id = auth.uid();
  if not found then return; end if;
  if e.invoice_id is not null then
    select card_id into card from public.invoices where id = e.invoice_id;
    perform 1 from public.cards where id = card for update;
    -- a credit already moved forward depends on this payment
    if exists (select 1 from public.card_entries where invoice_id = e.invoice_id and kind = 'carry_out' and cents > 0) then
      raise exception 'PAYMENT_HAS_CARRIED_CREDIT';
    end if;
  end if;
  delete from public.account_entries
   where user_id = e.user_id and (id = e.id or transfer_id = e.transfer_id);
end $$;

-- ---------------------------------------------------------------- audit

create function private.audit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (user_id, table_name, action, old_row)
  values (old.user_id, tg_table_name, tg_op, to_jsonb(old));
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['accounts', 'cards', 'invoices', 'purchases', 'card_entries',
                           'account_entries', 'goals', 'category_limits'] loop
    execute format('create trigger audit after update or delete on public.%I for each row execute function private.audit()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy own_read on public.%I for select to authenticated using (user_id = auth.uid())', t);
  end loop;
end $$;

alter table public.audit_log enable row level security;
create policy own_read on public.audit_log for select to authenticated using (user_id = auth.uid());

-- Planning has no financial invariants, so the app writes it directly, limited to its own rows.
create policy own_write on public.goals for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_write on public.category_limits for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------- read views

create view public.invoice_summary with (security_invoker = true) as
select i.*, t.total_cents, p.paid_cents, t.total_cents - p.paid_cents as remaining_cents,
       case
         when private.app_today() < i.starts_on then 'future'
         when private.app_today() < i.closes_on then 'open'
         when t.total_cents <= p.paid_cents then 'paid'
         when private.app_today() > i.effective_due_on then 'overdue'
         when p.paid_cents > 0 then 'partial'
         else 'closed'
       end as status
  from public.invoices i
 cross join lateral (select coalesce(sum(cents), 0)::bigint as total_cents
                       from public.card_entries where invoice_id = i.id) t
 cross join lateral (select coalesce(-sum(cents), 0)::bigint as paid_cents
                       from public.account_entries where invoice_id = i.id) p;

create view public.account_balances with (security_invoker = true) as
select a.id, a.user_id, a.name, a.kind,
       (a.opening_cents + coalesce(sum(e.cents) filter (where e.occurred_on <= private.app_today()), 0))::bigint as balance_cents,
       coalesce(sum(e.cents) filter (where e.occurred_on > private.app_today()), 0)::bigint as forecast_cents
  from public.accounts a left join public.account_entries e on e.account_id = a.id
 where a.archived_at is null
 group by a.id;

-- What counts as spending: purchases, charges and refunds on cards, and expenses on accounts.
-- Invoice payments, transfers, carried balances and opening balances are left out.
create view public.spending with (security_invoker = true) as
select e.user_id, i.closing_month as month, p.category, e.cents
  from public.card_entries e
  join public.invoices i on i.id = e.invoice_id
  left join public.purchases p on p.id = e.purchase_id
 where e.kind in ('purchase', 'refund', 'fee')
union all
select user_id, date_trunc('month', occurred_on)::date, category, -cents
  from public.account_entries where kind = 'expense';

-- ---------------------------------------------------------------- privileges

revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant insert, update, delete on public.goals, public.category_limits to authenticated;

revoke all on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;

revoke all on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.app_today() to authenticated;
