import assert from 'node:assert/strict'
import test from 'node:test'
import { byCategory, committed, daysLeft, dueDate, yearlyFixed, monthSpending, upcoming } from '../src/budget.ts'
import type { AccountEntry, Card, Invoice, Recurring, RecurringPost } from '../src/data.ts'

const invoice = (effective_due_on: string, total_cents: number) => ({ effective_due_on, total_cents }) as Invoice
const entry = (kind: string, occurred_on: string, cents: number) => ({ kind, occurred_on, cents }) as AccountEntry

test('only what belongs to the month is counted, once', () => {
  const data = {
    invoices: [invoice('2026-12-22', 60000), invoice('2027-01-22', 20000), invoice('2026-12-05', -500)],
    accountEntries: [
      entry('expense', '2026-12-01', -20000),
      entry('expense', '2026-12-31', -5000), // scheduled, still this month
      entry('expense', '2026-11-30', -999),
      entry('invoice_payment', '2026-12-22', -60000),
      entry('transfer_out', '2026-12-10', -1000),
      entry('income', '2026-12-10', 30000),
    ],
  }
  assert.deepEqual(monthSpending(data, '2026-12'), { bills: 60000, expenses: 25000 })
  assert.deepEqual([daysLeft('2026-12-22'), daysLeft('2028-02-29'), daysLeft('2027-02-01')], [10, 1, 28])
})

test('spending per category ignores income and transfers and subtracts refunds', () => {
  const move = (cents: number, category: string | null, extra = {}) => ({ date: '2026-12-10', cents, category, ...extra })
  const moves = [
    move(-5000, 'Lazer'), move(-9000, 'Moradia'), move(2000, 'Lazer', { refund: true }), move(70000, 'Salário'),
    move(-100, null), move(-8000, 'Lazer', { neutral: true }), { date: '2026-11-30', cents: -1, category: 'Lazer' },
  ]
  assert.deepEqual(byCategory(moves, '2026-12'), [['Moradia', 9000], ['Lazer', 3000], ['Sem categoria', 100]])
})

test('paused fixed costs do not count', () => {
  assert.equal(yearlyFixed([{ cents: 3990, paused_at: null }, { cents: 150000, paused_at: '2026-12-01' }, { cents: 10, paused_at: null, yearly_month: 3 }]), 3990 * 12 + 10)
})

test('a fixed cost falls due on its day, or on the last one of a shorter month', () => {
  assert.equal(dueDate(5, '2026-12-22'), '2026-12-05')
  assert.equal(dueDate(31, '2027-02-10'), '2027-02-28')
})

test('the reminder covers the next days, across the turn of the month', () => {
  const fixed = (id: string, day: number, extra = {}) => ({ id, day, cents: 1, paused_at: null, ...extra }) as Recurring
  const recurring = [
    fixed('today', 30), fixed('tomorrow', 31), fixed('next-year', 2), fixed('too-far', 10),
    fixed('paused', 2, { paused_at: '2026-12-01' }), fixed('paid-early', 31),
    fixed('yearly-january', 3, { yearly_month: 1 }), fixed('yearly-june', 3, { yearly_month: 6 }),
  ]
  const recurringPosts = [{ recurring_id: 'paid-early', month: '2026-12-01' }] as RecurringPost[]
  assert.deepEqual(
    upcoming({ recurring, recurringPosts }, '2026-12-30').map((c) => [c.item.id, c.inDays]),
    [['tomorrow', 1], ['next-year', 3], ['yearly-january', 4]],
  )
})

test('committed counts only what will still leave this month', () => {
  const fixed = (id: string, cents: number, extra = {}) => ({ id, cents, day: 25, card_id: null, paused_at: null, ...extra }) as Recurring
  const card = (id: string, closing_day: number, due_day: number) => ({ id, closing_day, due_day }) as Card
  const data = {
    cards: [card('same-month', 28, 30), card('next-month', 11, 16)],
    recurring: [
      fixed('account', 1), fixed('this-december', 2, { yearly_month: 12 }), fixed('next-march', 4, { yearly_month: 3 }), fixed('confirmed', 10), fixed('paused', 100, { paused_at: '2026-12-01' }),
      fixed('before-closing', 1000, { card_id: 'same-month' }), fixed('due-next-month', 10000, { card_id: 'next-month' }),
      fixed('after-closing', 100000, { card_id: 'same-month', day: 29 }),
    ],
    recurringPosts: [{ recurring_id: 'confirmed', month: '2026-12-01' }, { recurring_id: 'account', month: '2026-11-01' }] as RecurringPost[],
  }
  assert.equal(committed(data, '2026-12-22'), 1003)
})
