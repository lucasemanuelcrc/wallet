import { useState, type FormEvent } from 'react'
import { explain } from './data'
import { toast } from './feedback'
import { PasswordField } from './PasswordField'
import { supabase } from './supabase'

const messages: Record<string, string> = {
  same_password: 'Use uma senha diferente da atual.',
  weak_password: 'Escolha uma senha mais forte.',
  reauthentication_needed: 'Esse link ficou antigo. Toque em Cancelar e peça um novo em “Esqueci minha senha”.',
}

/** Shown when the person arrives through the recovery link sent by e-mail. */
export function NewPasswordPage({ onDone }: { onDone: () => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const password = String(new FormData(event.currentTarget).get('password'))
    setBusy(true)
    setError('')
    const { error: failure } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (failure) return setError(messages[failure.code ?? ''] ?? explain(failure))
    onDone()
    toast('Senha alterada.')
  }

  return (
    <main className="auth single">
      <p className="brand">
        <img src="/favicon.svg" width="40" height="40" alt="" />
        Wallet
      </p>
      <form className="panel" onSubmit={submit}>
        <h1>Nova senha</h1>
        <p className="welcome">Escolha a senha que você vai usar a partir de agora.</p>
        <PasswordField label="Nova senha" choosing />
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="button" disabled={busy}>{busy ? 'Salvando…' : 'Salvar senha'}</button>
        <button type="button" className="link" onClick={() => { onDone(); void supabase.auth.signOut() }}>Cancelar</button>
      </form>
    </main>
  )
}
