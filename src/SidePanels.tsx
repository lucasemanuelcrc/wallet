import { MoneyBagBoldDuotoneIcon } from '@solar-icons/react'
import { byCategory } from './budget'
import type { Data } from './data'
import { formatMonth } from './dates'
import type { Line } from './lines'
import { formatCents } from './money'

/** Where the month's money went, biggest first. */
export function Categories({ lines, month }: { lines: readonly Line[]; month: string }) {
  const rows = byCategory(lines, month.slice(0, 7))
  return (
    <section className="panel summary" aria-labelledby="categories-title">
      <h2 id="categories-title">Gastos por categoria</h2>
      {rows.length === 0 ? (
        <p className="hint">Nenhum gasto em {formatMonth(month)}.</p>
      ) : (
        <ul>
          {rows.map(([category, total]) => (
            <li key={category}>
              <span>{category}</span>
              <strong>{formatCents(total)}</strong>
              <progress max={rows[0][1]} value={total} aria-hidden="true" />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** The two totals behind the accounts and cards on screen. */
export function Totals({ data }: { data: Data }) {
  const open = new Set(data.cards.filter((c) => !c.archived_at).map((c) => c.id))
  const invoices = data.invoices.filter((i) => open.has(i.card_id))
  const sum = (future: boolean) => invoices.filter((i) => (i.status === 'future') === future).reduce((total, i) => total + Math.max(i.remaining_cents, 0), 0)
  return (
    <section className="panel summary" aria-labelledby="totals-title">
      <h2 id="totals-title" className="side-title tone-cyan"><MoneyBagBoldDuotoneIcon size={20} aria-hidden="true" />Resumo</h2>
      <dl>
        <div><dt>Nas contas</dt><dd>{formatCents(data.accounts.reduce((total, a) => total + a.balance_cents, 0))}</dd></div>
        <div><dt>Faturas a pagar</dt><dd>{formatCents(sum(false))}</dd></div>
        <div><dt>Parcelas futuras</dt><dd>{formatCents(sum(true))}</dd></div>
      </dl>
    </section>
  )
}
