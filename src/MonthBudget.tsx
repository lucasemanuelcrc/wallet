import { daysLeft, monthSpending } from './budget'
import type { Data } from './data'
import { formatMonth, today } from './dates'
import { formatCents } from './money'
import { supabase } from './supabase'
import { cents, Modal, MoneyField } from './ui'
import { limitTone } from './voice'

type Props = { data: Data; reload: () => Promise<unknown>; title: string }

/** How much of this month's income is already taken by invoices and expenses. */
export function MonthBudget({ data, reload, title }: Props) {
  const { budget } = data
  const date = today()
  const { bills, expenses } = monthSpending(data, date.slice(0, 7))
  const spent = bills + expenses

  const form = (trigger: string, className: string) => (
    <Modal
      title="Quanto você recebe por mês?"
      trigger={trigger}
      className={className}
      done="Orçamento salvo."
      onSave={async (values) => {
        const { error } = await supabase.from('budgets').upsert({ cents: cents(values, 'income') }, { onConflict: 'user_id' })
        if (error) throw new Error(error.message)
        await reload()
      }}
    >
      <p className="hint">Esse valor vira o teto do mês, comparado com as faturas e despesas.</p>
      <MoneyField name="income" label="Valor por mês" min={1} value={budget} />
    </Modal>
  )

  if (budget === undefined) {
    return (
      <section className="panel month-budget" aria-label={title}>
        <h2>{title}</h2>
        <p className="lead">Quanto você recebe por mês?</p>
        <p className="hint">Com esse valor, o Wallet mostra quanto ainda resta depois das faturas e despesas do mês.</p>
        {form('Informar valor', 'button')}
      </section>
    )
  }

  const remaining = budget - spent
  // over the ceiling, the bar shows the proportion between the two kinds of spending
  const width = (part: number) => `${(part / Math.max(budget, spent)) * 100}%`

  return (
    <section className="panel month-budget" aria-label={title}>
      <div className="month-budget-head">
        <h2>{title} · {formatMonth(date)}</h2>
        {form('Alterar', 'link')}
      </div>
      <p className="lead">{remaining >= 0 ? `Restam ${formatCents(remaining)}` : `Passou ${formatCents(-remaining)} do teto`}</p>
      <p className={limitTone(spent, budget) ?? 'hint'}>
        {formatCents(spent)} de {formatCents(budget)}
        {remaining > 0 && ` · cerca de ${formatCents(Math.floor(remaining / daysLeft(date)))} por dia até o fim do mês`}
      </p>
      <div className="split" aria-hidden="true">
        <span className="bills" style={{ width: width(bills) }} />
        <span className="expenses" style={{ width: width(expenses) }} />
      </div>
      <dl className="legend">
        <div><dt className="bills">Faturas do mês</dt><dd>{formatCents(bills)}</dd></div>
        <div><dt className="expenses">Despesas em conta</dt><dd>{formatCents(expenses)}</dd></div>
      </dl>
    </section>
  )
}
