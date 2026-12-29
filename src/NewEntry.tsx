import { useState, type ReactNode } from 'react'
import { call, callConfirming, type Data } from './data'
import { formatMonth, today } from './dates'
import { CategoryField, cents, DateField, Modal, MoneyField, NameField, Segment, Select, text } from './ui'

type Props = { data: Data; reload: () => Promise<unknown>; trigger?: ReactNode; className?: string; label?: string }

export function NewEntry({ data, reload, trigger, className, label }: Props) {
  const [type, setType] = useState('expense')
  const [source, setSource] = useState('')
  const sources: [string, string][] = [
    ...data.accounts.map((a): [string, string] => [`account:${a.id}`, `${a.name} (débito)`]),
    ...(type === 'expense' ? data.cards.filter((c) => !c.archived_at).map((c): [string, string] => [`card:${c.id}`, `${c.name} (crédito)`]) : []),
  ]
  const current = sources.some(([value]) => value === source) ? source : sources[0]?.[0] ?? ''
  const onCard = current.startsWith('card:')

  return (
    <Modal
      title="Novo lançamento"
      submit="Lançar"
      trigger={trigger}
      className={className}
      label={label}
      done={(form) => {
        const [kind, sourceId] = text(form, 'source').split(':')
        if (kind !== 'card') return type === 'income' ? 'Receita registrada.' : 'Despesa registrada.'
        const date = text(form, 'date')
        const invoice = data.invoices.find((i) => i.card_id === sourceId && i.starts_on <= date && date < i.closes_on)
        // a closed invoice that is already paid sends the purchase to the current one, so it is not named
        return invoice && invoice.closes_on > today() && Number(form.get('from')) === 1
          ? `Compra lançada na fatura de ${formatMonth(invoice.effective_due_on)}.`
          : 'Compra lançada no cartão.'
      }}
      disabled={data.accounts.length === 0}
      onSave={async (form, id) => {
        const [kind, sourceId] = text(form, 'source').split(':')
        const amount = cents(form, 'amount')
        if (kind === 'card') {
          await callConfirming('register_purchase', {
            p_id: id, p_card: sourceId, p_date: text(form, 'date'), p_description: text(form, 'name'),
            p_category: text(form, 'category'), p_total_cents: amount,
            p_installments: Number(form.get('installments')), p_from: Number(form.get('from')),
          })
        } else {
          await call('add_account_entry', {
            p_id: id, p_account: sourceId, p_cents: type === 'income' ? amount : -amount,
            p_date: text(form, 'date'), p_description: text(form, 'name'), p_category: text(form, 'category'),
          })
        }
        await reload()
      }}
    >
      <Segment name="type" label="Tipo" options={[['expense', 'Despesa'], ['income', 'Receita']]} value={type} onChange={setType} />
      <MoneyField name="amount" label={onCard ? 'Valor total da compra' : 'Valor'} min={1} big />
      <CategoryField key={type} categories={data.categories} value="Outros" preferred={type === 'income' ? ['Salário'] : undefined} />
      <NameField label="Descrição" />
      <Select key={type} name="source" label={type === 'income' ? 'Conta' : 'Pago com'} options={sources} value={current} onChange={setSource} />
      <DateField max={onCard ? today() : undefined} />
      {onCard && (
        <div className="pair-fields">
          <label>
            Parcelas
            <input name="installments" type="number" required min={1} max={99} defaultValue={1} />
          </label>
          <label>
            Começar na parcela
            <input name="from" type="number" required min={1} max={99} defaultValue={1} />
          </label>
        </div>
      )}
    </Modal>
  )
}
