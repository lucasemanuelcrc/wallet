import { AddCircleBoldIcon, WalletBoldDuotoneIcon } from '@solar-icons/react'
import type { Data } from './data'
import { formatMonth, today } from './dates'
import { Attention, Goals, Recent } from './HomePanels'
import { lines } from './lines'
import { formatCents } from './money'
import { MonthBudget } from './MonthBudget'
import { NewEntry } from './NewEntry'
import { cardTotals } from './SidePanels'
import { statement } from './statement'
import { Empty } from './ui'
import { greeting } from './voice'

const todayName = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

const steps = [
  ['Adicione uma conta', 'É dela que saem os gastos e onde entram os recebimentos.'],
  ['Cadastre o que se repete', 'Aluguel e assinaturas entram uma vez, o Wallet avisa todo mês.'],
  ['Informe quanto recebe', 'Assim o Wallet mostra quanto ainda está livre no mês.'],
]

export function Home({ data, reload, name }: { data: Data; reload: () => Promise<unknown>; name: string }) {
  const hello = `${greeting(new Date().getHours())}${name && `, ${name}`}`

  if (data.accounts.length === 0) {
    return (
      <>
        <header className="page-head">
          <div>
            <h1>{hello}</h1>
            <p>Vamos organizar o seu dinheiro em três passos.</p>
          </div>
        </header>
        <div className="stack">
          <section className="panel">
            <Empty Icon={WalletBoldDuotoneIcon} title="Comece por onde o seu dinheiro está" text="Adicione um banco ou a sua carteira. O saldo pode ficar para depois.">
              <a className="button" href="#/contas"><AddCircleBoldIcon size={18} aria-hidden="true" />Adicionar primeira conta</a>
            </Empty>
          </section>
        </div>
        <ol className="steps">
          {steps.map(([title, text], i) => (
            <li key={title} className={i ? 'panel' : 'panel current'} aria-current={i ? undefined : 'step'}>
              <span aria-hidden="true">{i + 1}</span>
              <h2>{title}</h2>
              <p>{text}</p>
              {!i && <p className="link">Você está aqui</p>}
            </li>
          ))}
        </ol>
      </>
    )
  }

  const total = data.accounts.reduce((sum, a) => sum + a.balance_cents, 0)
  const { income, expense } = statement(lines(data), today().slice(0, 7), 'all', '')
  const month = formatMonth(today()).split(' ')[0]

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{hello}</h1>
          <p>{todayName.format(new Date())}</p>
        </div>
        <div className="right wide-only">
          <NewEntry data={data} reload={reload} trigger={<><AddCircleBoldIcon size={18} aria-hidden="true" />Novo lançamento</>} />
        </div>
      </header>

      <div className="home-top">
        <div className="stack">
          <section className="panel hero" aria-labelledby="total-label">
            <h2 id="total-label">Saldo nas contas</h2>
            <p className="big total">{formatCents(total)}</p>
            <dl>
              <div><dt>Entrou em {month}</dt><dd className="big in">{formatCents(income)}</dd></div>
              <div><dt>Saiu em {month}</dt><dd className="big">{formatCents(expense)}</dd></div>
              <div><dt>Faturas a pagar</dt><dd className="big">{formatCents(cardTotals(data).toPay)}</dd></div>
            </dl>
          </section>
        </div>
        <MonthBudget data={data} reload={reload} />
      </div>

      <div className="home-cards">
        <Attention data={data} reload={reload} />
        <Recent data={data} />
        <Goals data={data} />
      </div>
    </>
  )
}
