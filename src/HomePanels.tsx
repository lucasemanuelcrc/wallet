import type { Data } from './data'
import { formatDay, today } from './dates'
import { lines } from './lines'
import { formatCents } from './money'
import { statement } from './statement'

/** What came in and went out this month, the same figures as the statement. */
export function MonthFlow({ data }: { data: Data }) {
  const { income, expense } = statement(lines(data), today().slice(0, 7), 'all', '')
  return (
    <dl className="flow">
      <div><dt>Entradas do mês</dt><dd className="cyan">{formatCents(income)}</dd></div>
      <div><dt>Saídas do mês</dt><dd className="yellow">{formatCents(expense)}</dd></div>
    </dl>
  )
}

/** The last five things that happened; transfers and invoice payments only move money, so they stay out. */
export function Recent({ data }: { data: Data }) {
  const recent = lines(data)
    .filter((t) => !t.neutral && t.date <= today())
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5)

  return (
    <section className="panel summary" aria-labelledby="recent-title">
      <div className="summary-head">
        <h2 id="recent-title">Últimos lançamentos</h2>
        <a className="link" href="#/extrato">Ver extrato</a>
      </div>
      {recent.length === 0 ? (
        <p className="hint">O que entrar ou sair aparece aqui.</p>
      ) : (
        <ul>
          {recent.map((t) => (
            <li key={t.id}>
              <span>
                {t.description}
                <small>{formatDay(t.date)} · {t.source}</small>
              </span>
              <strong className={t.cents > 0 ? 'cyan' : undefined}>{formatCents(t.cents)}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** The two unfinished goals closest to being reached. */
export function Goals({ data }: { data: Data }) {
  const done = (g: Data['goals'][number]) => g.saved_cents / g.target_cents
  const goals = [...data.goals]
    .sort((a, b) => Number(done(a) >= 1) - Number(done(b) >= 1) || done(b) - done(a))
    .slice(0, 2)

  return (
    <section className="panel summary" aria-labelledby="goals-title">
      <div className="summary-head">
        <h2 id="goals-title">Metas</h2>
        <a className="link" href="#/planejamento">{goals.length ? 'Ver todas' : 'Criar meta'}</a>
      </div>
      {goals.length === 0 ? (
        <p className="hint">Guarde para algo que importa e acompanhe por aqui.</p>
      ) : (
        <ul>
          {goals.map((g) => (
            <li key={g.id}>
              <span>{g.name}</span>
              <strong>{formatCents(g.saved_cents)}</strong>
              <progress className={done(g) >= 1 ? 'done' : undefined} max={g.target_cents} value={g.saved_cents} aria-label={`Progresso de ${g.name}`} />
              <small>de {formatCents(g.target_cents)}</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
