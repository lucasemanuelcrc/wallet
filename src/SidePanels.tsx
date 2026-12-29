import { PieChart2BoldDuotoneIcon } from '@solar-icons/react'
import { useState } from 'react'
import { byCategory } from './budget'
import { CardHead } from './CardHead'
import { categoryIcon } from './categoryIcons'
import type { Data } from './data'
import { formatMonth } from './dates'
import type { Line } from './lines'
import { formatCents } from './money'
import { Empty } from './ui'

/** Where the month's money went, biggest first. On a phone it folds into one bar. */
export function Categories({ lines, month }: { lines: readonly Line[]; month: string }) {
  const [open, setOpen] = useState(false)
  const rows = byCategory(lines, month.slice(0, 7))
  const total = rows.reduce((sum, [, cents]) => sum + cents, 0)
  const percent = (cents: number) => Math.round((cents / total) * 100)

  return (
    <section className={open ? 'panel cats open-list' : 'panel cats'} aria-label="Para onde foi">
      <CardHead Icon={PieChart2BoldDuotoneIcon} title="Para onde foi">
        {rows.length > 0 && (
          <button type="button" className="link only-phone" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Fechar' : 'Ver categorias ›'}
          </button>
        )}
      </CardHead>
      {rows.length === 0 ? (
        <Empty Icon={PieChart2BoldDuotoneIcon} title="Nenhum gasto" text={`Os gastos de ${formatMonth(month)} por categoria aparecem aqui.`} />
      ) : (
        <>
          <p className="big total">{formatCents(total)}</p>
          <div className="stacked" aria-hidden="true">
            {rows.map(([category, cents]) => <i key={category} style={{ width: `${(cents / total) * 100}%` }} />)}
          </div>
          <p className="top3">
            {rows.slice(0, 3).map(([category, cents]) => <span key={category}>{category} <span className="weak">{percent(cents)}%</span></span>)}
          </p>
          <ul>
            {rows.map(([category, cents]) => {
              const Icon = categoryIcon(category)
              return (
                <li key={category}>
                  <span className="ic gray"><Icon size={17} aria-hidden="true" /></span>
                  <span>{category} <small className="weak">{percent(cents)}%</small></span>
                  <strong>{formatCents(cents)}</strong>
                  <progress max={total} value={cents} aria-hidden="true" />
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}

/** The figures behind the accounts and cards on screen. */
export function cardTotals(data: Data) {
  const cards = data.cards.filter((c) => !c.archived_at)
  const open = new Set(cards.map((c) => c.id))
  const invoices = data.invoices.filter((i) => open.has(i.card_id))
  const owed = (future: boolean) => invoices.filter((i) => (i.status === 'future') === future).reduce((sum, i) => sum + Math.max(i.remaining_cents, 0), 0)
  const limit = cards.reduce((sum, c) => sum + c.limit_cents, 0)
  const used = invoices.reduce((sum, i) => sum + i.remaining_cents, 0)
  return { toPay: owed(false), future: owed(true), available: limit - used }
}
