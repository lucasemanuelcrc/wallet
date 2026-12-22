import { AltArrowLeftBoldIcon, AltArrowRightBoldIcon, BillListBoldDuotoneIcon, MagnifierBoldDuotoneIcon } from '@solar-icons/react'
import { useState } from 'react'
import { formatCents } from './money'
import { statement, type Kind, type Transaction } from './statement'

const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })
const dayName = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
const kinds: [Kind, string][] = [['all', 'Tudo'], ['in', 'Entradas'], ['out', 'Saídas']]

// shortcut: nothing is stored yet; replace with the user's transactions when the back-end exists.
const transactions: Transaction[] = []

export function Statement() {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [kind, setKind] = useState<Kind>('all')
  const [query, setQuery] = useState('')
  const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`
  const { income, expense, balance, days } = statement(transactions, key, kind, query)
  const step = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1))

  return (
    <>
      <header className="page-head">
        <h1>Extrato</h1>
        <div className="month">
          <button type="button" onClick={() => step(-1)} aria-label="Mês anterior">
            <AltArrowLeftBoldIcon size={18} aria-hidden="true" />
          </button>
          <span aria-live="polite">{monthName.format(month)}</span>
          <button type="button" onClick={() => step(1)} aria-label="Próximo mês">
            <AltArrowRightBoldIcon size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      <dl className="panel totals">
        <div><dt>Entradas</dt><dd className="cyan">{formatCents(income)}</dd></div>
        <div><dt>Saídas</dt><dd className="yellow">{formatCents(expense)}</dd></div>
        <div><dt>Resultado</dt><dd>{formatCents(balance)}</dd></div>
      </dl>

      <section className="panel ledger" aria-label="Lançamentos">
        <div className="tools">
          <div className="segments" role="group" aria-label="Tipo de lançamento">
            {kinds.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}>
                {label}
              </button>
            ))}
          </div>
          <label className="search">
            <MagnifierBoldDuotoneIcon size={18} aria-hidden="true" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar lançamento" aria-label="Buscar lançamento" />
          </label>
        </div>

        {days.length === 0 ? (
          <div className="empty">
            <BillListBoldDuotoneIcon size={48} aria-hidden="true" />
            <h2>Nenhum lançamento por aqui</h2>
            <p>Suas entradas e saídas vão aparecer organizadas por dia.</p>
          </div>
        ) : (
          days.map(([day, items]) => (
            <div key={day} className="day">
              <h2>{dayName.format(new Date(`${day}T00:00`))}</h2>
              <ul>
                {items.map((t) => (
                  <li key={t.id}>
                    <span>{t.description}</span>
                    <strong className={t.cents > 0 ? 'cyan' : undefined}>{formatCents(t.cents)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </>
  )
}
