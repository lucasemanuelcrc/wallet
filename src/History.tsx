import { useRef, useState, type ReactNode } from 'react'
import { explain, type Data } from './data'
import { formatDay } from './dates'
import { changes, type Row, type Version } from './versions'
import { formatCents } from './money'
import { supabase } from './supabase'

const when = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

const labels: Record<string, string> = {
  kind: 'Tipo', account_id: 'Conta', card_id: 'Cartão', cents: 'Valor', total_cents: 'Valor total', installments: 'Parcelas',
  occurred_on: 'Data', purchased_on: 'Data da compra', description: 'Descrição', category: 'Categoria', canceled_at: 'Situação',
}
const fieldsOf = {
  account_entries: ['kind', 'account_id', 'cents', 'occurred_on', 'description', 'category'],
  purchases: ['card_id', 'total_cents', 'installments', 'purchased_on', 'description', 'category', 'canceled_at'],
}
const kinds: Record<string, string> = { income: 'Receita', expense: 'Despesa', transfer_in: 'Entrada', transfer_out: 'Saída' }

type Props = { table: keyof typeof fieldsOf; current: Row & { id: string }; data: Data; className: string; children?: ReactNode }

/** Every previous version of one entry or purchase. Read only. */
export function History({ table, current, data, className, children = 'Histórico' }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [versions, setVersions] = useState<Version[]>()
  const [error, setError] = useState('')

  const open = async () => {
    setVersions(undefined)
    setError('')
    dialog.current?.showModal()
    const { data: found, error: failure } = await supabase
      .from('audit_log').select('old_row,at').eq('table_name', table).eq('old_row->>id', current.id).order('id')
    if (failure) setError(explain(new Error(failure.message)))
    else setVersions(found as Version[])
  }

  const show = (field: string, value: unknown) => {
    if (field === 'canceled_at') return value ? 'Cancelada' : 'Ativa'
    if (value === null) return 'sem informação'
    if (field === 'cents' || field === 'total_cents') return formatCents(Number(value))
    if (field === 'occurred_on' || field === 'purchased_on') return formatDay(String(value))
    if (field === 'kind') return kinds[String(value)] ?? String(value)
    if (field === 'account_id') return data.accounts.find((a) => a.id === value)?.name ?? 'Conta arquivada'
    if (field === 'card_id') return data.cards.find((c) => c.id === value)?.name ?? 'Cartão arquivado'
    return String(value)
  }
  const list = versions && changes(versions, current, fieldsOf[table])

  return (
    <>
      <button type="button" className={className} onClick={() => void open()}>{children}</button>
      <dialog ref={dialog} className="drawer" aria-label="Histórico">
        <div className="details">
          <h2>Histórico</h2>
          {error ? (
            <p className="error" role="alert">{error}</p>
          ) : !list ? (
            <p className="hint" role="status">Buscando as versões anteriores…</p>
          ) : list.length === 0 ? (
            <p className="hint">Nada foi alterado desde que foi lançado.</p>
          ) : (
            list.map((v) => (
              <section key={v.at} className="version">
                <h3>Alterado em {when.format(new Date(v.at))}</h3>
                {v.changed.map((c) => (
                  <p key={c.field}>{labels[c.field]}: <s>{show(c.field, c.before)}</s> → <strong>{show(c.field, c.after)}</strong></p>
                ))}
              </section>
            ))
          )}
          <div className="form-actions">
            <button type="button" className="button" onClick={() => dialog.current?.close()}>Fechar</button>
          </div>
        </div>
      </dialog>
    </>
  )
}
