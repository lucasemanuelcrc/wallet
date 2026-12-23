import type { AccountEntry, Card, Invoice, Recurring, RecurringPost } from './data.ts'
import { addMonths } from './dates.ts'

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

/** What the fixed costs take in a year; paused ones are left out. */
export const yearlyFixed = (items: readonly { cents: number; paused_at: string | null; yearly_month?: number | null }[]) =>
  items.reduce((sum, r) => sum + (r.paused_at ? 0 : r.cents * (r.yearly_month ? 1 : 12)), 0)

/** Whether a fixed cost is charged in the month of `date`. */
export const chargedIn = (item: { yearly_month?: number | null }, date: string) =>
  !item.yearly_month || item.yearly_month === Number(date.slice(5, 7))

/** The date a fixed cost falls due in the month of `date`. */
export function dueDate(day: number, date: string) {
  const last = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).getUTCDate()
  return `${date.slice(0, 7)}-${String(Math.min(day, last)).padStart(2, '0')}`
}

type Fixed = { recurring: readonly Recurring[]; recurringPosts: readonly RecurringPost[]; cards: readonly Card[] }

/**
 * Fixed costs still to leave this month's budget: not paused, not yet confirmed or skipped.
 * On a card they only count when their invoice falls due this month, as `monthSpending` does.
 */
export function committed({ recurring, recurringPosts, cards }: Fixed, date: string) {
  const month = date.slice(0, 7)
  return recurring
    .filter((r) => !r.paused_at && chargedIn(r, date) && !recurringPosts.some((p) => p.recurring_id === r.id && p.month.startsWith(month)))
    .filter((r) => {
      if (!r.card_id) return true
      const card = cards.find((c) => c.id === r.card_id)
      // bought before this month's closing, on an invoice that is due in the same month
      return !!card && card.due_day > card.closing_day && dueDate(r.day, date) < dueDate(card.closing_day, date)
    })
    .reduce((sum, r) => sum + r.cents, 0)
}

/**
 * Charges arriving in the next `days`, soonest first, so there is time to cancel.
 * Today's are left out: they are already waiting to be confirmed.
 */
export function upcoming({ recurring, recurringPosts }: Omit<Fixed, 'cards'>, date: string, days = 5) {
  const nextMonth = addMonths(`${date.slice(0, 7)}-01`, 1)
  return recurring
    .filter((r) => !r.paused_at)
    .flatMap((r) => [date, nextMonth]
      .filter((m) => chargedIn(r, m) && !recurringPosts.some((p) => p.recurring_id === r.id && p.month.startsWith(m.slice(0, 7))))
      .map((m) => {
        const on = dueDate(r.day, m)
        return { item: r, on, inDays: (Date.parse(on) - Date.parse(date)) / 86_400_000 }
      }))
    .filter((c) => c.inDays > 0 && c.inDays <= days)
    .sort((a, b) => a.on.localeCompare(b.on))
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
