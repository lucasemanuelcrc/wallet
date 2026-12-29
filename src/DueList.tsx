import { CalendarBoldDuotoneIcon } from '@solar-icons/react'
import { CardHead } from './CardHead'
import type { Data } from './data'
import { formatDay } from './dates'
import { formatCents } from './money'

const situation = { future: 'parcelas', open: 'fatura aberta', closed: 'fatura fechada', partial: 'paga em parte', paid: 'paga', overdue: 'atrasada' }

/** Every invoice still to be paid, the closest due date first, the later parcels included. */
export function DueList({ data }: { data: Data }) {
  const due = data.invoices
    .filter((i) => i.remaining_cents > 0)
    .sort((a, b) => a.effective_due_on.localeCompare(b.effective_due_on))

  return (
    <section className="panel" aria-label="Próximos vencimentos">
      <CardHead Icon={CalendarBoldDuotoneIcon} tone="amber" title="Próximos vencimentos" subtitle="A data mais perto primeiro" />
      {due.length === 0 ? (
        <p className="hint">Nenhuma fatura a pagar por agora.</p>
      ) : (
        <ul className="dues">
          {due.slice(0, 4).map((i) => (
            <li key={i.id} className="row">
              <span className="t">
                {data.cards.find((c) => c.id === i.card_id)?.name ?? 'Cartão'}
                <small className={i.status === 'overdue' ? 'over' : undefined}>
                  {i.status === 'overdue' ? 'venceu' : 'vence'} em {formatDay(i.effective_due_on)} · {situation[i.status]}
                </small>
              </span>
              <span className="v">{formatCents(i.remaining_cents)}</span>
              <a className="button small secondary" href={`#/fatura/${i.card_id}?fatura=${i.id}`}>Ver fatura</a>
            </li>
          ))}
        </ul>
      )}
      {due.length > 4 && <p className="hint">E mais {due.length - 4} depois dessas.</p>}
    </section>
  )
}
