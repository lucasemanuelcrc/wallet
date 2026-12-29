import { HistoryBoldDuotoneIcon, MenuDotsBoldIcon } from '@solar-icons/react'
import { useRef, useState } from 'react'
import { categoryIcon } from './categoryIcons'
import { call, explain, type AccountEntry, type Data } from './data'
import { formatDay } from './dates'
import { EditEntry } from './EditEntry'
import { ask, toast } from './feedback'
import { History } from './History'
import { signed } from './money'

type Props = { entry: AccountEntry; data: Data; reload: () => Promise<unknown> }

const kinds: Record<string, string> = { income: 'Receita', expense: 'Despesa', transfer_in: 'Transferência recebida', transfer_out: 'Transferência enviada', invoice_payment: 'Pagamento de fatura' }

/** The "⋯" of an account entry: what it is, what changed in it and what can be done. */
export function EntryDetails({ entry, data, reload }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const Icon = categoryIcon(entry.category ?? 'Outros')
  const editable = entry.kind !== 'invoice_payment'

  const remove = async () => {
    if (!(await ask('Excluir este lançamento?', `“${entry.description}” sai do extrato e o saldo é recalculado.`, 'Excluir'))) return
    setError('')
    try {
      await call('delete_account_entry', { p_id: entry.id })
      dialog.current?.close()
      await reload()
      toast('Lançamento excluído.')
    } catch (e) {
      setError(explain(e))
    }
  }

  return (
    <>
      <button type="button" className="open" aria-label={`Ver ${entry.description}`} onClick={() => { setError(''); setOpen(true); dialog.current?.showModal() }}>
        <MenuDotsBoldIcon size={18} aria-hidden="true" />
      </button>
      <dialog ref={dialog} className="drawer" aria-label={entry.description} onClose={(e) => { if (e.target === dialog.current) setOpen(false) }}>
        {open && (
          <div className="details">
            <h2>{entry.description}</h2>
            <div className="detail-value">
              <span className={entry.cents > 0 ? 'big in' : 'big'}>{signed(entry.cents)}</span>
              {entry.category && <span className="chip"><Icon size={15} aria-hidden="true" />{entry.category}</span>}
            </div>
            <dl>
              <div className="fact"><dt>Data</dt><dd>{formatDay(entry.occurred_on)}</dd></div>
              <div className="fact"><dt>Conta</dt><dd>{data.accounts.find((a) => a.id === entry.account_id)?.name ?? 'Conta arquivada'}</dd></div>
              <div className="fact"><dt>Tipo</dt><dd>{kinds[entry.kind] ?? entry.kind}</dd></div>
            </dl>
            {editable && (
              <History table="account_entries" current={entry} data={data} className="history-row">
                <HistoryBoldDuotoneIcon size={20} aria-hidden="true" />
                <span>Histórico de alterações</span>
                <b className="weak" aria-hidden="true">›</b>
              </History>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            <div className="form-actions">
              <button type="button" className="button danger" onClick={() => void remove()}>Excluir</button>
              {editable && <EditEntry entry={entry} data={data} reload={reload} />}
            </div>
            <button type="button" className="close" aria-label="Fechar" onClick={() => dialog.current?.close()}>×</button>
          </div>
        )}
      </dialog>
    </>
  )
}
