import { BellBoldDuotoneIcon } from '@solar-icons/react'
import type { ReactNode } from 'react'
import { chargedIn, dueDate } from './budget'
import { call, callConfirming, type Data, type Recurring } from './data'
import { formatDay, today } from './dates'
import { ask, toast } from './feedback'
import { BalanceAfter, cents, DateField, Modal, MoneyField, text } from './ui'

type Props = { item: Recurring; reload: () => Promise<unknown> }

/** Where this month of a fixed cost stands. */
export function monthState(data: Data, item: Recurring) {
  const now = today()
  const post = data.recurringPosts.find((p) => p.recurring_id === item.id && p.month.startsWith(now.slice(0, 7)))
  if (post) return post.account_entry_id || post.purchase_id ? 'paid' : 'skipped'
  if (item.paused_at) return 'paused'
  // shortcut: a yearly cost can only be confirmed in its own month, add an early payment if it is asked for
  if (!chargedIn(item, now)) return 'later'
  return dueDate(item.day, now) <= now ? 'due' : 'upcoming'
}

/** One tap opens the value and date, ready to save; utility bills can be corrected there. */
export function Confirm({ item, data, reload, trigger = 'Confirmar', className = 'link' }: Props & { data: Data; trigger?: ReactNode; className?: string }) {
  const now = today()
  const due = dueDate(item.day, now)
  const account = data.accounts.find((a) => a.id === item.account_id)
  const card = data.cards.find((c) => c.id === item.card_id)
  return (
    <Modal
      title="Confirmar pagamento"
      trigger={trigger}
      className={className}
      submit="Confirmar"
      done="Lançamento feito."
      secondary={(close) => <Skip item={item} reload={reload} className="button secondary" onDone={close} />}
      onSave={async (form, id) => {
        await callConfirming('confirm_recurring', { p_id: id, p_recurring: item.id, p_cents: cents(form, 'amount'), p_date: text(form, 'date') })
        await reload()
      }}
    >
      <div className="callout">
        <BellBoldDuotoneIcon size={22} className="warn" aria-hidden="true" />
        <span>
          <strong>{item.name}</strong>
          <small>Gasto fixo · {due === now ? 'vence hoje' : `${due < now ? 'venceu' : 'vence'} em ${formatDay(due)}`}</small>
        </span>
      </div>
      <MoneyField name="amount" label="Valor pago" min={1} value={item.cents} big />
      <DateField label="Pago em" max={now} value={due <= now ? due : now} />
      <dl>
        <div className="fact"><dt>Sai de</dt><dd>{account?.name ?? (card ? `Cartão ${card.name}` : 'Origem arquivada')}</dd></div>
      </dl>
      {account && <BalanceAfter accounts={data.accounts} account={account.id} label="Saldo depois" />}
    </Modal>
  )
}

/** For a month already paid by other means, so it stops asking. */
export function Skip({ item, reload, className = 'item', onDone }: Props & { className?: string; onDone?: () => void }) {
  const skip = async () => {
    if (!(await ask(`Pular ${item.name} neste mês?`, `Nada é lançado. No ${item.yearly_month ? 'ano' : 'mês'} que vem ele volta.`, 'Pular', false))) return
    try {
      await call('confirm_recurring', { p_id: crypto.randomUUID(), p_recurring: item.id, p_cents: null, p_date: today() })
      onDone?.()
      await reload()
      toast('Pulado neste mês.')
    } catch {
      toast('Não deu para pular agora. Tente de novo.')
    }
  }
  return <button type="button" className={className} onClick={() => void skip()}>Pular este mês</button>
}
