import { AddCircleBoldIcon, type CardBoldDuotoneIcon } from '@solar-icons/react'
import { useRef, type FormEvent, type ReactNode } from 'react'
import { parseCents } from './money'

type SectionProps = { title: string; summary?: string; action: string; fields: ReactNode; onSave: (data: FormData) => void; children: ReactNode }

export function Section({ title, summary, action, fields, onSave, children }: SectionProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSave(new FormData(event.currentTarget))
    event.currentTarget.reset()
    dialog.current?.close()
  }

  return (
    <section className="panel holdings">
      <div className="holdings-head">
        <div>
          <h2>{title}</h2>
          {summary && <p>{summary}</p>}
        </div>
        <button type="button" className="button" onClick={() => dialog.current?.showModal()}>
          <AddCircleBoldIcon size={20} aria-hidden="true" />
          {action}
        </button>
      </div>
      {children}
      <dialog ref={dialog} className="panel" aria-label={action}>
        <form onSubmit={submit}>
          <h2>{action}</h2>
          {fields}
          <div className="form-actions">
            <button type="button" onClick={() => dialog.current?.close()}>Cancelar</button>
            <button type="submit" className="button">Salvar</button>
          </div>
        </form>
      </dialog>
    </section>
  )
}

export function NameField({ placeholder }: { placeholder: string }) {
  return (
    <label>
      Nome
      <input name="name" required maxLength={40} pattern=".*\S.*" autoComplete="off" placeholder={placeholder} />
    </label>
  )
}

export function MoneyField({ name, label, min }: { name: string; label: string; min?: number }) {
  return (
    <label>
      {label}
      <input
        name={name}
        required
        inputMode={min === undefined ? 'text' : 'decimal'}
        autoComplete="off"
        placeholder="0,00"
        onChange={(event) => {
          const cents = parseCents(event.target.value)
          const valid = cents !== null && (min === undefined || cents >= min)
          const rule = min === undefined ? '' : min > 0 ? ', maior que zero' : ', sem sinal de menos'
          event.target.setCustomValidity(valid ? '' : `Use o formato 1.234,56${rule}.`)
        }}
      />
    </label>
  )
}

export function DayField({ name, label }: { name: string; label: string }) {
  return (
    <label>
      {label}
      <input name={name} type="number" required min={1} max={31} />
    </label>
  )
}

export function Empty({ Icon, text }: { Icon: typeof CardBoldDuotoneIcon; text: string }) {
  return (
    <div className="empty">
      <Icon size={44} aria-hidden="true" />
      <p>{text}</p>
    </div>
  )
}
