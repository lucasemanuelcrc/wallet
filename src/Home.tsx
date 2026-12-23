import { AddCircleBoldIcon } from '@solar-icons/react'
import type { Data } from './data'
import { DueList } from './DueList'
import { Goals, MonthFlow, Recent } from './HomePanels'
import { formatCents } from './money'
import { MonthBudget } from './MonthBudget'
import { NewEntry } from './NewEntry'
import { ToConfirm } from './Recurring'
import { Upcoming } from './Upcoming'
import { greeting } from './voice'

const todayName = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

export function Home({ data, reload, name }: { data: Data; reload: () => Promise<unknown>; name: string }) {
  const total = data.accounts.reduce((sum, a) => sum + a.balance_cents, 0)
  const late = data.invoices.some((i) => i.status === 'overdue')
  const empty = data.accounts.length === 0

  return (
    <>
      <header>
        <p className="date">{todayName.format(new Date())}</p>
        <h1>{greeting(new Date().getHours())}{name && `, ${name}`}</h1>
        <p className="welcome">Aqui está como seu dinheiro está hoje.</p>
      </header>

      <div className="home">
      <div className="stack">
        <section className="panel hero" aria-labelledby="total-label">
          <div className="hero-top">
            <div>
              <h2 id="total-label">Saldo geral</h2>
              <p className="total">{formatCents(total)}</p>
            </div>
            {!empty && <MonthFlow data={data} />}
          </div>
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
        <ToConfirm data={data} reload={reload} />
        <Upcoming data={data} />
        <MonthBudget data={data} reload={reload} title="Seu mês" />
        <DueList data={data} />
      </div>
      <div className="extra">
        <Recent data={data} />
        <Goals data={data} />
      </div>
      </div>
    </>
  )
}
