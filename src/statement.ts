export type Transaction = {
  id: string
  date: string // YYYY-MM-DD
  description: string
  cents: number // positive = income, negative = expense
}
export type Kind = 'all' | 'in' | 'out'

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** One month of the statement: filtered, grouped by day (newest first), with totals of what is shown. */
export function statement(all: readonly Transaction[], month: string, kind: Kind, query: string) {
  const term = plain(query.trim())
  const shown = all
    .filter((t) => t.date.startsWith(month))
    .filter((t) => kind === 'all' || (kind === 'in' ? t.cents > 0 : t.cents < 0))
    .filter((t) => plain(t.description).includes(term))
    .sort((a, b) => b.date.localeCompare(a.date))

  let income = 0
  let expense = 0
  const days = new Map<string, Transaction[]>()
  for (const t of shown) {
    if (t.cents > 0) income += t.cents
    else expense -= t.cents
    days.set(t.date, [...(days.get(t.date) ?? []), t])
  }
  return { income, expense, balance: income - expense, days: [...days] }
}
