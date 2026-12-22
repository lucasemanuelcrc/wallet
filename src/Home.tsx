import { AddCircleBoldIcon } from '@solar-icons/react'
import type { Data } from './data'
import { DueList } from './DueList'
import { formatCents } from './money'
import { MonthBudget } from './MonthBudget'
import { NewEntry } from './NewEntry'
import { greeting } from './voice'

const todayName = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

export function Home({ data, reload }: { data: Data; reload: () => Promise<unknown> }) {
  const total = data.accounts.reduce((sum, a) => sum + a.balance_cents, 0)
  const late = data.invoices.some((i) => i.status === 'overdue')
  const empty = data.accounts.length === 0

  return (
    <>
      <header>
        <p className="date">{todayName.format(new Date())}</p>
        <h1>{greeting(new Date().getHours())}</h1>
        <p className="welcome">Aqui está como seu dinheiro está hoje.</p>
      </header>

      <div className="home">
      <div className="stack">
        <section className="panel hero" aria-labelledby="total-label">
          <h2 id="total-label">Saldo geral</h2>
          <p className="total">{formatCents(total)}</p>
          {empty && <p>Adicione sua primeira conta para ver o saldo aqui.</p>}
          {late && <p className="warning">Há fatura atrasada.</p>}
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

      <div className="below">
        <MonthBudget data={data} reload={reload} title="Seu mês" />
        <DueList data={data} />
      </div>
      </div>
    </>
  )
}
