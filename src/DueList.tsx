import { CalendarBoldDuotoneIcon } from '@solar-icons/react'
import type { Data } from './data'
import { formatDay } from './dates'
import { formatCents } from './money'

/** The invoices waiting to be paid, the closest due date first. */
/** `marked` adds the icon used beside the titles on Contas e cartões. */
export function DueList({ data, marked }: { data: Data; marked?: boolean }) {
  const due = data.invoices
    .filter((i) => i.status !== 'future' && i.remaining_cents > 0)
    .sort((a, b) => a.effective_due_on.localeCompare(b.effective_due_on))

  return (
    <section className="panel due" aria-labelledby="due-title">
      <h2 id="due-title" className={marked ? 'side-title tone-yellow' : undefined}>
        {marked && <CalendarBoldDuotoneIcon size={20} aria-hidden="true" />}
        Próximos vencimentos
      </h2>
      {due.length === 0 ? (
        <p className="hint">Nenhuma fatura a pagar por agora.</p>
      ) : (
        <ul>
          {due.slice(0, 4).map((i) => (
            <li key={i.id}>
              <a href={`#/fatura/${i.card_id}`}>
                <span>
                  {data.cards.find((c) => c.id === i.card_id)?.name ?? 'Cartão'}
                  <small className={i.status === 'overdue' ? 'over' : undefined}>
                    {i.status === 'overdue' ? 'Atrasada · venceu' : 'Vence'} em {formatDay(i.effective_due_on)}
                  </small>
                </span>
                <strong>{formatCents(i.remaining_cents)}</strong>
              </a>
            </li>
          ))}
        </ul>
      )}
      {due.length > 4 && <p className="hint">E mais {due.length - 4} em Contas e cartões.</p>}
    </section>
  )
}
