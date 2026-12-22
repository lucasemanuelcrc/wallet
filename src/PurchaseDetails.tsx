import { useRef, useState } from 'react'
import { call, callConfirming, explain, type Data, type Invoice } from './data'
import { formatDay, formatMonth, today } from './dates'
import { formatCents } from './money'
import { ask, toast } from './feedback'
import { cents, DateField, Modal, MoneyField, text } from './ui'

type Props = { purchaseId: string; data: Data; reload: () => Promise<unknown> }

const settled = (i: Invoice) => i.paid_cents > 0 && i.remaining_cents <= 0
const situation = (i: Invoice) =>
  settled(i) ? 'paga' : i.status === 'future' ? 'futura' : i.paid_cents > 0 ? 'paga em parte' : 'pendente'

/** The whole purchase behind one parcel, with its parcels and what can still be done with it. */
export function PurchaseDetails({ purchaseId, data, reload }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const purchase = data.purchases.find((p) => p.id === purchaseId)
  if (!purchase) return null

  const invoices = new Map(data.invoices.map((i) => [i.id, i]))
  const entries = data.cardEntries.filter((e) => e.purchase_id === purchaseId)
  const parcels = entries.filter((e) => e.kind === 'purchase').sort((a, b) => a.installment! - b.installment!)
  const refunded = -entries.filter((e) => e.kind === 'refund').reduce((sum, e) => sum + e.cents, 0)
  const paid = entries.some((e) => settled(invoices.get(e.invoice_id)!))

  const run = async (title: string, warning: string, label: string, done: string, action: () => Promise<unknown>) => {
    if (!(await ask(title, warning, label))) return
    setBusy(true)
    setError('')
    try {
      await action()
      dialog.current?.close()
      await reload()
      toast(done)
    } catch (e) {
      setError(explain(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className="link" onClick={() => { setError(''); setOpen(true); dialog.current?.showModal() }}>
        Ver compra
      </button>
      <dialog ref={dialog} className="panel wide" aria-label={purchase.description} onClose={(e) => { if (e.target === dialog.current) setOpen(false) }}>
        {open && (
          <div className="details">
            <h2>{purchase.description}</h2>
            <p className="hint">
              {data.cards.find((c) => c.id === purchase.card_id)?.name} · {formatDay(purchase.purchased_on)} · total {formatCents(purchase.total_cents)} em {purchase.installments}x
              {purchase.canceled_at && ' · cancelada'}
              {refunded > 0 && ` · estornado ${formatCents(refunded)}`}
            </p>
            <ul>
              {parcels.map((e) => {
                const invoice = invoices.get(e.invoice_id)!
                return (
                  <li key={e.id}>
                    <span>
                      Parcela {e.installment} de {purchase.installments}
                      <small>Fatura de {formatMonth(invoice.effective_due_on)} · {purchase.canceled_at ? 'cancelada' : situation(invoice)}</small>
                    </span>
                    <strong>{formatCents(e.cents)}</strong>
                  </li>
                )
              })}
            </ul>
            {paid && <p className="hint">Há parcela em fatura já paga, então a compra só pode ser estornada.</p>}
            {error && <p className="error" role="alert">{error}</p>}
            <div className="actions">
              {!purchase.canceled_at && (
                <>
                  <button type="button" className="link" disabled={busy} onClick={() => void run(
                    'Cancelar e estornar a compra?', 'As parcelas futuras são anuladas e o que já entrou em fatura vira crédito no cartão.', 'Estornar', 'Compra cancelada e estornada.',
                    () => call('cancel_purchase', { p_purchase: purchaseId }),
                  )}>
                    Cancelar e estornar
                  </button>
                  <Modal
                    title="Estornar parte do valor"
                    done="Estorno lançado no cartão."
                    className="link"
                    onSave={async (form, id) => {
                      await callConfirming('refund_purchase', { p_id: id, p_purchase: purchaseId, p_cents: cents(form, 'amount'), p_processed_on: text(form, 'date') })
                      await reload()
                    }}
                  >
                    <MoneyField name="amount" label="Valor estornado" min={1} />
                    <DateField label="Data em que o banco processou" max={today()} />
                  </Modal>
                </>
              )}
              {!paid && (
                <button type="button" className="link error" disabled={busy} onClick={() => void run(
                  'Excluir a compra inteira?', 'Use só para lançamento feito por engano: todas as parcelas saem.', 'Excluir', 'Compra excluída.',
                  () => callConfirming('delete_purchase', { p_purchase: purchaseId }),
                )}>
                  Excluir compra
                </button>
              )}
              <button type="button" className="button" onClick={() => dialog.current?.close()}>Fechar</button>
            </div>
          </div>
        )}
      </dialog>
    </>
  )
}
