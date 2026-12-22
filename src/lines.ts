import type { AccountEntry, CardEntry, Data } from './data.ts'
import { addMonths } from './dates.ts'
import type { Transaction } from './statement.ts'

export type Line = Transaction & {
  category: string | null
  source: string
  canceled?: boolean
  entry?: AccountEntry
  card?: CardEntry
}

/** Parcel k of a purchase counts k-1 months after the purchase. */
const parcelDate = (e: CardEntry) => addMonths(e.occurred_on, (e.installment ?? 1) - 1)

/** Every movement as one list. */
export function lines(data: Data): Line[] {
  const accountName = new Map(data.accounts.map((a) => [a.id, a.name]))
  const invoiceCard = new Map(data.invoices.map((i) => [i.id, i.card_id]))
  const cardName = new Map(data.cards.map((c) => [c.id, c.name]))
  const purchases = new Map(data.purchases.map((p) => [p.id, p]))

  const fromAccounts = data.accountEntries.map((e): Line => ({
    id: e.id, date: e.occurred_on, description: e.description, cents: e.cents, category: e.category,
    neutral: e.kind !== 'income' && e.kind !== 'expense',
    source: accountName.get(e.account_id) ?? 'Conta arquivada', entry: e,
  }))

  const line = (e: CardEntry, id: string, date: string, cents: number): Line => {
    const purchase = e.purchase_id ? purchases.get(e.purchase_id) : undefined
    const parcels = purchase && purchase.installments > 1 && e.kind === 'purchase' ? ` (${e.installment}/${purchase.installments})` : ''
    return {
      id, date, description: e.description + parcels, cents, refund: e.kind === 'refund',
      category: purchase?.category ?? null, canceled: Boolean(purchase?.canceled_at),
      source: cardName.get(invoiceCard.get(e.invoice_id)!) ?? 'Cartão', card: e,
    }
  }

  // carried balances, credits and opening balances move debt between invoices: not spending
  const spending = data.cardEntries.filter((e) => e.kind === 'purchase' || e.kind === 'refund' || e.kind === 'fee')
  const isCancellation = (e: CardEntry) =>
    e.kind === 'refund' && e.description.startsWith('Cancelamento') && Boolean(purchases.get(e.purchase_id!)?.canceled_at)
  const fromCards = spending
    .filter((e) => !isCancellation(e))
    .map((e) => line(e, e.id, e.kind === 'purchase' ? parcelDate(e) : e.occurred_on, -e.cents))

  // A cancellation gives back each later parcel in its own month; the rest counts on the day it was made.
  const byPurchase = new Map<string, CardEntry[]>()
  for (const e of spending.filter(isCancellation)) byPurchase.set(e.purchase_id!, [...(byPurchase.get(e.purchase_id!) ?? []), e])
  for (const [purchaseId, reversals] of byPurchase) {
    const [first] = reversals
    let left = -reversals.reduce((sum, e) => sum + e.cents, 0)
    const later = spending
      .filter((e) => e.purchase_id === purchaseId && e.kind === 'purchase' && parcelDate(e).slice(0, 7) > first.occurred_on.slice(0, 7))
      .sort((a, b) => b.installment! - a.installment!)
    for (const parcel of later) {
      const part = Math.min(parcel.cents, Math.max(left, 0))
      if (part) fromCards.push(line(first, `${first.id}-${parcel.installment}`, parcelDate(parcel), part))
      left -= part
    }
    if (left) fromCards.push(line(first, first.id, first.occurred_on, left))
  }

  return [...fromAccounts, ...fromCards]
}
