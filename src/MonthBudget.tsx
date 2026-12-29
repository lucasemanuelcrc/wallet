import { WalletBoldDuotoneIcon } from '@solar-icons/react'
import { committed, daysLeft, monthSpending } from './budget'
import { CardHead } from './CardHead'
import type { Data } from './data'
import { formatMonth, today } from './dates'
import { formatCents } from './money'
import { supabase } from './supabase'
import { cents, Modal, MoneyField } from './ui'
import { limitTone } from './voice'

/** `band` lays it across the page, as on Planejamento. */
type Props = { data: Data; reload: () => Promise<unknown>; band?: boolean }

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
      <MoneyField name="income" label="Valor por mês" min={1} value={budget} big />
    </Modal>
  )
}

/** How much of this month's income is already taken by invoices and expenses. */
export function MonthBudget({ data, reload, band }: Props) {
  const { budget } = data
  const date = today()
  const { bills, expenses } = monthSpending(data, date.slice(0, 7))
  const spent = bills + expenses
  const fixed = committed(data, date)

  if (budget === undefined) {
    return (
      <section className="panel month-budget" aria-label="Seu mês">
        <h2>Quanto você recebe por mês?</h2>
        <p className="hint">Com esse valor, o Wallet mostra quanto ainda resta depois das faturas e despesas do mês.</p>
        <BudgetForm budget={budget} reload={reload} trigger="Informar valor" className="button" />
      </section>
    )
  }

  const free = budget - spent - fixed
  // over the ceiling, the bar shows the proportion between what is spent and what is still to go
  const width = (part: number) => `${(part / Math.max(budget, spent + fixed)) * 100}%`
  const lastDay = Number(date.slice(8)) + daysLeft(date) - 1
  const tone = limitTone(spent + fixed, budget)
  const month = formatMonth(date).split(' ')[0]

  const bar = (
    <div className="split" aria-hidden="true">
      <span className="spent" style={{ width: width(spent) }} />
      <span className="fixed" style={{ width: width(fixed) }} />
    </div>
  )
  const amount = (
    <p className={free < 0 ? 'big lead over' : 'big lead'}>{formatCents(Math.abs(free))}</p>
  )
  const perDay = free < 0 ? 'acima do teto' : free === 0 ? 'livres' : `${formatCents(Math.floor(free / daysLeft(date)))} por dia até o dia ${lastDay}`
  const spentRows = (
    <>
      <div><dt className="spent">Já gasto</dt><dd>{formatCents(spent)}</dd></div>
      {fixed > 0 && <div><dt className="fixed">Fixos a pagar</dt><dd>{formatCents(fixed)}</dd></div>}
    </>
  )

  if (band) {
    return (
      <section className="panel month-budget band" aria-label="Orçamento do mês">
        <div>
          <small className="weak">{free < 0 ? `Passou do teto em ${month}` : `Livre em ${month}`}</small>
          {amount}
          <small className={tone ?? 'weak'}>{perDay}</small>
        </div>
        <div>
          {bar}
          <dl className="legend">{spentRows}</dl>
        </div>
        <div className="ceiling">
          <div>
            <small className="weak">Teto do mês</small>
            <p className="big">{formatCents(budget)}</p>
          </div>
          <BudgetForm budget={budget} reload={reload} trigger="Alterar" className="link" />
        </div>
      </section>
    )
  }

  return (
    <section className="panel month-budget" aria-label="Seu mês">
      <CardHead Icon={WalletBoldDuotoneIcon} title="Seu mês" subtitle={free < 0 ? 'O mês passou do teto' : 'Quanto ainda dá para gastar'}>
        <BudgetForm budget={budget} reload={reload} trigger="Alterar" className="link" />
      </CardHead>
      <div>
        {amount}
        <p className={tone ?? 'weak'}>{free > 0 ? `livres · ${perDay}` : perDay}</p>
      </div>
      <div>
        {bar}
        <dl className="legend">
          {spentRows}
          <div><dt>Teto do mês</dt><dd>{formatCents(budget)}</dd></div>
        </dl>
      </div>
    </section>
  )
}
