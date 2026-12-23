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

/** What the fixed costs take in a month; paused ones are left out. */
export const monthlyFixed = (items: readonly { cents: number; paused_at: string | null }[]) =>
  items.reduce((sum, r) => sum + (r.paused_at ? 0 : r.cents), 0)

/** The date a fixed cost falls due in the month of `date`. */
export function dueDate(day: number, date: string) {
  const last = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).getUTCDate()
  return `${date.slice(0, 7)}-${String(Math.min(day, last)).padStart(2, '0')}`
}

/** Days from `date` (YYYY-MM-DD) to the end of its month, counting itself. */
export const daysLeft = (date: string) =>
  new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).getUTCDate() - Number(date.slice(8)) + 1

type Movement = { date: string; cents: number; category: string | null; neutral?: boolean; refund?: boolean }

/** Spending of a month (YYYY-MM) per category, biggest first. Refunds give back to their category. */
export function byCategory(movements: readonly Movement[], month: string) {
  const totals = new Map<string, number>()
  for (const t of movements) {
    if (t.neutral || !t.date.startsWith(month) || (t.cents > 0 && !t.refund)) continue
    const name = t.category ?? 'Sem categoria'
    totals.set(name, (totals.get(name) ?? 0) - t.cents)
  }
  return [...totals].filter(([, total]) => total > 0).sort((a, b) => b[1] - a[1])
}
