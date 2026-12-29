import { MenuDotsBoldIcon, type CardBoldDuotoneIcon } from '@solar-icons/react'
import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { categoryIcon } from './categoryIcons'
import { explain } from './data'
import { today } from './dates'
import { toast } from './feedback'
import { formatCents, maskMoney, parseCents } from './money'

type ModalProps = {
  title: string
  trigger?: ReactNode
  className?: string
  /** For a trigger that is only an icon. */
  label?: string
  disabled?: boolean
  /** What the action button says. */
  submit?: string
  /** Takes the place of "Cancelar". */
  secondary?: (close: () => void) => ReactNode
  /** `id` stays the same while retrying, so the database records the request only once. */
  onSave: (data: FormData, id: string) => Promise<unknown>
  /** Said after a successful save. */
  done: string | ((data: FormData) => string)
  children: ReactNode
}

export function Modal({ title, trigger = title, className = 'button', label, disabled, submit: action = 'Salvar', secondary, onSave, done, children }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useRef('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [round, setRound] = useState(0) // remounts the fields on each opening

  const open = () => {
    id.current = crypto.randomUUID()
    // the fields have to be there when the window opens, so the first one takes the focus
    flushSync(() => {
      setError('')
      setRound((n) => n + 1)
    })
    dialog.current?.showModal()
  }
  const close = () => dialog.current?.close()
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const form = new FormData(event.currentTarget)
      await onSave(form, id.current)
      close()
      toast(typeof done === 'string' ? done : done(form))
    } catch (e) {
      setError(explain(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <button type="button" className={className} aria-label={label} disabled={disabled} onClick={open}>{trigger}</button>
      <dialog ref={dialog} className="drawer" aria-label={title}>
        {round > 0 && (
          <form onSubmit={submit} key={round}>
            <h2>{title}</h2>
            {children}
            {error && <p className="error" role="alert">{error}</p>}
            <div className="form-actions">
              {secondary ? secondary(close) : <button type="button" className="button secondary" onClick={close}>Cancelar</button>}
              <button type="submit" className="button" disabled={saving}>{saving ? 'Salvando…' : action}</button>
            </div>
            {/* last in the order, so the first field is the one focused */}
            <button type="button" className="close" aria-label="Fechar" onClick={close}>×</button>
          </form>
        )}
      </dialog>
    </>
  )
}

/** Secondary actions behind "⋯" (or the given trigger). Closes when a window opened from it closes. */
export function Menu({ label, trigger, className = 'more', children }: { label: string; trigger?: ReactNode; className?: string; children: ReactNode }) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // "close" does not bubble, so it is caught on the way down
    const node = panel.current!
    const hide = () => node.matches(':popover-open') && node.hidePopover()
    node.addEventListener('close', hide, true)
    return () => node.removeEventListener('close', hide, true)
  }, [])
  // shortcut: placed once on opening; use CSS anchor positioning when every target browser has it
  const place = (event: MouseEvent<HTMLButtonElement>) => {
    const button = event.currentTarget.getBoundingClientRect()
    const { clientWidth, clientHeight } = document.documentElement
    const up = button.bottom > clientHeight - 200
    Object.assign(panel.current!.style, {
      right: `${clientWidth - button.right}px`,
      top: up ? 'auto' : `${button.bottom + 6}px`,
      bottom: up ? `${clientHeight - button.top + 6}px` : 'auto',
    })
  }
  return (
    <>
      <button type="button" className={className} aria-label={label} popoverTarget={id} onClick={place}>
        {trigger ?? <MenuDotsBoldIcon size={18} aria-hidden="true" />}
      </button>
      <div ref={panel} id={id} popover="auto" className="menu">
        {children}
      </div>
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

export function MoneyField({ name, label, min, value, optional, big }: { name: string; label: string; min?: number; value?: number; optional?: boolean; big?: boolean }) {
  return (
    <label className={big ? 'money-big' : undefined}>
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

export function DateField({ label = 'Data', max, value }: { label?: string; max?: string; value?: string }) {
  return (
    <label>
      {label}
      <input name="date" type="date" required min="2000-01-01" max={max} defaultValue={value ?? today()} />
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

/** Two or three choices side by side. */
export function Segment({ name, label, options, value, onChange }: {
  name: string; label: string; options: [string, string][]; value: string; onChange?: (value: string) => void
}) {
  return (
    <fieldset className="seg">
      <legend className="sr-only">{label}</legend>
      {options.map(([option, shown]) => (
        <label key={option}>
          <input type="radio" name={name} value={option} defaultChecked={option === value} onChange={() => onChange?.(option)} />
          <span>{shown}</span>
        </label>
      ))}
    </fieldset>
  )
}

const common = ['Mercado', 'Transporte', 'Alimentação', 'Moradia', 'Lazer']

/** The category as a tap: a few in sight, the rest behind "Mais". */
export function CategoryField({ categories, value, preferred = common }: { categories: string[]; value?: string; preferred?: string[] }) {
  const [all, setAll] = useState(false)
  const chosen = value && categories.includes(value) ? value : categories[0]
  const some = [...new Set([...preferred, ...categories])].filter((c) => c !== chosen && categories.includes(c)).slice(0, 5)
  const shown = all ? categories : [...some, chosen]
  return (
    <fieldset className="chips">
      <legend>Categoria</legend>
      {shown.map((category) => {
        const Icon = categoryIcon(category)
        return (
          <label key={category}>
            <input type="radio" name="category" value={category} required defaultChecked={category === chosen} />
            <span><Icon size={16} aria-hidden="true" />{category}</span>
          </label>
        )
      })}
      {!all && shown.length < categories.length && <button type="button" onClick={() => setAll(true)}>Mais</button>}
    </fieldset>
  )
}

/** Redraws something from what is being typed in the form around it. */
export function Live({ children }: { children: (data: FormData) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [data, setData] = useState<FormData>()
  useEffect(() => {
    const form = box.current!.closest('form')!
    // on the next turn: the money mask runs after this listener
    const update = () => void setTimeout(() => setData(new FormData(form)))
    update()
    form.addEventListener('input', update)
    return () => form.removeEventListener('input', update)
  }, [])
  return <div ref={box}>{data && children(data)}</div>
}

/** What the account will hold after the amount being typed leaves it. */
export function BalanceAfter({ accounts, account, label }: { accounts: { id: string; balance_cents: number }[]; account?: string; label: string }) {
  return (
    <Live>
      {(data) => {
        const found = accounts.find((a) => a.id === (account ?? data.get('account')))
        return found && (
          <dl className="fact">
            <dt>{label}</dt>
            <dd><strong>{formatCents(found.balance_cents - cents(data, 'amount'))}</strong></dd>
          </dl>
        )
      }}
    </Live>
  )
}

export function Empty({ Icon, title, text, children }: { Icon: typeof CardBoldDuotoneIcon; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <span className="halo"><Icon size={34} aria-hidden="true" /></span>
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  )
}

/** The mark and the name, as every header shows them. */
export function Logo() {
  return (
    <>
      <svg width="26" height="26" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path d="M45 21V19q0-5-5-4L17 19q-5 1-5 6v19q0 6 6 6h28q6 0 6-6V27q0-6-6-6H16" stroke="#0b1410" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="42" cy="36" r="5.5" fill="#10c97f" />
      </svg>
      <span>wallet</span>
    </>
  )
}

/** The parent brand, written as in the portfolio. */
export function Prumo() {
  return (
    <span className="prumo" translate="no">
      <svg viewBox="0 0 40 100" aria-hidden="true">
        <path fill="#10c97f" d="M17.5 3a2.5 2.5 0 0 1 5 0v46h-5z" />
        <rect x="11" y="47" width="18" height="8" rx="2" />
        <path d="M6 58h28l4 8-18 33L2 66z" />
      </svg>
      prumo
    </span>
  )
}

export function Signature() {
  return <p className="signature">Um produto <Prumo /></p>
}

/** The other system of the ecosystem. Another address, so it asks to sign in there. */
export function StashLink({ className }: { className: string }) {
  return <a className={className} href="https://app-one-lake-83.vercel.app" target="_blank" rel="noreferrer">Abrir o Stash</a>
}
