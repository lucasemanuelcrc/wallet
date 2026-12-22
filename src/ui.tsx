import { type CardBoldDuotoneIcon } from '@solar-icons/react'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { explain } from './data'
import { today } from './dates'
import { maskMoney, parseCents } from './money'

type ModalProps = {
  title: string
  trigger?: ReactNode
  className?: string
  disabled?: boolean
  /** `id` stays the same while retrying, so the database records the request only once. */
  onSave: (data: FormData, id: string) => Promise<unknown>
  children: ReactNode
}

export function Modal({ title, trigger = title, className = 'button', disabled, onSave, children }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useRef('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [round, setRound] = useState(0) // remounts the fields on each opening

  const open = () => {
    id.current = crypto.randomUUID()
    setError('')
    setRound((n) => n + 1)
    dialog.current?.showModal()
  }
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSave(new FormData(event.currentTarget), id.current)
      dialog.current?.close()
    } catch (e) {
      setError(explain(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={open}>{trigger}</button>
      <dialog ref={dialog} className="panel" aria-label={title}>
        <form onSubmit={submit} key={round}>
          <h2>{title}</h2>
          {children}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="form-actions">
            <button type="button" onClick={() => dialog.current?.close()}>Cancelar</button>
            <button type="submit" className="button" disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</button>
          </div>
        </form>
      </dialog>
    </>
  )
}

export const text = (data: FormData, name: string) => String(data.get(name) ?? '').trim()
/** Only for MoneyField values, which the form already validated; an empty optional field is zero. */
export const cents = (data: FormData, name: string) => parseCents(text(data, name)) ?? 0

export function NameField({ label = 'Nome', placeholder, value }: { label?: string; placeholder?: string; value?: string }) {
  return (
    <label>
      {label}
      <input name="name" required maxLength={40} pattern=".*\S.*" autoComplete="off" placeholder={placeholder} defaultValue={value} />
    </label>
  )
}

export function MoneyField({ name, label, min, value, optional }: { name: string; label: string; min?: number; value?: number; optional?: boolean }) {
  return (
    <label>
      {label}
      <input
        name={name}
        required={!optional}
        inputMode={min === undefined ? 'text' : 'decimal'}
        autoComplete="off"
        placeholder="0,00"
        defaultValue={value === undefined ? undefined : maskMoney(`${value < 0 ? '-' : ''}${Math.abs(value)}`)}
        onInput={(event) => {
          const input = event.currentTarget
          input.value = maskMoney(input.value, (event.nativeEvent as InputEvent).inputType?.startsWith('delete'))
          const parsed = parseCents(input.value)
          const valid = (optional && !input.value.trim()) || (parsed !== null && (min === undefined || parsed >= min))
          const rule = min === undefined ? '' : min > 0 ? ', maior que zero' : ', sem sinal de menos'
          input.setCustomValidity(valid ? '' : `Digite um valor${rule}.`)
        }}
      />
    </label>
  )
}

export function DayField({ name, label, value }: { name: string; label: string; value?: number }) {
  return (
    <label>
      {label}
      <input name={name} type="number" required min={1} max={31} defaultValue={value} />
    </label>
  )
}

export function DateField({ label = 'Data', max }: { label?: string; max?: string }) {
  return (
    <label>
      {label}
      <input name="date" type="date" required min="2000-01-01" max={max} defaultValue={today()} />
    </label>
  )
}

export function Select({ name, label, options, value, onChange }: {
  name: string; label: string; options: [string, string][]; value?: string; onChange?: (value: string) => void
}) {
  return (
    <label>
      {label}
      <select name={name} required defaultValue={value} onChange={(e) => onChange?.(e.target.value)}>
        {options.map(([option, shown]) => <option key={option} value={option}>{shown}</option>)}
      </select>
    </label>
  )
}

export function Empty({ Icon, title, text, children }: { Icon: typeof CardBoldDuotoneIcon; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <span className="halo"><Icon size={40} aria-hidden="true" /></span>
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  )
}
