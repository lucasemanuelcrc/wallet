import { useCallback, useEffect, useState, startTransition } from 'react'
import { ask } from './feedback'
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
  description: string; category: string | null; invoice_id: string | null; transfer_id: string | null
}
export type Purchase = { id: string; card_id: string; purchased_on: string; description: string; category: string | null; total_cents: number; installments: number; canceled_at: string | null }
export type Goal = { id: string; name: string; target_cents: number; saved_cents: number }
export type Limit = { category: string; cents: number }

/** A subscription or fixed cost. Paid from an account or on a card, never both. */
export type Recurring = {
  id: string; name: string; cents: number; category: string; day: number
  account_id: string | null; card_id: string | null; paused_at: string | null
  /** 1-12 when charged once a year, in that month; null every month. */
  yearly_month: number | null
}

/** A month of a fixed cost already dealt with; with neither id it was skipped. */
export type RecurringPost = { recurring_id: string; month: string; account_entry_id: string | null; purchase_id: string | null }

export type Data = {
  accounts: Account[]; cards: Card[]; invoices: Invoice[]; cardEntries: CardEntry[]
  accountEntries: AccountEntry[]; purchases: Purchase[]; goals: Goal[]; limits: Limit[]; recurring: Recurring[]; recurringPosts: RecurringPost[]
  /** What the person receives per month, when informed. */
  budget?: number
  categories: string[]
}

export const accountKinds = { checking: 'Conta corrente', savings: 'Poupança', cash: 'Dinheiro' } as const
/** The two the database will not rename or delete. */
export const lockedCategories = ['Salário', 'Outros']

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
    if (!(await ask('Alterar uma fatura fechada?', 'Essa data é de uma fatura que já fechou.', 'Alterar fatura', false))) throw new Error('CANCELLED')
    return await call(fn, { ...args, p_confirm_closed: true })
  }
}

const messages: Record<string, string> = {
  CANCELLED: 'Tudo bem, nada foi gravado.',
  ROW_LIMIT: 'Sua conta chegou ao limite de registros deste tipo, então este não foi gravado.',
  PURCHASE_REFUNDED: 'Essa compra já tem estorno. Dá para mudar apenas o nome e a categoria.',
  INVALID_AMOUNT: 'Confira o valor e o número de parcelas.',
  INVALID_DATE: 'Confira a data. Compras no cartão não podem ser no futuro.',
  ACCOUNT_HAS_CARDS: 'Essa conta ainda tem cartão ligado. Arquive o cartão primeiro.',
  CARD_HAS_BALANCE: 'Esse cartão ainda tem valores em aberto. Depois de quitados, dá para arquivar.',
  PAID_INVOICE_USE_REFUND: 'A fatura dessa compra já foi paga. Para desfazer, use o estorno.',
  NOT_AUTHENTICATED: 'Sua sessão terminou. Entre de novo para continuar.',
  _NOT_FOUND: 'Não encontramos esse item. Atualize a página e tente de novo.',
  PAYMENT_HAS_CARRIED_CREDIT: 'O crédito desse pagamento já entrou numa fatura que tem pagamento. Desfaça aquele primeiro.',
  CARD_ARCHIVED: 'Esse cartão está arquivado, então o pagamento não pode ser desfeito.',
  HAS_FIXED_COSTS: 'Ainda há gasto fixo saindo daqui. Troque a origem ou exclua o gasto em Planejamento.',
  SAME_ACCOUNT: 'Escolha contas diferentes para a transferência.',
  INVOICE_NOT_OPEN: 'Essa fatura ainda não começou.',
  INVOICE_NOT_CLOSED: 'Só é possível levar o saldo de uma fatura fechada.',
  PURCHASE_CLOSED: 'Essa compra já foi cancelada ou excluída.',
  captcha_failed: 'A verificação de segurança não passou. Espere ela terminar e tente de novo.',
  WRONG_PASSWORD: 'A senha atual não confere.',
  current_password_mismatch: 'A senha atual não confere.',
  reauthentication_needed: 'Por segurança, saia da conta, entre de novo e troque a senha em seguida.',
  same_password: 'Use uma senha diferente da atual.',
  weak_password: 'Escolha uma senha mais forte.',
  BAD_IMAGE: 'Não deu para ler essa imagem. Tente uma foto em JPG ou PNG.',
  CATEGORY_EXISTS: 'Já existe uma categoria com esse nome.',
  CATEGORY_LOCKED: 'Essa categoria é padrão e não pode ser alterada.',
  cards_check: 'Fechamento e vencimento precisam ser em dias diferentes.',
}
export const explain = (error: unknown) => {
  const text = (error as Error).message
  const known = Object.entries(messages).find(([code]) => text.includes(code))?.[1]
  if (known) return known
  console.error(error) // the technical detail stays out of the screen
  return /fetch|network/i.test(text)
    ? 'Parece que a conexão caiu. Confira a internet e tente de novo.'
    : 'Algo não saiu como esperado. Tente de novo em instantes.'
}

/** What hangs on the cards has to wait for them to be refreshed. */
async function loadCards() {
  const cards = await all<Card>('cards', 'name')
  // creates the open invoice and moves leftover credit before reading
  await Promise.all(cards.filter((c) => !c.archived_at).map((c) => call('refresh_card', { p_card: c.id })))
  const [invoices, cardEntries, purchases] = await Promise.all([
    all<Invoice>('invoice_summary', 'closing_month'),
    all<CardEntry>('card_entries', 'id'),
    all<Purchase>('purchases', 'id'),
  ])
  return { cards, invoices, cardEntries, purchases }
}

async function load(): Promise<Data> {
  const [{ cards, invoices, cardEntries, purchases }, [accounts, accountEntries, goals, limits, budgets, recurring, recurringPosts, categoryRows]] = await Promise.all([
    loadCards(),
    Promise.all([
      all<Account>('account_balances', 'name'),
      all<AccountEntry>('account_entries', 'id'),
      all<Goal>('goals', 'name'),
      all<Limit>('category_limits', 'category'),
      all<{ cents: number }>('budgets', 'user_id'),
      all<Recurring>('recurring', 'day'),
      all<RecurringPost>('recurring_posts', 'month'),
      all<{ name: string }>('categories', 'name'),
    ]),
  ])
  // "Outros" closes the list
  const categories = categoryRows.map((c) => c.name).sort((a, b) => Number(a === 'Outros') - Number(b === 'Outros') || a.localeCompare(b, 'pt-BR'))
  return { accounts, cards, invoices, cardEntries, accountEntries, purchases, goals, limits, recurring, recurringPosts, budget: budgets[0]?.cents, categories }
}

export function useData() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const reload = useCallback(
    () => load().then((next) => { startTransition(() => setData(next)); setError('') }, (e) => setError(explain(e))),
    [],
  )
  useEffect(() => { void reload() }, [reload])
  return { data, error, reload }
}
