import { committed, daysLeft, monthSpending } from './budget'
import type { Data } from './data'
import { today } from './dates'
import { formatCents } from './money'
import { supabase } from './supabase'
import { cents, Modal, MoneyField } from './ui'
import { limitTone } from './voice'

type Props = { data: Data; reload: () => Promise<unknown>; title: string }

type FormProps = { budget?: number; reload: () => Promise<unknown>; trigger: string; className: string }

export function BudgetForm({ budget, reload, trigger, className }: FormProps) {
  return (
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
}

/** How much of this month's income is already taken by invoices and expenses. */
export function MonthBudget({ data, reload, title }: Props) {
  const { budget } = data
  const date = today()
  const { bills, expenses } = monthSpending(data, date.slice(0, 7))
  const spent = bills + expenses
  const fixed = committed(data, date)

  if (budget === undefined) {
    return (
      <section className="panel month-budget" aria-label={title}>
        <h2>{title}</h2>
        <p className="lead">Quanto você recebe por mês?</p>
        <p className="hint">Com esse valor, o Wallet mostra quanto ainda resta depois das faturas e despesas do mês.</p>
        <BudgetForm budget={budget} reload={reload} trigger="Informar valor" className="button" />
      </section>
    )
  }

  const free = budget - spent - fixed
  // over the ceiling, the bar shows the proportion between what is spent and what is still to go
  const width = (part: number) => `${(part / Math.max(budget, spent + fixed)) * 100}%`

  return (
    <section className="panel month-budget" aria-label={title}>
      <div className="month-budget-head">
        <h2>{title}</h2>
        <BudgetForm budget={budget} reload={reload} trigger="Alterar" className="link" />
      </div>
      <p className="lead">{formatCents(Math.abs(free))}</p>
      <p className={limitTone(spent + fixed, budget) ?? 'hint'}>
        {free < 0 ? 'acima do teto' : free === 0 ? 'livres' : `livres · ${formatCents(Math.floor(free / daysLeft(date)))} por dia`}
      </p>
      <div className="split" aria-hidden="true">
        <span className="spent" style={{ width: width(spent) }} />
        <span className="fixed" style={{ width: width(fixed) }} />
      </div>
      <dl className="legend">
        <div><dt className="spent">Já gasto</dt><dd>{formatCents(spent)}</dd></div>
        {fixed > 0 && <div><dt className="fixed">Fixos a pagar</dt><dd>{formatCents(fixed)}</dd></div>}
        <div><dt>Teto do mês</dt><dd>{formatCents(budget)}</dd></div>
      </dl>
    </section>
  )
}
