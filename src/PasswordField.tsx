import { useState } from 'react'
import { strength } from './password'

/** A password box that can be read back. `choosing` marks a new password, with its strength. */
export function PasswordField({ label = 'Senha', choosing }: { label?: string; choosing: boolean }) {
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const score = strength(password)

  return (
    <>
      <div className="password">
        <label htmlFor="password">{label}</label>
        <button type="button" className="link" aria-controls="password" aria-pressed={visible} onClick={() => setVisible(!visible)}>
          {visible ? 'Ocultar' : 'Mostrar'}<span className="sr-only"> senha</span>
        </button>
        <input
          id="password" name="password" type={visible ? 'text' : 'password'} required minLength={choosing ? 8 : undefined}
          autoComplete={choosing ? 'new-password' : 'current-password'} autoCapitalize="none" spellCheck={false}
          value={password} onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      {choosing && (
        password ? (
          <p className={`strength level-${score.level}`} role="status">
            <meter min={0} max={3} value={score.level} aria-hidden="true" />
            Senha: {score.label.toLowerCase()}
          </p>
        ) : (
          <p className="hint">A senha precisa ter pelo menos 8 caracteres.</p>
        )
      )}
    </>
  )
}
