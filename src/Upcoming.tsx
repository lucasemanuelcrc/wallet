import { upcoming } from './budget'
import type { Data } from './data'
import { formatDay, today } from './dates'
import { formatCents } from './money'

/** The reminder before a charge: only on screen while one is close. */
export function Upcoming({ data }: { data: Data }) {
  const close = upcoming(data, today())
  if (close.length === 0) return null
  return (
    <section className="panel due" aria-labelledby="upcoming-title">
      <h2 id="upcoming-title">Cobranças chegando</h2>
      <p className="hint">Se não usa mais, dá tempo de cancelar.</p>
      <ul>
        {close.slice(0, 2).map(({ item, on, inDays }) => (
          <li key={item.id}>
            <a href="#/planejamento">
              <span>
                {item.name}
                <small>{inDays === 1 ? 'Amanhã' : `Em ${inDays} dias`} · {formatDay(on)}</small>
              </span>
              <strong>{formatCents(item.cents)}</strong>
            </a>
          </li>
        ))}
      </ul>
      {close.length > 2 && <a className="link" href="#/planejamento">Ver todas ({close.length})</a>}
    </section>
  )
}
