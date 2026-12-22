import { useState } from 'react'
import { call, callConfirming, explain, type CardEntry, type Data, type Invoice } from './data'
import { formatDay, formatMonth, today } from './dates'
import { formatCents } from './money'
import { NewEntry } from './NewEntry'
import { cents, DateField, Modal, MoneyField, NameField, Select, text } from './ui'

const statusName: Record<Invoice['status'], string> = {
  future: 'Futura', open: 'Aberta', closed: 'Fechada', partial: 'Paga parcialmente', paid: 'Paga', overdue: 'Atrasada',
}

type Props = { cardId: string; data: Data; reload: () => Promise<unknown> }

export function InvoicePage({ cardId, data, reload }: Props) {
  const [selected, setSelected] = useState('')
  const [error, setError] = useState('')
  const card = data.cards.find((c) => c.id === cardId)
  const invoices = data.invoices.filter((i) => i.card_id === cardId)
  const invoice =
    invoices.find((i) => i.id === selected) ?? invoices.find((i) => i.starts_on <= today() && today() < i.closes_on) ?? invoices.at(-1)
  if (!card || !invoice) return <p className="panel notice">Cartão não encontrado. <a className="link" href="#/contas">Voltar</a></p>

  const entries = data.cardEntries.filter((e) => e.invoice_id === invoice.id).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on))
  const payments = data.accountEntries.filter((e) => e.invoice_id === invoice.id)
  const purchases = new Map(data.purchases.map((p) => [p.id, p]))
  const closed = invoice.closes_on <= today()

  const save = async (fn: string, args: Record<string, unknown>, confirming = false) => {
    await (confirming ? callConfirming : call)(fn, args)
    await reload()
  }
  const act = (question: string, run: () => Promise<unknown>) => {
    if (!window.confirm(question)) return
    setError('')
    run().catch((e) => setError(explain(e)))
  }

  const purchaseActions = (entry: CardEntry) => {
    const purchase = entry.purchase_id ? purchases.get(entry.purchase_id) : undefined
    if (!purchase || entry.kind !== 'purchase' || purchase.canceled_at) return null
    return (
      <>
        <Modal
          title="Estornar compra"
          trigger="Estornar"
          className="link"
          onSave={(form, id) => save('refund_purchase', { p_id: id, p_purchase: purchase.id, p_cents: cents(form, 'amount'), p_processed_on: text(form, 'date') }, true)}
        >
          <MoneyField name="amount" label="Valor estornado" min={1} />
          <DateField label="Data em que o banco processou" max={today()} />
        </Modal>
        <button type="button" className="link" onClick={() => act('Cancelar a compra? As parcelas futuras são anuladas e o já cobrado vira crédito.', () => save('cancel_purchase', { p_purchase: purchase.id }))}>
          Cancelar
        </button>
        <button type="button" className="link" onClick={() => act('Excluir um lançamento feito por engano? Todas as parcelas saem.', () => save('delete_purchase', { p_purchase: purchase.id }, true))}>
          Excluir
        </button>
      </>
    )
  }

  return (
    <>
      <header className="page-head">
        <h1>{card.name}</h1>
        <NewEntry data={data} reload={reload} />
      </header>
      {error && <p className="panel notice error" role="alert">{error}</p>}

      <div className="segments months" role="group" aria-label="Faturas">
        {invoices.map((i) => (
          <button key={i.id} type="button" aria-pressed={i.id === invoice.id} onClick={() => setSelected(i.id)}>
            {formatMonth(i.effective_due_on)}
          </button>
        ))}
      </div>

      <dl className="panel totals">
        <div><dt>{statusName[invoice.status]} · fecha {formatDay(invoice.closes_on)}</dt><dd>{formatCents(invoice.total_cents)}</dd></div>
        <div><dt>Pago</dt><dd className="cyan">{formatCents(invoice.paid_cents)}</dd></div>
        <div><dt>Falta · vence {formatDay(invoice.effective_due_on)}</dt><dd className="yellow">{formatCents(invoice.remaining_cents)}</dd></div>
      </dl>

      <div className="actions toolbar">
        {invoice.status !== 'future' && invoice.remaining_cents > 0 && (
          <Modal
            title="Pagar fatura"
            onSave={(form, id) => save('pay_invoice', { p_id: id, p_invoice: invoice.id, p_account: text(form, 'account'), p_cents: cents(form, 'amount'), p_date: text(form, 'date') })}
          >
            <Select name="account" label="Pagar com" options={data.accounts.map((a) => [a.id, a.name])} value={card.account_id} />
            <MoneyField name="amount" label="Valor" min={1} value={invoice.remaining_cents} />
            <DateField max={today()} />
          </Modal>
        )}
        {closed && invoice.remaining_cents > 0 && (
          <Modal title="Levar saldo para a próxima" className="link" onSave={(form, id) => save('carry_balance', { p_id: id, p_invoice: invoice.id, p_cents: cents(form, 'amount') })}>
            <p className="hint">Use quando o banco tiver financiado o restante. Lance os juros à parte.</p>
            <MoneyField name="amount" label="Valor levado" min={1} value={invoice.remaining_cents} />
          </Modal>
        )}
        <Modal
          title="Lançar juros ou saldo anterior"
          className="link"
          onSave={(form, id) => save('add_card_charge', { p_id: id, p_card: card.id, p_date: text(form, 'date'), p_description: text(form, 'name'), p_cents: cents(form, 'amount'), p_kind: text(form, 'kind') }, true)}
        >
          <Select name="kind" label="Tipo" options={[['fee', 'Juros, multa ou tarifa'], ['opening', 'Saldo que o cartão já tinha']]} />
          <NameField label="Descrição" />
          <MoneyField name="amount" label="Valor" min={1} />
          <DateField max={today()} />
        </Modal>
      </div>

      <section className="panel ledger" aria-label="Itens da fatura">
        {entries.length === 0 && payments.length === 0 ? (
          <p className="empty">Nada nesta fatura.</p>
        ) : (
          <div className="day">
            <ul>
              {entries.map((e) => {
                const purchase = e.purchase_id ? purchases.get(e.purchase_id) : undefined
                const parcel = e.kind === 'purchase' && purchase && purchase.installments > 1 ? `parcela ${e.installment} de ${purchase.installments}` : ''
                return (
                  <li key={e.id}>
                    <span>
                      {e.description}
                      <small>{[formatDay(e.occurred_on), parcel, e.late ? 'lançado após o fechamento' : ''].filter(Boolean).join(' · ')}</small>
                    </span>
                    <span className="actions">
                      <strong className={e.cents < 0 ? 'cyan' : undefined}>{formatCents(e.cents)}</strong>
                      {purchaseActions(e)}
                    </span>
                  </li>
                )
              })}
              {payments.map((p) => (
                <li key={p.id}>
                  <span>Pagamento<small>{formatDay(p.occurred_on)}</small></span>
                  <span className="actions">
                    <strong className="cyan">{formatCents(p.cents)}</strong>
                    <button type="button" className="link" onClick={() => act('Desfazer este pagamento?', () => save('delete_account_entry', { p_id: p.id }))}>Desfazer</button>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </>
  )
}
