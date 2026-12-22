import { AddCircleBoldIcon, ArrowRightUpBoldIcon } from '@solar-icons/react'
import type { Data } from './data'
import { formatCents } from './money'
import { pages } from './pages'

const todayName = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

export function Home({ data }: { data: Data }) {
  const total = data.accounts.reduce((sum, a) => sum + a.balance_cents, 0)
  const bills = data.invoices.filter((i) => i.status !== 'future').reduce((sum, i) => sum + Math.max(i.remaining_cents, 0), 0)
  const empty = data.accounts.length === 0

  return (
    <>
      <header>
        <p className="date">{todayName.format(new Date())}</p>
        <h1>Sua visão geral</h1>
      </header>

      <div className="stack">
        <section className="panel hero" aria-labelledby="total-label">
          <h2 id="total-label">Saldo geral</h2>
          <p className="total">{formatCents(total)}</p>
          <p>
            {empty
              ? 'Cadastre uma conta para acompanhar seu saldo aqui.'
              : bills > 0 ? `Faturas a pagar: ${formatCents(bills)}` : 'Nenhuma fatura a pagar.'}
          </p>
          <a className="button" href={empty ? '#/contas' : '#/extrato'}>
            <AddCircleBoldIcon size={20} aria-hidden="true" />
            {empty ? 'Adicionar conta' : 'Novo lançamento'}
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
