import { AddCircleBoldIcon, ArrowRightUpBoldIcon } from '@solar-icons/react'
import { formatCents } from './money'
import { pages } from './pages'

const today = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

export function Home() {
  // shortcut: there are no accounts yet, so the total is zero; sum their balances once "Contas e cartões" exists.
  const total = 0

  return (
    <>
      <header>
        <p className="date">{today.format(new Date())}</p>
        <h1>Sua visão geral</h1>
      </header>

      <div className="stack">
        <section className="panel hero" aria-labelledby="total-label">
          <h2 id="total-label">Saldo geral</h2>
          <p className="total">{formatCents(total)}</p>
          <p>Cadastre uma conta para acompanhar seu saldo aqui.</p>
          <a className="button" href="#/contas">
            <AddCircleBoldIcon size={20} aria-hidden="true" />
            Adicionar conta
          </a>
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
