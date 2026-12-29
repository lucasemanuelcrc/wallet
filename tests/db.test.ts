// Runs the real migration on an in-process Postgres (PGlite) with a stand-in for Supabase Auth.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import test, { before } from 'node:test'
import { PGlite } from '@electric-sql/pglite'

const db = new PGlite()
const migrations = new URL('../supabase/migrations/', import.meta.url)

before(async () => {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public to authenticated, anon;
    grant execute on function auth.uid() to authenticated, anon;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated, anon;
    grant all on storage.objects to authenticated, anon;
  `)
  for (const file of readdirSync(migrations).sort()) await db.exec(readFileSync(new URL(file, migrations), 'utf8'))
  await db.exec(`create or replace function private.app_today() returns date language sql stable as
    $$ select current_setting('test.today')::date $$`)
})

const today = (date: string) => db.exec(`set test.today = '${date}'`)

async function signIn() {
  const user = randomUUID()
  await db.exec('reset role')
  await db.query('insert into auth.users values ($1)', [user])
  await db.exec(`set test.uid = '${user}'; set role authenticated`)
  return user
}

async function call(fn: string, ...args: unknown[]) {
  const slots = args.map((_, i) => `$${i + 1}`).join(', ')
  const { rows } = await db.query<{ result: any }>(`select public.${fn}(${slots}) as result`, args)
  return rows[0].result
}

const rows = async (sql: string, params: unknown[] = []) => (await db.query<any>(sql, params)).rows

async function setup(closing = 15, due = 22, limit = 100000) {
  const user = await signIn()
  const account = randomUUID()
  const card = randomUUID()
  await call('create_account', account, 'Banco', 'checking', 500000)
  await call('create_card', card, account, 'Cartão', limit, closing, due)
  return { user, account, card }
}

async function buy(card: string, date: string, cents: number, parts = 1, confirm = false, id = randomUUID()) {
  await call('register_purchase', id, card, date, 'Compra', 'Lazer', cents, parts, confirm)
  return id
}

const invoices = (card: string) =>
  rows(
    `select id, to_char(closing_month, 'YYYY-MM') as month, to_char(starts_on, 'YYYY-MM-DD') as starts,
            to_char(closes_on, 'YYYY-MM-DD') as closes, to_char(effective_due_on, 'YYYY-MM-DD') as due,
            total_cents::int as total, remaining_cents::int as remaining, status
       from public.invoice_summary where card_id = $1 order by closing_month`,
    [card],
  )
const invoice = async (card: string, month: string) => (await invoices(card)).find((i) => i.month === month)
const balance = async (account: string) =>
  Number((await rows('select balance_cents from public.account_balances where id = $1', [account]))[0].balance_cents)

test('a purchase on the closing day goes to the next invoice; the due date skips the weekend', async () => {
  await today('2026-12-22')
  const { card } = await setup(10, 17)
  await buy(card, '2026-12-09', 100, 1, true)
  await buy(card, '2026-12-10', 200)
  assert.equal((await invoice(card, '2026-12')).total, 100)
  const next = await invoice(card, '2027-01')
  assert.deepEqual([next.total, next.starts, next.closes, next.due], [200, '2026-12-10', '2027-01-10', '2027-01-18'])
})

test('short months, leap year and holidays keep a chain without gaps', async () => {
  await today('2028-04-20')
  const { card } = await setup(31, 5)
  await buy(card, '2028-01-31', 100, 4, true)
  const list = await invoices(card)
  assert.deepEqual(list.map((i) => i.closes), ['2028-02-29', '2028-03-31', '2028-04-30', '2028-05-31'])
  list.slice(1).forEach((i, k) => assert.equal(i.starts, list[k].closes))
  // Carnival 2027: Monday 8 and Tuesday 9 February
  const [{ day }] = await (async () => {
    await db.exec('reset role')
    return rows(`select to_char(private.business_day(date '2027-02-06'), 'YYYY-MM-DD') as day`)
  })()
  assert.equal(day, '2027-02-10')
})

test('installments add up exactly and use the whole limit at once, without blocking', async () => {
  await today('2026-12-02')
  const { card } = await setup(15, 22, 5000)
  const id = randomUUID()
  const result = await call('register_purchase', id, card, '2026-12-01', 'TV', null, 10000, 3)
  assert.deepEqual([result.used_cents, result.available_cents, result.over_limit], [10000, -5000, true])
  const list = await invoices(card)
  assert.deepEqual(list.map((i) => [i.month, i.total, i.status]), [
    ['2026-12', 3334, 'open'], ['2027-01', 3333, 'future'], ['2027-02', 3333, 'future'],
  ])
})

test('sending the same request twice records it once', async () => {
  await today('2026-12-02')
  const { card, account } = await setup()
  const id = await buy(card, '2026-12-01', 900)
  await buy(card, '2026-12-01', 900, 1, false, id)
  const invoiceId = (await invoices(card))[0].id
  const payment = randomUUID()
  await call('pay_invoice', payment, invoiceId, account, 900, '2026-12-02')
  await call('pay_invoice', payment, invoiceId, account, 900, '2026-12-02')
  assert.equal((await invoices(card))[0].total, 900)
  assert.equal(await balance(account), 500000 - 900)
})

test('payments leave the account, are not spending, and drive the invoice status', async () => {
  await today('2026-12-02')
  const { card, account } = await setup()
  await buy(card, '2026-12-01', 1000)
  await today('2026-12-16')
  const { id } = (await invoices(card))[0]
  assert.equal((await invoices(card))[0].status, 'closed')

  await call('pay_invoice', randomUUID(), id, account, 400, '2026-12-16')
  assert.deepEqual([(await invoices(card))[0].status, (await invoices(card))[0].remaining], ['partial', 600])

  await today('2026-12-23') // due 22 December
  assert.equal((await invoices(card))[0].status, 'overdue')
  assert.equal((await invoices(card)).length, 1, 'the balance does not move by itself')

  await call('carry_balance', randomUUID(), id, 600)
  await call('add_card_charge', randomUUID(), card, '2026-12-23', 'Juros', 50)
  const [old, next] = await invoices(card)
  assert.deepEqual([old.status, old.remaining, next.total], ['paid', 0, 650])
  const [{ spent }] = await rows('select sum(cents)::int as spent from public.spending')
  assert.equal(spent, 1050, 'purchase and interest only')
  assert.equal(await balance(account), 500000 - 400)
})

test('a late purchase needs confirmation on a closed invoice and moves forward when it is paid', async () => {
  await today('2026-12-02')
  const { card, account } = await setup()
  await buy(card, '2026-12-01', 1000)
  await today('2026-12-18')
  await assert.rejects(buy(card, '2026-12-14', 100), /CONFIRM_CLOSED_INVOICE/)
  await buy(card, '2026-12-14', 100, 1, true)
  const first = (await invoices(card))[0]
  assert.equal(first.total, 1100)

  await call('pay_invoice', randomUUID(), first.id, account, 1100, '2026-12-18')
  await buy(card, '2026-12-14', 200)
  const list = await invoices(card)
  assert.deepEqual(list.map((i) => [i.month, i.total, i.status]), [['2026-12', 1100, 'paid'], ['2027-01', 200, 'open']])
  const [{ late }] = await rows('select late from public.card_entries where cents = 200')
  assert.equal(late, true)
})

test('overpayment becomes credit on the next invoice', async () => {
  await today('2026-12-02')
  const { card, account } = await setup()
  await buy(card, '2026-12-01', 1000)
  await today('2026-12-16')
  await call('pay_invoice', randomUUID(), (await invoices(card))[0].id, account, 1300, '2026-12-16')
  const [old, next] = await invoices(card)
  assert.deepEqual([old.remaining, next.total], [0, -300])
  assert.equal((await call('refresh_card', card)).used_cents, -300)
})

test('refunds are limited to the purchase and cancelling zeroes it', async () => {
  await today('2026-12-02')
  const { card } = await setup()
  const id = await buy(card, '2026-12-01', 9000, 3)
  await assert.rejects(call('refund_purchase', randomUUID(), id, 9001, '2026-12-02'), /INVALID_AMOUNT/)
  await call('refund_purchase', randomUUID(), id, 1000, '2026-12-02')
  await today('2026-12-20')
  await call('cancel_purchase', id)
  await call('cancel_purchase', id)
  const [{ net }] = await rows('select sum(cents)::int as net from public.card_entries where purchase_id = $1', [id])
  assert.equal(net, 0)
  assert.equal((await call('refresh_card', card)).used_cents, 0)
})

test('new card days only change cycles that have not started', async () => {
  await today('2026-12-02')
  const { card, account } = await setup(15, 22)
  await buy(card, '2026-12-01', 300, 3)
  await call('update_card', card, account, 'Cartão', 100000, 5, 12)
  const list = await invoices(card)
  assert.deepEqual(list.map((i) => [i.starts, i.closes]), [
    ['2026-11-15', '2026-12-15'], ['2026-12-15', '2027-01-05'], ['2027-01-05', '2027-02-05'],
  ])
})

test('deleting keeps the old version, and a paid invoice refuses it', async () => {
  await today('2026-12-02')
  const { card, account } = await setup()
  const wrong = await buy(card, '2026-12-01', 500)
  await call('delete_purchase', wrong)
  const [{ n }] = await rows(`select count(*)::int as n from public.audit_log where table_name = 'card_entries' and action = 'DELETE'`)
  assert.equal(n, 1)

  const paid = await buy(card, '2026-12-01', 700)
  await call('pay_invoice', randomUUID(), (await invoices(card))[0].id, account, 700, '2026-12-02')
  await assert.rejects(call('delete_purchase', paid), /PAID_INVOICE_USE_REFUND/)
})

test('deleting a refunded purchase takes back the credit it had moved forward, and only that', async () => {
  await today('2026-03-20')
  const { card } = await setup()
  const amounts = async () => (await invoices(card)).map((i) => [i.month, i.total])
  const wrong = await buy(card, '2026-03-10', 30000, 3, true)
  await call('refund_purchase', randomUUID(), wrong, 30000, '2026-03-11', true)
  await call('delete_purchase', wrong, true)
  assert.deepEqual(await amounts(), [['2026-03', 0], ['2026-04', 0], ['2026-05', 0]])

  // two credits on the same invoice: the one of the purchase that stays keeps moving forward
  const kept = await buy(card, '2026-03-10', 30000, 3, true)
  await call('refund_purchase', randomUUID(), kept, 30000, '2026-03-11', true)
  const gone = await buy(card, '2026-03-10', 600, 3, true)
  await call('refund_purchase', randomUUID(), gone, 600, '2026-03-11', true)
  await call('delete_purchase', gone, true)
  assert.deepEqual(await amounts(), [['2026-03', 0], ['2026-04', -10000], ['2026-05', 10000]])

  // the credit had already travelled through two closed invoices
  await today('2026-05-20')
  await call('refresh_card', card)
  await call('delete_purchase', kept, true)
  for (const i of await invoices(card)) assert.equal(i.total, 0, i.month)
})

test('a transfer moves money without being income or spending', async () => {
  await today('2026-12-02')
  const { account } = await setup()
  const savings = randomUUID()
  await call('create_account', savings, 'Reserva', 'savings', 0)
  const id = randomUUID()
  await call('transfer', id, account, savings, 2000, '2026-12-02', 'Guardar')
  assert.deepEqual([await balance(account), await balance(savings)], [498000, 2000])
  assert.equal((await rows('select * from public.spending')).length, 0)
  await call('delete_account_entry', id)
  assert.deepEqual([await balance(account), await balance(savings)], [500000, 0])
})

test('a card needs an account, and users cannot see or touch each other', async () => {
  await today('2026-12-02')
  const owner = await setup()
  await buy(owner.card, '2026-12-01', 100)
  await assert.rejects(call('create_card', randomUUID(), randomUUID(), 'Solto', 1, 1, 2), /ACCOUNT_NOT_FOUND/)

  await signIn()
  for (const table of ['accounts', 'cards', 'card_entries', 'invoice_summary', 'account_balances', 'spending']) {
    assert.equal((await rows(`select * from public.${table}`)).length, 0, table)
  }
  await assert.rejects(call('create_card', randomUUID(), owner.account, 'Alheio', 1, 1, 2), /ACCOUNT_NOT_FOUND/)
  await assert.rejects(buy(owner.card, '2026-12-01', 100), /CARD_NOT_FOUND/)
  await assert.rejects(rows(`insert into public.accounts values (gen_random_uuid(), auth.uid(), 'x', 'cash', 0)`), /permission denied/)
  await assert.rejects(rows(`update public.card_entries set cents = 1`), /permission denied/)
  await assert.rejects(rows(`select private.settle(c) from public.cards c`), /permission denied/)

  await db.exec(`reset role; set test.uid = ''; set role anon`)
  await assert.rejects(rows('select * from public.accounts'), /permission denied/)
  await assert.rejects(call('create_account', randomUUID(), 'x', 'cash', 0), /permission denied/)
})

test('cancelling after a paid parcel gives back exactly what was paid', async () => {
  await today('2026-12-02')
  const { card, account } = await setup()
  const id = await buy(card, '2026-12-01', 60000, 3)
  const first = (await invoices(card))[0]
  await today('2026-12-16')
  await call('pay_invoice', randomUUID(), first.id, account, 20000, '2026-12-16')
  await assert.rejects(call('delete_purchase', id), /PAID_INVOICE_USE_REFUND/)
  await call('cancel_purchase', id)
  assert.equal((await call('refresh_card', card)).used_cents, -20000)
  assert.deepEqual((await invoices(card)).map((i) => i.total), [20000, -20000, 0])
})

const purchaseParts = (id: string) =>
  rows(`select e.installment, e.cents::int as cents, to_char(i.closing_month, 'YYYY-MM') as month
          from public.card_entries e join public.invoices i on i.id = e.invoice_id
         where e.purchase_id = $1 and e.kind = 'purchase' order by e.installment`, [id])

test('editing an entry and a transfer moves balances and keeps the previous version', async () => {
  await today('2026-12-22')
  const { account } = await setup()
  const other = randomUUID()
  await call('create_account', other, 'Outra', 'cash', 0)
  const entry = randomUUID()
  await call('add_account_entry', entry, account, -5000, '2026-12-20', 'Mercado', 'Alimentação')
  await call('update_account_entry', entry, other, -4500, '2026-12-21', 'Feira', 'Alimentação')
  await call('update_account_entry', entry, other, -4500, '2026-12-21', 'Feira', 'Alimentação') // retry
  assert.deepEqual([await balance(account), await balance(other)], [500000, -4500])
  const versions = await rows(`select old_row->>'description' as description from public.audit_log where old_row->>'id' = $1`, [entry])
  assert.deepEqual(versions, [{ description: 'Mercado' }])

  const transfer = randomUUID()
  await call('transfer', transfer, account, other, 10000, '2026-12-20', 'Transferência')
  await call('update_transfer', transfer, other, account, 2000, '2026-12-20', 'Ajuste')
  assert.deepEqual([await balance(account), await balance(other)], [502000, -6500])
  await assert.rejects(call('update_account_entry', transfer, account, -1, '2026-12-20', 'x', null), /ENTRY_NOT_FOUND/)
  await assert.rejects(call('update_transfer', transfer, account, account, 1, '2026-12-20', 'x'), /INVALID_AMOUNT/)

  await signIn()
  await assert.rejects(call('update_account_entry', entry, other, -1, '2026-12-20', 'x', null), /ENTRY_NOT_FOUND/)
})

test('editing a purchase recalculates its parcels, also on another card', async () => {
  await today('2026-12-02')
  const { card, account } = await setup()
  const second = randomUUID()
  await call('create_card', second, account, 'Outro', 100000, 5, 12)
  const id = await buy(card, '2026-12-01', 60000, 3)
  await call('update_purchase', id, card, '2026-12-01', 10000, 3)
  assert.deepEqual((await purchaseParts(id)).map((p) => p.cents), [3334, 3333, 3333])
  await call('update_purchase', id, second, '2026-12-01', 10000, 2)
  assert.deepEqual(await purchaseParts(id), [
    { installment: 1, cents: 5000, month: '2026-12' },
    { installment: 2, cents: 5000, month: '2027-01' },
  ])
  assert.equal((await call('refresh_card', card)).used_cents, 0)
  await call('rename_purchase', id, 'Geladeira', 'Moradia')
  assert.equal((await rows('select description from public.card_entries where purchase_id = $1 limit 1', [id]))[0].description, 'Geladeira')
})

test('closed invoices ask first; paid and refunded purchases only change name and category', async () => {
  await today('2026-12-02')
  const { card, account } = await setup()
  const id = await buy(card, '2026-12-01', 30000, 3)
  const other = await buy(card, '2026-12-01', 5000)
  const first = (await invoices(card))[0]
  await today('2026-12-16')
  await assert.rejects(call('update_purchase', id, card, '2026-12-01', 33000, 3), /CONFIRM_CLOSED_INVOICE/)
  // a partial payment must not make the parcel jump to the open invoice while it is being rewritten
  await call('pay_invoice', randomUUID(), first.id, account, 6000, '2026-12-16')
  await call('update_purchase', id, card, '2026-12-01', 33000, 3, true)
  assert.deepEqual((await purchaseParts(id)).map((p) => p.month), ['2026-12', '2027-01', '2027-02'])

  await call('pay_invoice', randomUUID(), first.id, account, 10000, '2026-12-16')
  await assert.rejects(call('update_purchase', id, card, '2026-12-01', 1000, 1, true), /PAID_INVOICE_USE_REFUND/)
  await call('rename_purchase', id, 'Sofá', 'Moradia')

  const open = await buy(card, '2026-12-16', 2000)
  await call('refund_purchase', randomUUID(), open, 500, '2026-12-16')
  await assert.rejects(call('update_purchase', open, card, '2026-12-16', 3000, 1), /PURCHASE_REFUNDED/)
  await call('cancel_purchase', other)
  await assert.rejects(call('rename_purchase', other, 'x', null), /PURCHASE_CLOSED/)
})

test('each user keeps only their own monthly income', async () => {
  const user = await signIn()
  await db.query('insert into public.budgets (cents) values (160000)')
  await db.query('insert into public.budgets (cents) values (200000) on conflict (user_id) do update set cents = excluded.cents')
  assert.deepEqual(await rows('select user_id, cents::int as cents from public.budgets'), [{ user_id: user, cents: 200000 }])
  await assert.rejects(db.query('update public.budgets set cents = 0'), /check/)
  await signIn()
  assert.deepEqual(await rows('select * from public.budgets'), [])
  await db.exec('reset role; set role anon')
  await assert.rejects(rows('select * from public.budgets'), /permission denied/)
})

test('a fixed cost belongs to its owner and is paid from exactly one place', async () => {
  const mine = await setup()
  const add = (account: string | null, card: string | null) =>
    db.query(`insert into public.recurring (id, name, cents, category, day, account_id, card_id)
              values ($1, 'Netflix', 3990, 'Lazer', 31, $2, $3)`, [randomUUID(), account, card])

  await add(mine.account, null)
  await add(null, mine.card)
  await assert.rejects(add(mine.account, mine.card), /check/)
  await assert.rejects(add(null, null), /check/)
  await assert.rejects(db.query('update public.recurring set yearly_month = 13'), /check/)

  await signIn()
  assert.equal((await rows('select * from public.recurring')).length, 0)
  await assert.rejects(add(mine.account, null), /foreign key/)
})

test('a fixed cost is recorded once a month and comes back if the entry is removed', async () => {
  await today('2026-12-22')
  const mine = await setup()
  const fixed = async (account: string | null, card: string | null) => {
    const id = randomUUID()
    await db.query(`insert into public.recurring (id, name, cents, category, day, account_id, card_id)
                    values ($1, 'Internet', 9990, 'Moradia', 5, $2, $3)`, [id, account, card])
    return id
  }
  const posts = (id: string) => rows('select * from public.recurring_posts where recurring_id = $1', [id])
  const confirm = (id: string, entry: string, cents: number | null = 9990) => call('confirm_recurring', entry, id, cents, '2026-12-05')

  const fromAccount = await fixed(mine.account, null)
  const entry = randomUUID()
  await confirm(fromAccount, entry)
  await confirm(fromAccount, randomUUID()) // a second tap records nothing
  assert.equal((await rows(`select * from public.account_entries where description = 'Internet'`)).length, 1)
  await call('delete_account_entry', entry)
  assert.equal((await posts(fromAccount)).length, 0)

  const onCard = await fixed(null, mine.card)
  const purchase = randomUUID()
  await call('confirm_recurring', purchase, onCard, 9990, '2026-12-20', false)
  assert.equal((await posts(onCard))[0].purchase_id, purchase)
  await call('delete_purchase', purchase)
  assert.equal((await posts(onCard)).length, 0)

  await confirm(onCard, randomUUID(), null) // skipped
  assert.equal((await posts(onCard)).length, 1)
  await assert.rejects(db.query('delete from public.recurring_posts'), /permission denied/)

  await signIn()
  await assert.rejects(confirm(fromAccount, randomUUID()), /RECURRING_NOT_FOUND/)
})

test('renaming a category follows it everywhere; deleting moves what used it to Outros', async () => {
  await today('2026-12-22')
  const { account, card } = await setup()
  await call('add_account_entry', randomUUID(), account, -500, '2026-12-01', 'Cinema', 'Lazer')
  await buy(card, '2026-12-01', 1000, 1, true)
  await db.query(`insert into public.category_limits (category, cents) values ('Lazer', 5000)`)
  await db.query(`insert into public.recurring (id, name, cents, category, day, account_id) values ($1, 'Jogo', 100, 'Lazer', 5, $2)`, [randomUUID(), account])
  const used = async () => (await rows(`
    select category from public.account_entries where category is not null
    union all select category from public.purchases union all select category from public.recurring
    union all select category from public.category_limits`)).map((r) => r.category)

  await call('save_category', 'Lazer', 'Diversão')
  assert.deepEqual(await used(), ['Diversão', 'Diversão', 'Diversão', 'Diversão'])
  await assert.rejects(call('save_category', null, 'mercado'), /CATEGORY_EXISTS/)
  await assert.rejects(call('save_category', 'Outros', 'Resto'), /CATEGORY_LOCKED/)
  await call('save_category', null, ' Presentes ')
  await call('save_category', 'Diversão', null)
  assert.deepEqual(await used(), ['Outros', 'Outros', 'Outros'])
  const names = (await rows('select name from public.categories')).map((r) => r.name)
  assert.ok(names.includes('Presentes') && names.includes('Assinaturas') && !names.includes('Diversão'))
  await assert.rejects(db.query('delete from public.categories'), /permission denied/)
})

test('a profile photo is reachable only by its owner', async () => {
  const put = (name: string) => db.query(`insert into storage.objects values ('avatars', $1)`, [name])
  const owner = await signIn()
  await put(`${owner}/avatar`)
  await assert.rejects(put(`${owner}/another`), /row-level security/)
  await signIn()
  await assert.rejects(put(`${owner}/avatar`), /row-level security/)
  assert.equal((await rows('select * from storage.objects')).length, 0)
})

test('deleting a person takes everything of theirs, history included, and nothing else', async () => {
  await today('2026-12-22')
  const fill = async () => {
    const mine = await setup()
    const purchase = await buy(mine.card, '2026-12-01', 3000, 3, true)
    const open = (await invoices(mine.card))[0].id
    await call('pay_invoice', randomUUID(), open, mine.account, 500, '2026-12-20')
    const fixed = randomUUID()
    await db.query(`insert into public.recurring (id, name, cents, category, day, account_id) values ($1, 'Luz', 100, 'Moradia', 5, $2)`, [fixed, mine.account])
    await call('confirm_recurring', randomUUID(), fixed, 100, '2026-12-05')
    await db.query(`insert into public.goals (id, name, target_cents, saved_cents) values ($1, 'Viagem', 100, 0)`, [randomUUID()])
    await db.query(`insert into public.category_limits (category, cents) values ('Lazer', 5000)`)
    await db.query('insert into public.budgets (cents) values (100000)')
    await call('rename_purchase', purchase, 'Outra', 'Lazer') // leaves history behind
    return mine.user
  }
  const tables = ['accounts', 'cards', 'invoices', 'purchases', 'card_entries', 'account_entries', 'goals',
    'category_limits', 'budgets', 'recurring', 'recurring_posts', 'categories', 'audit_log']
  const count = async (user: string) => {
    const found: Record<string, number> = {}
    for (const t of tables) found[t] = (await rows(`select 1 from public.${t} where user_id = $1`, [user])).length
    return found
  }
  const gone = await fill()
  const stays = await fill()
  await db.exec('reset role')
  const before = await count(stays)
  assert.ok((await count(gone)).audit_log > 0)

  await db.query('delete from auth.users where id = $1', [gone])
  assert.deepEqual(Object.values(await count(gone)).filter(Boolean), [])
  assert.deepEqual(await count(stays), before)
})

// last on purpose: it lowers the ceilings for everyone
test('each person has a ceiling of rows, counted apart, and the history drops its oldest', async () => {
  await today('2026-12-22')
  await db.exec('reset role')
  await db.exec(`create or replace function private.row_limit(p_table text) returns int language sql immutable as
    $$ select case p_table when 'accounts' then 2 when 'goals' then 2 when 'audit_log' then 3 when 'card_entries' then 3 else 100 end $$`)

  const goal = (id: string = randomUUID()) =>
    db.query(`insert into public.goals (id, name, target_cents, saved_cents) values ($1, 'Viagem', 100, 0)
              on conflict (id) do update set saved_cents = public.goals.saved_cents + 1`, [id])
  const mine = await setup()
  const first = randomUUID()
  await goal(first)
  await goal()
  await assert.rejects(goal(), /ROW_LIMIT/)
  await goal(first) // changing what exists is still allowed at the ceiling
  await db.query('delete from public.goals where id = $1', [first])
  await goal() // and deleting frees the place

  for (let i = 0; i < 5; i++) await db.query('update public.goals set saved_cents = saved_cents + 1')
  const history = await rows('select id from public.audit_log order by id')
  assert.equal(history.length, 3)

  await call('create_account', randomUUID(), 'Carteira', 'cash', 0)
  await assert.rejects(call('create_account', randomUUID(), 'Outra', 'cash', 0), /ROW_LIMIT/)

  // the lines the app writes by itself while loading are not refused at the ceiling
  await buy(mine.card, '2026-11-01', 300, 3, true)
  await assert.rejects(buy(mine.card, '2026-12-01', 100, 1, true), /ROW_LIMIT/)
  await call('pay_invoice', randomUUID(), (await invoices(mine.card))[0].id, mine.account, 500, '2026-12-20')
  await call('refresh_card', mine.card)
  assert.equal((await rows(`select 1 from public.card_entries where kind like 'carry%'`)).length, 4) // two credits carried, above the ceiling of 3

  await signIn() // someone else starts from zero
  await goal()
  await goal()
  await assert.rejects(goal(), /ROW_LIMIT/)

  await assert.rejects(db.query('select * from private.row_counts'), /permission denied/)
  await assert.rejects(call('add_card_charge', randomUUID(), (await setup()).card, '2026-12-20', 'x'.repeat(101), 1, 'fee', true), /check/)
})

test('a mistyped payment can be undone until a later invoice is paid', async () => {
  await today('2026-12-02')
  const { card, account } = await setup()
  await buy(card, '2026-12-01', 10000)
  await today('2026-12-16')
  const amounts = async () => (await invoices(card)).map((i) => [i.total, i.remaining])
  const first = (await invoices(card))[0].id
  const typo = randomUUID()
  await call('pay_invoice', typo, first, account, 100000, '2026-12-16')
  await call('delete_account_entry', typo)
  assert.deepEqual(await amounts(), [[10000, 10000], [0, 0]])
  assert.equal(await balance(account), 500000)

  const again = randomUUID()
  await call('pay_invoice', again, first, account, 12000, '2026-12-16')
  await buy(card, '2026-12-16', 5000)
  const next = (await invoices(card))[1].id
  await call('pay_invoice', randomUUID(), next, account, 3000, '2026-12-16')
  await assert.rejects(call('delete_account_entry', again), /PAYMENT_HAS_CARRIED_CREDIT/)
})

test('archiving is refused while a fixed cost uses it, and keeps the payments of an archived card', async () => {
  await today('2026-12-02')
  const { card, account } = await setup()
  const fixed = randomUUID()
  const add = (column: string, value: string) =>
    db.query(`insert into public.recurring (id, name, cents, category, day, ${column}) values ($1, 'Fixo', 700, 'Lazer', 1, $2)`, [fixed, value])
  await add('card_id', card)
  await assert.rejects(call('archive_card', card), /HAS_FIXED_COSTS/)
  await db.query('delete from public.recurring where id = $1', [fixed])

  await buy(card, '2026-12-01', 500)
  const paid = randomUUID()
  await call('pay_invoice', paid, (await invoices(card))[0].id, account, 500, '2026-12-02')
  await call('archive_card', card)
  await assert.rejects(call('delete_account_entry', paid), /CARD_ARCHIVED/)

  await add('account_id', account)
  await assert.rejects(call('archive_account', account), /HAS_FIXED_COSTS/)
})
