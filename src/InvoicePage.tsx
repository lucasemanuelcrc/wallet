import { BillListBoldDuotoneIcon } from '@solar-icons/react'
import { useState } from 'react'
import { useParam } from './address'
import { CardArt } from './CardArt'
import { CardHead } from './CardHead'
import { categoryIcon } from './categoryIcons'
import { call, callConfirming, explain, type Data, type Invoice } from './data'
import { formatDay, formatMonth, today } from './dates'
import { formatCents, signed } from './money'
import { PurchaseDetails } from './PurchaseDetails'
import { ask, toast } from './feedback'
import { BalanceAfter, cents, DateField, Empty, Menu, Modal, MoneyField, NameField, Select, text } from './ui'

const statusName: Record<Invoice['status'], string> = {
  future: 'futura', open: 'aberta', closed: 'fechada', partial: 'paga em parte', paid: 'paga', overdue: 'atrasada',
}
const shortMonth = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' })
const monthLabel = (date: string) => shortMonth.format(new Date(date)).replace('.', '')

type Props = { cardId: string; data: Data; reload: () => Promise<unknown> }

export function InvoicePage({ cardId, data, reload }: Props) {
  const [selected, setSelected] = useParam('fatura', '')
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
  const used = invoices.reduce((sum, i) => sum + i.remaining_cents, 0)
  const items = entries.length + payments.length
  // the same month twice needs the year to be told apart
  const repeated = (date: string) => invoices.filter((i) => i.effective_due_on.slice(5, 7) === date.slice(5, 7)).length > 1

  const save = async (fn: string, args: Record<string, unknown>, confirming = false) => {
    await (confirming ? callConfirming : call)(fn, args)
    await reload()
  }
  const undoPayment = async (id: string) => {
    if (!(await ask('Desfazer este pagamento?', 'O valor volta para a conta e a fatura volta a ficar em aberto.', 'Desfazer'))) return
    setError('')
    try {
      await save('delete_account_entry', { p_id: id })
      toast('Pagamento desfeito.')
    } catch (e) {
      setError(explain(e))
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <a className="crumb" href="#/contas">‹ Contas e cartões</a>
          <h1>{card.name}</h1>
        </div>
        <div className="segments months" role="group" aria-label="Faturas">
          {invoices.map((i) => (
            <button key={i.id} type="button" aria-pressed={i.id === invoice.id} aria-label={formatMonth(i.effective_due_on)} onClick={() => setSelected(i.id)}>
              {monthLabel(i.effective_due_on)}{repeated(i.effective_due_on) && `/${i.effective_due_on.slice(2, 4)}`}
            </button>
          ))}
        </div>
        <div className="right full">
          {closed && invoice.remaining_cents > 0 && (
            <Modal title="Levar saldo para a próxima" submit="Levar saldo" className="link" done="Saldo levado para a próxima fatura." onSave={(form, id) => save('carry_balance', { p_id: id, p_invoice: invoice.id, p_cents: cents(form, 'amount') })}>
              <p className="hint">Use quando o banco tiver financiado o restante. Lance os juros à parte.</p>
              <MoneyField name="amount" label="Valor levado" min={1} value={invoice.remaining_cents} big />
            </Modal>
          )}
          <Modal
            title="Lançar juros ou saldo anterior"
            trigger="Lançar juros"
            submit="Lançar"
            done="Lançado na fatura."
            className="button secondary"
            onSave={(form, id) => save('add_card_charge', { p_id: id, p_card: card.id, p_date: text(form, 'date'), p_description: text(form, 'name'), p_cents: cents(form, 'amount'), p_kind: text(form, 'kind') }, true)}
          >
            <MoneyField name="amount" label="Valor" min={1} big />
            <Select name="kind" label="Tipo" options={[['fee', 'Juros, multa ou tarifa'], ['opening', 'Saldo que o cartão já tinha']]} />
            <NameField label="Descrição" />
            <DateField max={today()} />
          </Modal>
          {invoice.status !== 'future' && invoice.remaining_cents > 0 && (
            <Modal
              title="Pagar fatura"
              submit="Pagar"
              done="Pagamento registrado."
              onSave={(form, id) => save('pay_invoice', { p_id: id, p_invoice: invoice.id, p_account: text(form, 'account'), p_cents: cents(form, 'amount'), p_date: text(form, 'date') })}
            >
              <p className="hint">{card.name} · {formatMonth(invoice.effective_due_on)} · vence em {formatDay(invoice.effective_due_on)}</p>
              <MoneyField name="amount" label="Valor" min={1} value={invoice.remaining_cents} big />
              <Select name="account" label="Pagar com" options={data.accounts.map((a) => [a.id, `${a.name} · ${formatCents(a.balance_cents)}`])} value={card.account_id} />
              <DateField label="Data do pagamento" max={today()} />
              <BalanceAfter accounts={data.accounts} label="Saldo da conta depois" />
            </Modal>
          )}
        </div>
      </header>
      {error && <p className="panel notice error" role="alert">{error}</p>}

      <dl className="panel strip invoice">
        <div><dt>Total · {statusName[invoice.status]}, fecha {formatDay(invoice.closes_on)}</dt><dd>{formatCents(invoice.total_cents)}</dd></div>
        <div><dt>Pago</dt><dd className="in">{formatCents(invoice.paid_cents)}</dd></div>
        <div className="due"><dt>Falta · vence {formatDay(invoice.effective_due_on)}</dt><dd>{formatCents(invoice.remaining_cents)}</dd></div>
      </dl>

      <div className="split-page">
        <section className="panel" aria-label="Itens da fatura">
          <CardHead Icon={BillListBoldDuotoneIcon} tone="blue" title="Compras desta fatura" subtitle={items === 1 ? '1 item' : `${items} itens`} />
          {items === 0 ? (
            <Empty Icon={BillListBoldDuotoneIcon} title="Fatura sem compras" text="O que for comprado neste período aparece aqui." />
          ) : (
            <ul className="rows">
              {entries.map((e) => {
                const purchase = e.purchase_id ? purchases.get(e.purchase_id) : undefined
                const parcel = e.kind === 'purchase' && purchase && purchase.installments > 1 ? `parcela ${e.installment} de ${purchase.installments}` : ''
                const Icon = categoryIcon(purchase?.category ?? 'Outros')
                return (
                  <li key={e.id} className="row">
                    <span className={e.cents < 0 ? 'ic round' : 'ic round gray'}><Icon size={18} aria-hidden="true" /></span>
                    <span className="t">
                      {e.description}
                      <small>{[formatDay(e.occurred_on), parcel, e.late ? 'lançado após o fechamento' : ''].filter(Boolean).join(' · ')}</small>
                    </span>
                    <span className={e.cents < 0 ? 'v in' : 'v'}>{e.cents < 0 ? signed(-e.cents) : formatCents(e.cents)}</span>
                    {e.purchase_id && <PurchaseDetails purchaseId={e.purchase_id} data={data} reload={reload} />}
                  </li>
                )
              })}
              {payments.map((p) => (
                <li key={p.id} className="row">
                  <span className="ic round">✓</span>
                  <span className="t">Pagamento<small>{formatDay(p.occurred_on)}</small></span>
                  <span className="v in">{formatCents(Math.abs(p.cents))}</span>
                  <Menu label="Mais ações do pagamento">
                    <button type="button" className="item" onClick={() => void undoPayment(p.id)}>Desfazer pagamento</button>
                  </Menu>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="panel card-side">
          <div className="plastic credit">
            <div className="plastic-row">
              <strong>{card.name}</strong>
              <span>crédito</span>
            </div>
            <CardArt />
            <span>Fecha {card.closing_day} · vence {card.due_day}</span>
          </div>
          <dl className="legend">
            <div><dt>Limite</dt><dd>{formatCents(card.limit_cents)}</dd></div>
            <div><dt>Usado</dt><dd>{formatCents(used)}</dd></div>
            <div><dt>Disponível</dt><dd className="in">{formatCents(card.limit_cents - used)}</dd></div>
          </dl>
        </aside>
      </div>
    </>
  )
}
