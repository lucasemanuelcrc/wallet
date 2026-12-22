import { call, categories, type AccountEntry, type Data } from './data'
import { cents, DateField, Modal, MoneyField, NameField, Select, text } from './ui'

type Props = { entry: AccountEntry; data: Data; reload: () => Promise<unknown> }

/** Income, expense or transfer. Invoice payments are undone and made again instead. */
export function EditEntry({ entry, data, reload }: Props) {
  const accounts = data.accounts.map((a): [string, string] => [a.id, a.name])
  const transfer = entry.kind === 'transfer_in' || entry.kind === 'transfer_out'
  const other = data.accountEntries.find((e) => e.transfer_id === entry.transfer_id && e.id !== entry.id)
  const [from, to] = entry.kind === 'transfer_out' ? [entry, other] : [other, entry]

  return (
    <Modal
      title={transfer ? 'Editar transferência' : 'Editar lançamento'}
      trigger="Editar"
      className="item"
      done={transfer ? 'Transferência atualizada.' : 'Lançamento atualizado.'}
      onSave={async (form) => {
        const amount = cents(form, 'amount')
        const common = { p_id: entry.id, p_date: text(form, 'date'), p_description: text(form, 'name') }
        if (transfer) {
          await call('update_transfer', { ...common, p_from: text(form, 'from'), p_to: text(form, 'to'), p_cents: amount })
        } else {
          await call('update_account_entry', {
            ...common, p_account: text(form, 'account'), p_category: text(form, 'category'),
            p_cents: text(form, 'type') === 'income' ? amount : -amount,
          })
        }
        await reload()
      }}
    >
      {transfer ? (
        <>
          <Select name="from" label="De" options={accounts} value={from?.account_id} />
          <Select name="to" label="Para" options={accounts} value={to?.account_id} />
        </>
      ) : (
        <>
          <Select name="type" label="Tipo" options={[['expense', 'Despesa'], ['income', 'Receita']]} value={entry.kind} />
          <Select name="account" label="Conta" options={accounts} value={entry.account_id} />
        </>
      )}
      <NameField label="Descrição" value={entry.description} />
      <MoneyField name="amount" label="Valor" min={1} value={Math.abs(entry.cents)} />
      {!transfer && <Select name="category" label="Categoria" options={categories.map((c) => [c, c])} value={entry.category ?? 'Outros'} />}
      <DateField value={entry.occurred_on} />
    </Modal>
  )
}
