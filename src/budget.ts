import type { AccountEntry, Invoice } from './data.ts'

type Spent = { invoices: readonly Invoice[]; accountEntries: readonly AccountEntry[] }

/**
 * What a month (YYYY-MM) takes from the income: the invoices falling due in it, paid or not,
 * plus the expenses on accounts dated in it. Payments and transfers only move money.
 */
export function monthSpending({ invoices, accountEntries }: Spent, month: string) {
  const bills = invoices
    .filter((i) => i.effective_due_on.startsWith(month))
    .reduce((sum, i) => sum + Math.max(i.total_cents, 0), 0)
  const expenses = -accountEntries
    .filter((e) => e.kind === 'expense' && e.occurred_on.startsWith(month))
    .reduce((sum, e) => sum + e.cents, 0)
  return { bills, expenses }
}

/** Days from `date` (YYYY-MM-DD) to the end of its month, counting itself. */
export const daysLeft = (date: string) =>
  new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).getUTCDate() - Number(date.slice(8)) + 1
