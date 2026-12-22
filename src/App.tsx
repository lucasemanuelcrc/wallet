import { useState, useSyncExternalStore } from 'react'
import type { Holdings } from './accounts'
import { AccountsPage } from './AccountsPage'
import { Home } from './Home'
import { pages } from './pages'
import type { Plan } from './plan'
import { PlanningPage } from './PlanningPage'
import { Statement } from './StatementPage'

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}
const currentPath = () => window.location.hash.replace(/^#\/?/, '')

export default function App() {
  // shortcut: lives in memory and is lost on reload; persist when the back-end exists.
  const [holdings, setHoldings] = useState<Holdings>({ accounts: [], cards: [] })
  const [plan, setPlan] = useState<Plan>({ goals: [], limits: [] })
  const path = useSyncExternalStore(subscribe, currentPath)
  const page = pages.find((p) => p.path === path) ?? pages[0]

  return (
    <>
      <nav className={`nav ${page.tone}`} aria-label="Principal">
        <a className="brand" href="#/">
          <img src="/favicon.svg" width="40" height="40" alt="" />
          Wallet
        </a>
        {pages.map(({ path, label, Icon }) => (
          <a key={path} href={`#/${path}`} aria-current={page.path === path ? 'page' : undefined}>
            <Icon size={24} aria-hidden="true" />
            <span>{label}</span>
          </a>
        ))}
      </nav>

      <main>
        <a className="brand mobile" href="#/">
          <img src="/favicon.svg" width="40" height="40" alt="" />
          Wallet
        </a>
        {page.path === '' ? (
          <Home />
        ) : page.path === 'extrato' ? (
          <Statement />
        ) : page.path === 'contas' ? (
          <AccountsPage holdings={holdings} onChange={setHoldings} />
        ) : (
          <PlanningPage plan={plan} onChange={setPlan} />
        )}
        <footer>
          Ícones <a href="https://creativecommons.org/licenses/by/4.0/">Solar, de 480 Design (CC BY 4.0)</a>
        </footer>
      </main>
    </>
  )
}
