import assert from 'node:assert/strict'
import test from 'node:test'
import { daysLeft, monthSpending } from '../src/budget.ts'
import type { AccountEntry, Invoice } from '../src/data.ts'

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
