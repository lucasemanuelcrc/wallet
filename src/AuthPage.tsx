import { useState, type FormEvent } from 'react'
import { Captcha } from './Captcha'
import { CardArt } from './CardArt'
import { explain } from './data'
import { PasswordField } from './PasswordField'
import { captchaToken, supabase } from './supabase'
import { Logo, Signature } from './ui'

const messages: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha não conferem. Dê uma olhada e tente de novo.',
  email_not_confirmed: 'Confirme seu e-mail pelo link que enviamos antes de entrar.',
  user_already_exists: 'Já existe uma conta com esse e-mail.',
  weak_password: 'Escolha uma senha mais forte.',
  captcha_failed: 'A verificação de segurança não passou. Espere ela terminar e tente de novo.',
  over_email_send_rate_limit: 'Muitos e-mails enviados. Tente novamente mais tarde.',
}

const titles = {
  in: ['Que bom te ver', 'Entre para ver como está o seu dinheiro.', 'Entrar', 'Entrando…'],
  up: ['Vamos começar', 'Crie sua conta para reunir contas, cartões e metas num só lugar.', 'Criar conta', 'Criando conta…'],
  forgot: ['Recuperar acesso', 'Informe seu e-mail e enviamos um link para criar outra senha.', 'Enviar link', 'Enviando…'],
}

export function AuthPage({ expired }: { expired?: boolean }) {
  const [mode, setMode] = useState<keyof typeof titles>(expired ? 'forgot' : 'in')
  const signingUp = mode === 'up'
  const forgot = mode === 'forgot'
  const [title, subtitle, action, working] = titles[mode]
  const [notice, setNotice] = useState('')
  const [error, setError] = useState(expired ? 'Esse link já não vale mais. Peça um novo.' : '')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0) // a captcha answer is good for one request
  const change = (next: keyof typeof titles) => {
    setMode(next)
    setError('')
    setNotice('')
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const credentials = { email: String(form.get('email')), password: String(form.get('password')) }
    const token = captchaToken(form)
    setBusy(true)
    setError('')
    setNotice('')
    if (forgot) {
      const { error: failure } = await supabase.auth.resetPasswordForEmail(credentials.email, { redirectTo: window.location.origin, captchaToken: token })
      setBusy(false)
      setAttempt((n) => n + 1)
      // the same answer whether or not the address has an account
      if (failure) setError(messages[failure.code ?? ''] ?? explain(failure))
      else setNotice('Se houver uma conta com esse e-mail, o link chega em instantes. Olhe também o spam.')
      return
    }
    const { data, error: failure } = signingUp
      ? await supabase.auth.signUp({ ...credentials, options: { emailRedirectTo: window.location.origin, captchaToken: token } })
      : await supabase.auth.signInWithPassword({ ...credentials, options: { captchaToken: token } })
    setBusy(false)
    setAttempt((n) => n + 1)
    if (failure) setError(messages[failure.code ?? ''] ?? explain(failure))
    else if (signingUp && !data.session) setNotice('Quase lá: enviamos um link de confirmação para o seu e-mail.')
  }

  return (
    <main className="auth">
      <p className="brand" translate="no">
        <Logo />
      </p>
      <div className="auth-form">
      <form className="panel" onSubmit={submit}>
        <h1>{title}</h1>
        <p className="welcome">{subtitle}</p>
        <label>
          E-mail
          <input name="email" type="email" required autoComplete="email" spellCheck={false} />
        </label>
        {!forgot && <PasswordField key={mode} choosing={signingUp} />}
        <Captcha key={attempt} />
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <button type="submit" className="button" disabled={busy}>
          {busy ? working : action}
        </button>
        {!forgot && <p className="hint shared">{signingUp ? 'Uma conta só, para o Wallet e o Stash.' : 'A mesma conta vale no Stash.'}</p>}
        {mode === 'in' && <button type="button" className="link" onClick={() => change('forgot')}>Esqueci minha senha</button>}
        <button type="button" className="link" onClick={() => change(mode === 'in' ? 'up' : 'in')}>
          {mode === 'in' ? 'Criar uma conta' : signingUp ? 'Já tenho conta' : 'Voltar para entrar'}
        </button>
      </form>
      <Signature />
      </div>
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
