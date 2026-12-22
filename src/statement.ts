export type Transaction = {
  id: string
  date: string // YYYY-MM-DD
  description: string
  cents: number // positive = money in, negative = money out
  /** Payments and transfers only move money: listed, but never income or expense. */
  neutral?: boolean
  /** A card refund gives back part of an expense: it lowers expenses instead of counting as income. */
  refund?: boolean
}
export type Kind = 'all' | 'in' | 'out'

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** One month of the statement: filtered, grouped by day (newest first), with totals of what is shown. */
export function statement<T extends Transaction>(all: readonly T[], month: string, kind: Kind, query: string) {
  const term = plain(query.trim())
  const shown = all
    .filter((t) => t.date.startsWith(month))
    .filter((t) => kind === 'all' || (kind === 'in' ? t.cents > 0 : t.cents < 0))
    .filter((t) => plain(t.description).includes(term))
    .sort((a, b) => b.date.localeCompare(a.date))

  let income = 0
  let expense = 0
  const days = new Map<string, T[]>()
  for (const t of shown) {
    if (!t.neutral) {
      if (t.cents > 0 && !t.refund) income += t.cents
      else expense -= t.cents
    }
    days.set(t.date, [...(days.get(t.date) ?? []), t])
  }
  return { income, expense, balance: income - expense, days: [...days] }
}
