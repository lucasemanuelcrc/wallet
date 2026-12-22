import { AddCircleBoldIcon, ArrowRightUpBoldIcon } from '@solar-icons/react'
import type { Data } from './data'
import { formatDay } from './dates'
import { formatCents } from './money'
import { NewEntry } from './NewEntry'
import { pages } from './pages'
import { greeting } from './voice'

const todayName = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

export function Home({ data, reload }: { data: Data; reload: () => Promise<unknown> }) {
  const total = data.accounts.reduce((sum, a) => sum + a.balance_cents, 0)
  const due = data.invoices.filter((i) => i.status !== 'future' && i.remaining_cents > 0)
  const bills = due.reduce((sum, i) => sum + i.remaining_cents, 0)
  const nextDue = due.map((i) => i.effective_due_on).sort()[0]
  const late = due.some((i) => i.status === 'overdue')
  const empty = data.accounts.length === 0

  return (
    <>
      <header>
        <p className="date">{todayName.format(new Date())}</p>
        <h1>{greeting(new Date().getHours())}</h1>
        <p className="welcome">Aqui está como seu dinheiro está hoje.</p>
      </header>

      <div className="stack">
        <section className="panel hero" aria-labelledby="total-label">
          <h2 id="total-label">Saldo geral</h2>
          <p className="total">{formatCents(total)}</p>
          <p>
            {empty
              ? 'Adicione sua primeira conta para ver o saldo aqui.'
              : bills === 0 ? 'Nenhuma fatura a pagar por agora.'
              : `Faturas a pagar: ${formatCents(bills)} · ${late ? 'há fatura atrasada' : `próximo vencimento em ${formatDay(nextDue)}`}`}
          </p>
          {empty ? (
            <a className="button" href="#/contas">
              <AddCircleBoldIcon size={20} aria-hidden="true" />
              Adicionar conta
            </a>
          ) : (
            <NewEntry
              data={data}
              reload={reload}
              trigger={<><AddCircleBoldIcon size={20} aria-hidden="true" />Novo lançamento</>}
            />
          )}
        </section>
      </div>

      <ul className="shortcuts">
        {pages.slice(1).map(({ path, label, hint, tone, Icon }) => (
          <li key={path}>
            <a className={`panel shortcut ${tone}`} href={`#/${path}`}>
              <Icon size={36} aria-hidden="true" />
              <ArrowRightUpBoldIcon className="go" size={20} aria-hidden="true" />
              <strong>{label}</strong>
              <span>{hint}</span>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}
