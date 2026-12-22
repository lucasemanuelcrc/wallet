import { UserCircleBoldDuotoneIcon } from '@solar-icons/react'
import type { Session } from '@supabase/supabase-js'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { AccountsPage } from './AccountsPage'
import { AuthPage } from './AuthPage'
import { useData } from './data'
import { Home } from './Home'
import { InvoicePage } from './InvoicePage'
import { pages } from './pages'
import { PlanningPage } from './PlanningPage'
import { StatementPage } from './StatementPage'
import { supabase } from './supabase'
import { Menu } from './ui'

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}
const currentPath = () => window.location.hash.replace(/^#\/?/, '')

export default function App() {
  const [session, setSession] = useState<Session | null>()

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return null
  // the key drops every loaded value when the user changes
  return session ? <Wallet key={session.user.id} /> : <AuthPage />
}

function AccountMenu() {
  return (
    <Menu label="Sua conta" className="account" trigger={<UserCircleBoldDuotoneIcon size={24} aria-hidden="true" />}>
      <button type="button" className="item" onClick={() => void supabase.auth.signOut()}>Sair</button>
    </Menu>
  )
}

function Wallet() {
  const { data, error, reload } = useData()
  const path = useSyncExternalStore(subscribe, currentPath)
  const [root, id] = path.split('/')
  const page = pages.find((p) => p.path === (root === 'fatura' ? 'contas' : root)) ?? pages[0]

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
        <AccountMenu />
      </nav>

      <main>
        <div className="topbar">
          <a className="brand" href="#/">
            <img src="/favicon.svg" width="40" height="40" alt="" />
            Wallet
          </a>
          <AccountMenu />
        </div>
        {error && (
          <div className="panel notice" role="alert">
            <p>{error}</p>
            <button type="button" className="link" onClick={() => void reload()}>Tentar novamente</button>
          </div>
        )}
        <div className="page" key={path}>
          {!data ? (
            !error && (
              <div className="loading" role="status">
                <p>Organizando suas informações…</p>
                <span className="panel" />
                <span className="panel" />
              </div>
            )
          ) : root === 'fatura' ? (
            <InvoicePage key={id} cardId={id} data={data} reload={reload} />
          ) : page.path === 'extrato' ? (
            <StatementPage data={data} reload={reload} />
          ) : page.path === 'contas' ? (
            <AccountsPage data={data} reload={reload} />
          ) : page.path === 'planejamento' ? (
            <PlanningPage data={data} reload={reload} />
          ) : (
            <Home data={data} reload={reload} />
          )}
        </div>
        <footer>
          Ícones <a href="https://creativecommons.org/licenses/by/4.0/">Solar, de 480 Design (CC BY 4.0)</a>
        </footer>
      </main>
    </>
  )
}
