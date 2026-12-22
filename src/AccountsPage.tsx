import { CardBoldDuotoneIcon, WalletBoldDuotoneIcon } from '@solar-icons/react'
import { useState } from 'react'
import { accountKinds, call, explain, type Card, type Data } from './data'
import { formatCents } from './money'
import { ask, toast } from './feedback'
import { cents, DateField, DayField, Empty, Menu, Modal, MoneyField, NameField, Select, text } from './ui'
import { today } from './dates'

type Props = { data: Data; reload: () => Promise<unknown> }

export function AccountsPage({ data, reload }: Props) {
  const { accounts, invoices } = data
  const cards = data.cards.filter((c) => !c.archived_at)
  const [offerCard, setOfferCard] = useState(false)
  const [error, setError] = useState('')
  const total = accounts.reduce((sum, a) => sum + a.balance_cents, 0)
  const options = accounts.map((a): [string, string] => [a.id, a.name])

  const save = async (fn: string, args: Record<string, unknown>) => {
    await call(fn, args)
    await reload()
  }
  const archive = async (fn: string, args: Record<string, unknown>, name: string) => {
    if (!(await ask(`Arquivar ${name}?`, 'Sai das listas, e o histórico é mantido.', 'Arquivar'))) return
    setError('')
    try {
      await save(fn, args)
      toast(`${name} foi para o arquivo.`)
    } catch (e) {
      setError(explain(e))
    }
  }

  const cardFields = (card?: Card) => (
    <>
      <NameField placeholder="Ex.: nome do cartão" value={card?.name} />
      <Select name="account" label="Conta ligada" options={options} value={card?.account_id} />
      <MoneyField name="limit" label="Limite" min={0} value={card?.limit_cents} />
      <DayField name="closing" label="Dia do fechamento" value={card?.closing_day} />
      <DayField name="due" label="Dia do vencimento" value={card?.due_day} />
    </>
  )
  const cardArgs = (form: FormData) => ({
    p_account: text(form, 'account'), p_name: text(form, 'name'), p_limit_cents: cents(form, 'limit'),
    p_closing_day: Number(form.get('closing')), p_due_day: Number(form.get('due')),
  })

  const accountModal = (trigger?: string) => (
    <Modal
      title="Adicionar conta"
      done="Conta adicionada."
      trigger={trigger}
      onSave={async (form, id) => {
        const first = accounts.length === 0
        await save('create_account', { p_id: id, p_name: text(form, 'name'), p_kind: text(form, 'kind'), p_opening_cents: cents(form, 'balance') })
        if (first) setOfferCard(true)
      }}
    >
      <NameField placeholder="Ex.: banco ou carteira" />
      <Select name="kind" label="Tipo" options={Object.entries(accountKinds)} />
      <MoneyField name="balance" label="Saldo atual (opcional)" optional />
    </Modal>
  )
  const cardModal = (trigger?: string) => (
    <Modal title="Adicionar cartão" trigger={trigger} className="button secondary" done="Cartão adicionado." onSave={(form, id) => save('create_card', { p_id: id, ...cardArgs(form) })}>
      {cardFields()}
    </Modal>
  )

  return (
    <>
      <header className="page-head">
        <h1>Contas e cartões</h1>
      </header>
      {error && <p className="panel notice error" role="alert">{error}</p>}

      <div className="columns">
        <section className="panel holdings">
          <div className="holdings-head">
            <div>
              <h2>Contas</h2>
              {accounts.length > 1 && <p>Saldo: {formatCents(total)}</p>}
            </div>
            <div className="actions">
              {accounts.length > 1 && (
                <Modal
                  title="Transferir"
                  done="Transferência registrada."
                  className="link"
                  onSave={(form, id) => save('transfer', {
                    p_id: id, p_from: text(form, 'from'), p_to: text(form, 'to'), p_cents: cents(form, 'amount'),
                    p_date: text(form, 'date'), p_description: 'Transferência',
                  })}
                >
                  <Select name="from" label="De" options={options} />
                  <Select name="to" label="Para" options={options} value={options[1][0]} />
                  <MoneyField name="amount" label="Valor" min={1} />
                  <DateField />
                </Modal>
              )}
              {accounts.length > 0 && accountModal()}
            </div>
          </div>
          {accounts.length === 0 ? (
            <Empty Icon={WalletBoldDuotoneIcon} title="Comece por onde seu dinheiro está" text="Adicione um banco ou a sua carteira. O saldo pode ficar para depois.">
              {accountModal('Adicionar primeira conta')}
            </Empty>
          ) : (
            <ul className="tiles">
              {accounts.map((a) => (
                <li key={a.id} className="tile">
                  <span>{accountKinds[a.kind as keyof typeof accountKinds]}</span>
                  <strong>{a.name}</strong>
                  <b>{formatCents(a.balance_cents)}</b>
                  {a.forecast_cents !== 0 && <span>Previsto: {formatCents(a.balance_cents + a.forecast_cents)}</span>}
                  <Menu label={`Mais ações de ${a.name}`}>
                    <button type="button" className="item" onClick={() => void archive('archive_account', { p_account: a.id }, a.name)}>Arquivar</button>
                  </Menu>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel holdings">
          <div className="holdings-head">
            <h2>Cartões de crédito</h2>
            {cards.length > 0 && cardModal()}
          </div>
          {offerCard && cards.length === 0 && (
            <p className="notice" role="status">
              Conta criada. Se quiser, já dá para cadastrar um cartão; se não, fica para depois.{' '}
              <button type="button" className="link" onClick={() => setOfferCard(false)}>Agora não</button>
            </p>
          )}
          {cards.length === 0 ? (
            accounts.length === 0 ? (
              <Empty Icon={CardBoldDuotoneIcon} title="O cartão vem depois da conta" text="Com uma conta cadastrada, você liga o cartão a ela e acompanha as faturas." />
            ) : (
              <Empty Icon={CardBoldDuotoneIcon} title="Faturas sem surpresa" text="Adicione um cartão para acompanhar fechamento, vencimento e limite.">
                {cardModal('Adicionar primeiro cartão')}
              </Empty>
            )
          ) : (
            <ul className="tiles">
              {cards.map((c) => {
                const own = invoices.filter((i) => i.card_id === c.id)
                const used = own.reduce((sum, i) => sum + i.remaining_cents, 0)
                const open = own.find((i) => i.starts_on <= today() && today() < i.closes_on)
                return (
                  <li key={c.id} className="tile credit">
                    <span>Fatura aberta</span>
                    <strong>{c.name}</strong>
                    <b>{formatCents(open?.remaining_cents ?? 0)}</b>
                    <progress max={c.limit_cents || 1} value={Math.max(used, 0)} aria-label={`Limite usado de ${c.name}`} />
                    <span>Disponível {formatCents(c.limit_cents - used)} de {formatCents(c.limit_cents)}</span>
                    {used > c.limit_cents && <span className="warning" role="status">Limite ultrapassado</span>}
                    <span>Fecha dia {c.closing_day} · Vence dia {c.due_day}</span>
                    <div className="actions">
                      <a className="link" href={`#/fatura/${c.id}`}>Ver faturas</a>
                      <Menu label={`Mais ações de ${c.name}`}>
                        <Modal title="Editar cartão" trigger="Editar" className="item" done="Cartão atualizado." onSave={(form) => save('update_card', { p_card: c.id, ...cardArgs(form) })}>
                          {cardFields(c)}
                        </Modal>
                        <button type="button" className="item" onClick={() => void archive('archive_card', { p_card: c.id }, c.name)}>Arquivar</button>
                      </Menu>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
