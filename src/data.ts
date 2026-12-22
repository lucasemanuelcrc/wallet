import { useCallback, useEffect, useState } from 'react'
import { addMonths } from './dates'
import type { Transaction } from './statement'
import { supabase } from './supabase'

export type Account = { id: string; name: string; kind: string; balance_cents: number; forecast_cents: number }
export type Card = { id: string; account_id: string; name: string; limit_cents: number; closing_day: number; due_day: number; archived_at: string | null }
export type Invoice = {
  id: string; card_id: string; closing_month: string; starts_on: string; closes_on: string; effective_due_on: string
  total_cents: number; paid_cents: number; remaining_cents: number; status: 'future' | 'open' | 'closed' | 'partial' | 'paid' | 'overdue'
}
export type CardEntry = {
  id: string; invoice_id: string; purchase_id: string | null; kind: string
  installment: number | null; cents: number; occurred_on: string; description: string; late: boolean
}
export type AccountEntry = {
  id: string; account_id: string; kind: string; cents: number; occurred_on: string
  description: string; category: string | null; invoice_id: string | null
}
export type Purchase = { id: string; card_id: string; category: string | null; total_cents: number; installments: number; canceled_at: string | null }
export type Goal = { id: string; name: string; target_cents: number; saved_cents: number }
export type Limit = { category: string; cents: number }

export type Data = {
  accounts: Account[]; cards: Card[]; invoices: Invoice[]; cardEntries: CardEntry[]
  accountEntries: AccountEntry[]; purchases: Purchase[]; goals: Goal[]; limits: Limit[]
}

export const accountKinds = { checking: 'Conta corrente', savings: 'Poupança', cash: 'Dinheiro' } as const
export const categories = ['Alimentação', 'Moradia', 'Transporte', 'Saúde', 'Lazer', 'Educação', 'Salário', 'Outros'] as const

// The API returns at most 1000 rows per request, so read in pages.
async function all<T>(table: string, order: string): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await supabase.from(table).select('*').order(order).range(rows.length, rows.length + 999)
    if (error) throw new Error(error.message)
    rows.push(...(data as T[]))
    if (data.length < 1000) return rows
  }
}

export async function call(fn: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data
}

/** Runs a change that the database refuses on a closed invoice until the user confirms it. */
export async function callConfirming(fn: string, args: Record<string, unknown>) {
  try {
    return await call(fn, args)
  } catch (error) {
    if (!(error as Error).message.includes('CONFIRM_CLOSED_INVOICE')) throw error
    if (!window.confirm('Essa data é de uma fatura que já fechou. Deseja alterar a fatura fechada?')) throw new Error('CANCELLED')
    return await call(fn, { ...args, p_confirm_closed: true })
  }
}

const messages: Record<string, string> = {
  CANCELLED: 'Nada foi gravado.',
  INVALID_AMOUNT: 'Valor ou parcelas inválidos.',
  INVALID_DATE: 'Data inválida. Compras no cartão não podem ser futuras.',
  ACCOUNT_HAS_CARDS: 'Arquive antes os cartões ligados a essa conta.',
  CARD_HAS_BALANCE: 'O cartão ainda tem valores em aberto.',
  PAID_INVOICE_USE_REFUND: 'A fatura dessa compra já foi paga. Use o estorno.',
  PAYMENT_HAS_CARRIED_CREDIT: 'Esse pagamento gerou crédito para outra fatura e não pode ser desfeito.',
  INVOICE_NOT_OPEN: 'Essa fatura ainda não começou.',
  INVOICE_NOT_CLOSED: 'Só é possível levar o saldo de uma fatura fechada.',
  PURCHASE_CLOSED: 'Essa compra já foi cancelada ou excluída.',
  cards_check: 'Fechamento e vencimento precisam ser em dias diferentes.',
}
export const explain = (error: unknown) => {
  const text = (error as Error).message
  return Object.entries(messages).find(([code]) => text.includes(code))?.[1] ?? `Não foi possível concluir: ${text}`
}

async function load(): Promise<Data> {
  const cards = await all<Card>('cards', 'name')
  // creates the open invoice and moves leftover credit before reading
  await Promise.all(cards.filter((c) => !c.archived_at).map((c) => call('refresh_card', { p_card: c.id })))
  const [accounts, invoices, cardEntries, accountEntries, purchases, goals, limits] = await Promise.all([
    all<Account>('account_balances', 'name'),
    all<Invoice>('invoice_summary', 'closing_month'),
    all<CardEntry>('card_entries', 'id'),
    all<AccountEntry>('account_entries', 'id'),
    all<Purchase>('purchases', 'id'),
    all<Goal>('goals', 'name'),
    all<Limit>('category_limits', 'category'),
  ])
  return { accounts, cards, invoices, cardEntries, accountEntries, purchases, goals, limits }
}

export function useData() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const reload = useCallback(
    () => load().then((next) => { setData(next); setError('') }, (e) => setError(explain(e))),
    [],
  )
  useEffect(() => { void reload() }, [reload])
  return { data, error, reload }
}

export type Line = Transaction & { category: string | null; source: string; entry?: AccountEntry; card?: CardEntry }

/** Every movement as one list. Parcel k of a purchase shows k-1 months after the purchase. */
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
  // carried balances, credits and opening balances move debt between invoices: not spending
  const fromCards = data.cardEntries
    .filter((e) => e.kind === 'purchase' || e.kind === 'refund' || e.kind === 'fee')
    .map((e): Line => {
      const purchase = e.purchase_id ? purchases.get(e.purchase_id) : undefined
      const parcels = purchase && purchase.installments > 1 && e.kind === 'purchase' ? ` (${e.installment}/${purchase.installments})` : ''
      return {
        id: e.id, date: addMonths(e.occurred_on, (e.installment ?? 1) - 1), description: e.description + parcels,
        cents: -e.cents, refund: e.kind === 'refund', category: purchase?.category ?? null,
        source: cardName.get(invoiceCard.get(e.invoice_id)!) ?? 'Cartão', card: e,
      }
    })
  return [...fromAccounts, ...fromCards]
}
