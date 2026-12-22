import { useState, type FormEvent } from 'react'
import { supabase } from './supabase'

const messages: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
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
    if (failure) setError(messages[failure.code ?? ''] ?? failure.message)
    else if (signingUp && !data.session) setNotice('Enviamos um link de confirmação para o seu e-mail.')
  }

  return (
    <main className="auth">
      <p className="brand">
        <img src="/favicon.svg" width="40" height="40" alt="" />
        Wallet
      </p>
      <form className="panel" onSubmit={submit}>
        <h1>{signingUp ? 'Criar conta' : 'Entrar'}</h1>
        <label>
          E-mail
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Senha
          <input name="password" type="password" required minLength={signingUp ? 8 : undefined} autoComplete={signingUp ? 'new-password' : 'current-password'} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <button type="submit" className="button" disabled={busy}>{signingUp ? 'Criar conta' : 'Entrar'}</button>
        <button type="button" className="link" onClick={() => { setSigningUp(!signingUp); setError(''); setNotice('') }}>
          {signingUp ? 'Já tenho conta' : 'Criar uma conta'}
        </button>
      </form>
    </main>
  )
}
