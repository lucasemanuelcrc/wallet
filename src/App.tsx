import { AddCircleBoldIcon, UserBoldDuotoneIcon } from '@solar-icons/react'
import type { Session, User } from '@supabase/supabase-js'
import { addTransitionType, startTransition, useEffect, useState, ViewTransition } from 'react'
import { AccountsPage } from './AccountsPage'
import { AuthPage } from './AuthPage'
import { usePhoto } from './avatar'
import { useData, type Data } from './data'
import { Home } from './Home'
import { InvoicePage } from './InvoicePage'
import { NewEntry } from './NewEntry'
import { NewPasswordPage } from './NewPasswordPage'
import { pages } from './pages'
import { PlanningPage } from './PlanningPage'
import { SettingsPage } from './SettingsPage'
import { StatementPage } from './StatementPage'
import { supabase } from './supabase'
import { Logo, Menu, Signature } from './ui'

// what a screen keeps after "?" is its own, and must not remount it
const currentPath = () => window.location.hash.replace(/^#\/?/, '').split('?')[0]

/** The screen in the address. A change is a transition, so it can be animated (an external store never is). */
function usePath() {
  const [path, setPath] = useState(currentPath)
  useEffect(() => {
    let last = currentPath()
    const onChange = () => {
      const next = currentPath()
      if (next === last) return
      // only going into an invoice and back out has a direction; the tabs just fade
      const deeper = Number(next.startsWith('fatura')) - Number(last.startsWith('fatura'))
      last = next
      startTransition(() => {
        if (deeper) addTransitionType(deeper > 0 ? 'nav-forward' : 'nav-back')
        setPath(next)
      })
    }
    window.addEventListener('hashchange', onChange)
    onChange()
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return path
}

const slide = { 'nav-forward': 'nav-forward', 'nav-back': 'nav-back', default: 'fade' }

// read before Supabase consumes the address it arrived with
const arrived = window.location.hash

export default function App() {
  const [session, setSession] = useState<Session | null>()
  const [recovering, setRecovering] = useState(arrived.includes('type=recovery'))

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      setSession(next)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return null
  if (session && recovering) return <NewPasswordPage onDone={() => { setRecovering(false); window.location.hash = '' }} />
  // the key drops every loaded value when the user changes
  return session ? <Wallet key={session.user.id} user={session.user} /> : <AuthPage expired={arrived.includes('error_code=otp_expired')} />
}

function AccountMenu({ photo }: { photo: string }) {
  return (
    <Menu label="Sua conta" className="account" trigger={photo ? <img src={photo} alt="" width="256" height="256" /> : <UserBoldDuotoneIcon size={20} aria-hidden="true" />}>
      <a className="item" href="#/configuracoes" onClick={(e) => e.currentTarget.dispatchEvent(new Event('close'))}>Configurações</a>
      <button type="button" className="item" onClick={() => void supabase.auth.signOut({ scope: 'local' })}>Sair</button>
    </Menu>
  )
}

/** The new entry in the middle of the tab bar on a phone; without an account, the way to add one. */
function QuickEntry({ data, reload }: { data: Data; reload: () => Promise<unknown> }) {
  const plus = <AddCircleBoldIcon size={28} aria-hidden="true" />
  return data.accounts.length ? (
    <NewEntry data={data} reload={reload} className="fab" label="Novo lançamento" trigger={plus} />
  ) : (
    <a className="fab" href="#/contas" aria-label="Adicionar conta">{plus}</a>
  )
}

function Wallet({ user }: { user: User }) {
  const name = String(user.user_metadata.name ?? '')
  const photo = usePhoto(user.id, user.user_metadata.photo)
  const { data, error, reload } = useData()
  const path = usePath()
  const [root, id] = path.split('/')
  const page = pages.find((p) => p.path === (root === 'fatura' ? 'contas' : root)) ?? pages[0]

  const tab = ({ path, label, short, Icon }: (typeof pages)[number]) => (
    <a key={path} href={`#/${path}`} aria-current={page.path === path && root !== 'configuracoes' ? 'page' : undefined}>
      <Icon size={20} aria-hidden="true" />
      <span className="long">{label}</span>
      <span className="short">{short}</span>
    </a>
  )

  return (
    <>
      {/* a button, not a link: the address belongs to the screens */}
      <button type="button" className="skip" onClick={() => document.querySelector('main')?.focus()}>Pular para o conteúdo</button>
      <nav className="nav" aria-label="Principal">
        <a className="brand" href="#/" translate="no">
          <Logo />
        </a>
        {pages.slice(0, 2).map(tab)}
        {data && <QuickEntry data={data} reload={reload} />}
        {pages.slice(2).map(tab)}
        <AccountMenu photo={photo} />
      </nav>

      <main tabIndex={-1}>
        <div className="topbar">
          <a className="brand" href="#/" translate="no">
            <Logo />
          </a>
          <AccountMenu photo={photo} />
        </div>
        {error && (
          <div className="panel notice" role="alert">
            <p>{error}</p>
            <button type="button" className="link" onClick={() => void reload()}>Tentar novamente</button>
          </div>
        )}
        <ViewTransition key={path} enter={slide} exit={slide} default="none">
        <div className="page">
          {!data ? (
            !error && (
              <ViewTransition exit="fade" default="none">
                <div className="loading" role="status">
                  <p>Organizando suas informações…</p>
                  <span className="panel" />
                  <span className="panel" />
                </div>
              </ViewTransition>
            )
          ) : (
          <ViewTransition enter="fade" default="none">
          <div className={root === 'configuracoes' ? 'screen narrow' : 'screen'}>{root === 'fatura' ? (
            <InvoicePage key={id} cardId={id} data={data} reload={reload} />
          ) : root === 'configuracoes' ? (
            <SettingsPage data={data} reload={reload} userId={user.id} name={name} email={user.email ?? ''} photo={photo} />
          ) : page.path === 'extrato' ? (
            <StatementPage data={data} reload={reload} />
          ) : page.path === 'contas' ? (
            <AccountsPage data={data} reload={reload} />
          ) : page.path === 'planejamento' ? (
            <PlanningPage data={data} reload={reload} />
          ) : (
            <Home data={data} reload={reload} name={name} />
          )}</div>
          </ViewTransition>
          )}
        </div>
        </ViewTransition>
        <Signature />
      </main>
    </>
  )
}
