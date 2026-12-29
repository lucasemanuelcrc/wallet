import { call, type AccountEntry, type Data } from './data'
import { CategoryField, cents, DateField, Modal, MoneyField, NameField, Segment, Select, text } from './ui'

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
      done={transfer ? 'Transferência atualizada.' : 'Lançamento atualizado.'}
      onSave={async (form) => {
        const amount = cents(form, 'amount')
        const common = { p_id: entry.id, p_date: text(form, 'date'), p_description: text(form, 'name') }
        if (transfer) {
          if (text(form, 'from') === text(form, 'to')) throw new Error('SAME_ACCOUNT')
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
      {!transfer && <Segment name="type" label="Tipo" options={[['expense', 'Despesa'], ['income', 'Receita']]} value={entry.kind} />}
      <MoneyField name="amount" label="Valor" min={1} value={Math.abs(entry.cents)} big />
      {!transfer && <CategoryField categories={data.categories} value={entry.category ?? 'Outros'} />}
      <NameField label="Descrição" value={entry.description} />
      {transfer ? (
        <>
          <Select name="from" label="De" options={accounts} value={from?.account_id} />
          <Select name="to" label="Para" options={accounts} value={to?.account_id} />
        </>
      ) : (
        <Select name="account" label="Conta" options={accounts} value={entry.account_id} />
      )}
      <DateField value={entry.occurred_on} />
    </Modal>
  )
}
