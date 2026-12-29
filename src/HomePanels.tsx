import { BellBoldDuotoneIcon, BillListBoldDuotoneIcon, TargetBoldDuotoneIcon } from '@solar-icons/react'
import { dueDate, upcoming } from './budget'
import { CardHead } from './CardHead'
import { categoryIcon } from './categoryIcons'
import type { Data } from './data'
import { dayLabel, formatDay, today } from './dates'
import { lines } from './lines'
import { formatCents, signed } from './money'
import { Confirm, monthState } from './Recurring'
import { goalPhrase } from './voice'

/** What waits for a tap, then what comes next: invoices and charges close by. */
export function Attention({ data, reload }: { data: Data; reload: () => Promise<unknown> }) {
  const now = today()
  const waiting = data.recurring.filter((r) => monthState(data, r) === 'due')
  const later = [
    ...data.invoices
      .filter((i) => i.status !== 'future' && i.remaining_cents > 0)
      .map((i) => ({
        key: i.id, on: i.effective_due_on, href: `#/fatura/${i.card_id}`, late: i.status === 'overdue', cents: i.remaining_cents,
        title: `Fatura · ${data.cards.find((c) => c.id === i.card_id)?.name ?? 'Cartão'}`,
        when: `${i.status === 'overdue' ? 'Atrasada · venceu' : 'Vence'} em ${formatDay(i.effective_due_on)}`,
      })),
    ...upcoming(data, now).map(({ item, on, inDays }) => ({
      key: `${item.id}-${on}`, on, href: '#/planejamento', late: false, cents: item.cents,
      title: item.name, when: `${inDays === 1 ? 'Amanhã' : `Em ${inDays} dias`} · ${formatDay(on)}`,
    })),
  ].sort((a, b) => a.on.localeCompare(b.on))
  const shown = waiting.slice(0, 2)
  const next = later.slice(0, 4 - shown.length)

  return (
    <section className="panel" aria-label="Precisa de você">
      <CardHead
        Icon={BellBoldDuotoneIcon} tone="amber" title="Precisa de você"
        subtitle={waiting.length ? `${waiting.length === 1 ? '1 conta esperando' : `${waiting.length} contas esperando`} confirmação` : next.length ? 'O que vem por aí' : 'Nada esperando por você'}
      >
        {(waiting.length > shown.length || later.length > next.length) && <a className="link" href="#/planejamento">Ver tudo ›</a>}
      </CardHead>
      {shown.length > 0 && (
        <ul className="rows">
          {shown.map((r, i) => {
            const due = dueDate(r.day, now)
            return (
              <li key={r.id} className="row">
                <span className="t">
                  {r.name}
                  <small><span className="warn">{due === now ? 'vence hoje' : `venceu dia ${Number(due.slice(8))}`}</span> · {formatCents(r.cents)}</small>
                </span>
                <Confirm item={r} data={data} reload={reload} className={i ? 'button small secondary' : 'button small'} />
              </li>
            )
          })}
        </ul>
      )}
      {next.length > 0 && (
        <>
          {shown.length > 0 && <p className="later"><small>Depois</small></p>}
          <ul className="rows">
            {next.map((n) => (
              <li key={n.key}>
                <a className="row" href={n.href}>
                  <span className="t">{n.title}<small className={n.late ? 'over' : undefined}>{n.when}</small></span>
                  <span className="v">{formatCents(n.cents)}</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      {shown.length + next.length === 0 && <p className="hint">Quando algo for vencer, aparece aqui.</p>}
    </section>
  )
}

/** The last four things that happened; transfers and invoice payments only move money, so they stay out. */
export function Recent({ data }: { data: Data }) {
  const now = today()
  const recent = lines(data)
    .filter((t) => !t.neutral && t.date <= now)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 4)

  return (
    <section className="panel" aria-label="Últimos lançamentos">
      <CardHead Icon={BillListBoldDuotoneIcon} tone="blue" title="Últimos lançamentos">
        <a className="link" href="#/extrato">Ver extrato ›</a>
      </CardHead>
      {recent.length === 0 ? (
        <p className="hint">O que entrar ou sair aparece aqui.</p>
      ) : (
        <ul className="rows">
          {recent.map((t) => {
            const Icon = categoryIcon(t.category ?? 'Outros')
            return (
              <li key={t.id} className="row">
                <span className={t.cents > 0 ? 'ic round' : 'ic round gray'}><Icon size={18} aria-hidden="true" /></span>
                <span className="t">
                  {t.description}
                  <small>{t.date.slice(0, 7) === now.slice(0, 7) ? dayLabel(t.date, now).toLowerCase() : formatDay(t.date)}</small>
                </span>
                <span className={t.cents > 0 ? 'v in' : 'v'}>{signed(t.cents)}</span>
              </li>
            )
          })}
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
  const saved = data.goals.reduce((sum, g) => sum + g.saved_cents, 0)

  return (
    <section className="panel" aria-label="Metas">
      <CardHead Icon={TargetBoldDuotoneIcon} title="Metas" subtitle={goals.length ? `${formatCents(saved)} guardados` : undefined}>
        <a className="link" href="#/planejamento">{goals.length ? 'Ver todas ›' : 'Criar meta ›'}</a>
      </CardHead>
      {goals.length === 0 ? (
        <p className="hint">Guarde para algo que importa e acompanhe por aqui.</p>
      ) : (
        <ul className="goal-list">
          {goals.map((g) => (
            <li key={g.id}>
              <div><strong>{g.name}</strong><span className="weak">{Math.floor(done(g) * 100)}%</span></div>
              <progress max={g.target_cents} value={g.saved_cents} aria-label={`Progresso de ${g.name}`} />
              <small>
                {formatCents(g.saved_cents)} de {formatCents(g.target_cents)} · {goalPhrase(g.saved_cents, g.target_cents)}
              </small>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
