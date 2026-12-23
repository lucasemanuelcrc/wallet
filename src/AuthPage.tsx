import { useState, type FormEvent } from 'react'
import { CardArt } from './CardArt'
import { explain } from './data'
import { strength } from './password'
import { supabase } from './supabase'

const messages: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha não conferem. Dê uma olhada e tente de novo.',
  email_not_confirmed: 'Confirme seu e-mail pelo link que enviamos antes de entrar.',
  user_already_exists: 'Já existe uma conta com esse e-mail.',
  weak_password: 'Escolha uma senha mais forte.',
  over_email_send_rate_limit: 'Muitos e-mails enviados. Tente novamente mais tarde.',
}

export function AuthPage() {
  const [signingUp, setSigningUp] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const score = strength(password)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const credentials = { email: String(form.get('email')), password: String(form.get('password')) }
    setBusy(true)
    setError('')
    setNotice('')
    const { data, error: failure } = signingUp
      ? await supabase.auth.signUp({ ...credentials, options: { emailRedirectTo: window.location.origin } })
      : await supabase.auth.signInWithPassword(credentials)
    setBusy(false)
    if (failure) setError(messages[failure.code ?? ''] ?? explain(failure))
    else if (signingUp && !data.session) setNotice('Quase lá: enviamos um link de confirmação para o seu e-mail.')
  }

  return (
    <main className="auth">
      <p className="brand">
        <img src="/favicon.svg" width="40" height="40" alt="" />
        Wallet
      </p>
      <form className="panel" onSubmit={submit}>
        <h1>{signingUp ? 'Vamos começar' : 'Que bom te ver'}</h1>
        <p className="welcome">
          {signingUp ? 'Crie sua conta para reunir contas, cartões e metas num só lugar.' : 'Entre para ver como está o seu dinheiro.'}
        </p>
        <label>
          E-mail
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <div className="password">
          <label htmlFor="password">Senha</label>
          <button type="button" className="link" aria-controls="password" aria-pressed={visible} onClick={() => setVisible(!visible)}>
            {visible ? 'Ocultar' : 'Mostrar'}<span className="sr-only"> senha</span>
          </button>
          <input
            id="password" name="password" type={visible ? 'text' : 'password'} required minLength={signingUp ? 8 : undefined}
            autoComplete={signingUp ? 'new-password' : 'current-password'} autoCapitalize="none" spellCheck={false}
            value={password} onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {signingUp && (
          password ? (
            <p className={`strength level-${score.level}`} role="status">
              <meter min={0} max={3} value={score.level} aria-hidden="true" />
              Senha: {score.label.toLowerCase()}
            </p>
          ) : (
            <p className="hint">A senha precisa ter pelo menos 8 caracteres.</p>
          )
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <button type="submit" className="button" disabled={busy}>
          {busy ? (signingUp ? 'Criando conta…' : 'Entrando…') : signingUp ? 'Criar conta' : 'Entrar'}
        </button>
        <button type="button" className="link" onClick={() => { setSigningUp(!signingUp); setError(''); setNotice('') }}>
          {signingUp ? 'Já tenho conta' : 'Criar uma conta'}
        </button>
      </form>
      <div className="pitch">
        <h2>Seu dinheiro, claro como deve ser.</h2>
        <p>Contas, cartões e metas num só lugar.</p>
        {/* drawn with made-up figures, to show what the person finds inside */}
        <div className="previews" aria-hidden="true">
          <div className="plastic credit">
            <div className="plastic-row"><strong>Wallet</strong><span>crédito</span></div>
            <CardArt />
            <div><span>Fatura aberta</span><b>R$ 600,00</b></div>
          </div>
          <div className="panel preview-month">
            <span>Seu mês</span>
            <strong>Restam R$ 750,00</strong>
            <progress max={1600} value={850} aria-hidden="true" />
          </div>
          <div className="panel preview-line">
            <span>Salário</span>
            <strong className="cyan">R$ 1.600,00</strong>
          </div>
        </div>
      </div>
    </main>
  )
}
