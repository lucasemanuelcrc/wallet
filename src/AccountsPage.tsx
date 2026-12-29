import { AddCircleBoldIcon, CardBoldDuotoneIcon, TransferHorizontalBoldIcon, WalletBoldDuotoneIcon } from '@solar-icons/react'
import { useState, type ReactNode } from 'react'
import { CardArt, Pocket } from './CardArt'
import { CardHead } from './CardHead'
import { accountKinds, call, explain, type Card, type Data } from './data'
import { DueList } from './DueList'
import { cardTotals } from './SidePanels'
import { formatCents } from './money'
import { ask, toast } from './feedback'
import { cents, DateField, DayField, Live, Empty, Menu, Modal, MoneyField, NameField, Select, text } from './ui'
import { today } from './dates'

type Props = { data: Data; reload: () => Promise<unknown> }

export function AccountsPage({ data, reload }: Props) {
  const { accounts, invoices } = data
  const cards = data.cards.filter((c) => !c.archived_at)
  const [offerCard, setOfferCard] = useState(false)
  const [error, setError] = useState('')
  const total = accounts.reduce((sum, a) => sum + a.balance_cents, 0)
  const { toPay, future, available } = cardTotals(data)
  const adding = (label: string) => <><AddCircleBoldIcon size={18} aria-hidden="true" />{label}</>
  const options = accounts.map((a): [string, string] => [a.id, a.name])

  const save = async (fn: string, args: Record<string, unknown>) => {
    await call(fn, args)
    await reload()
  }
  const archive = async (fn: string, args: Record<string, unknown>, name: string, balance = 0) => {
    const left = balance ? ` O saldo de ${formatCents(balance)} deixa de entrar no total.` : ''
    if (!(await ask(`Arquivar ${name}?`, `Sai das listas, e o histórico é mantido.${left}`, 'Arquivar'))) return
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
      <NameField placeholder="Ex.: nome do cartão…" value={card?.name} />
      <Select name="account" label="Conta ligada" options={options} value={card?.account_id} />
      <MoneyField name="limit" label="Limite" min={0} value={card?.limit_cents} />
      <div className="pair-fields">
        <DayField name="closing" label="Dia do fechamento" value={card?.closing_day} />
        <DayField name="due" label="Dia do vencimento" value={card?.due_day} />
      </div>
    </>
  )
  const cardArgs = (form: FormData) => ({
    p_account: text(form, 'account'), p_name: text(form, 'name'), p_limit_cents: cents(form, 'limit'),
    p_closing_day: Number(form.get('closing')), p_due_day: Number(form.get('due')),
  })

  const accountModal = (trigger?: ReactNode, className?: string) => (
    <Modal
      title="Adicionar conta"
      done="Conta adicionada."
      trigger={trigger}
      className={className}
      onSave={async (form, id) => {
        const first = accounts.length === 0
        await save('create_account', { p_id: id, p_name: text(form, 'name'), p_kind: text(form, 'kind'), p_opening_cents: cents(form, 'balance') })
        if (first) setOfferCard(true)
      }}
    >
      <NameField placeholder="Ex.: banco ou carteira…" />
      <Select name="kind" label="Tipo" options={Object.entries(accountKinds)} />
      <MoneyField name="balance" label="Saldo atual (opcional)" optional />
    </Modal>
  )
  const cardModal = (trigger?: ReactNode, className?: string) => (
    <Modal title="Adicionar cartão" submit="Adicionar" trigger={trigger} className={className} done="Cartão adicionado." onSave={(form, id) => save('create_card', { p_id: id, ...cardArgs(form) })}>
      <Live>
        {(form) => (
          <div className="plastic credit">
            <div className="plastic-row"><strong>{text(form, 'name') || 'Nome do cartão'}</strong><span>crédito</span></div>
            <CardArt />
            <div><span>Limite</span><b>{formatCents(cents(form, 'limit'))}</b></div>
          </div>
        )}
      </Live>
      <p className="hint">O Wallet nunca pede número, validade ou código do cartão.</p>
      {cardFields()}
    </Modal>
  )

  const transfer = accounts.length > 1 && (
    <Modal
      title="Transferir"
      trigger={<><TransferHorizontalBoldIcon size={18} aria-hidden="true" />Transferir</>}
      submit="Transferir"
      done="Transferência registrada."
      className="button secondary"
      onSave={async (form, id) => {
        if (text(form, 'from') === text(form, 'to')) throw new Error('SAME_ACCOUNT')
        await save('transfer', {
          p_id: id, p_from: text(form, 'from'), p_to: text(form, 'to'), p_cents: cents(form, 'amount'),
          p_date: text(form, 'date'), p_description: 'Transferência',
        })
      }}
    >
      <MoneyField name="amount" label="Valor" min={1} big />
      <Select name="from" label="De" options={options} />
      <Select name="to" label="Para" options={options} value={options[1]?.[0]} />
      <DateField />
    </Modal>
  )

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Contas e cartões</h1>
          <p className="wide-only">Onde o dinheiro está e o que falta pagar</p>
        </div>
        {accounts.length > 0 && (
          <div className="right">
            {transfer}
            <span className="wide-only">
              <Menu label="Adicionar" className="button" trigger={adding('Adicionar')}>
                {accountModal('Conta', 'item')}
                {cardModal('Cartão de crédito', 'item')}
              </Menu>
            </span>
          </div>
        )}
      </header>
      {error && <p className="panel notice error" role="alert">{error}</p>}

      {accounts.length > 0 && (
        <dl className="panel strip four">
          <div><dt>Nas contas</dt><dd className="in">{formatCents(total)}</dd></div>
          <div><dt>Faturas a pagar</dt><dd>{formatCents(toPay)}</dd></div>
          <div><dt>Parcelas futuras</dt><dd>{formatCents(future)}</dd></div>
          <div><dt>Limite disponível</dt><dd>{formatCents(available)}</dd></div>
        </dl>
      )}

      <div className="pair">
        <section className="panel">
          <CardHead Icon={WalletBoldDuotoneIcon} title="Contas" subtitle="Onde o seu dinheiro está">
            {accounts.length > 0 && accountModal('+ Nova conta', 'link')}
          </CardHead>
          {accounts.length === 0 ? (
            <Empty Icon={WalletBoldDuotoneIcon} title="Comece por onde seu dinheiro está" text="Adicione um banco ou a sua carteira. O saldo pode ficar para depois.">
              {accountModal('Adicionar primeira conta')}
            </Empty>
          ) : (
            <ul className="tiles">
              {accounts.map((a) => {
                const linked = cards.filter((c) => c.account_id === a.id).map((c) => c.name).join(', ')
                return (
                  <li key={a.id}>
                    <div className="plastic wallet">
                      <Pocket />
                      <div className="plastic-row">
                        <strong>{a.name}</strong>
                        <span>{accountKinds[a.kind as keyof typeof accountKinds]}</span>
                      </div>
                      <div>
                        <span>Saldo</span>
                        <b>{formatCents(a.balance_cents)}</b>
                        {a.forecast_cents !== 0 && <span>Previsto {formatCents(a.balance_cents + a.forecast_cents)}</span>}
                      </div>
                    </div>
                    <div className="plastic-actions">
                      <span>{linked ? `Cartão ligado: ${linked}` : 'Sem cartão ligado'}</span>
                      <Menu label={`Mais ações de ${a.name}`}>
                        <button type="button" className="item" onClick={() => void archive('archive_account', { p_account: a.id }, a.name, a.balance_cents)}>Arquivar</button>
                      </Menu>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="panel">
          <CardHead Icon={CardBoldDuotoneIcon} tone="amber" title="Cartões de crédito" subtitle="Fatura e limite de cada um">
            {cards.length > 0 && cardModal('+ Novo cartão', 'link')}
          </CardHead>
          {offerCard && cards.length === 0 && (
            <p className="hint" role="status">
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
                  <li key={c.id}>
                    <div className="plastic credit">
                      <div className="plastic-row">
                        <strong>{c.name}</strong>
                        <span>crédito</span>
                      </div>
                      <CardArt />
                      <div>
                        <span>Fatura aberta</span>
                        <b>{formatCents(open?.remaining_cents ?? 0)}</b>
                        <progress max={c.limit_cents || 1} value={Math.max(used, 0)} aria-label={`Limite usado de ${c.name}`} />
                        <span>Disponível {formatCents(c.limit_cents - used)}</span>
                        <span>Fecha {c.closing_day} · vence {c.due_day}</span>
                        {used > c.limit_cents && <span className="warning" role="status">Limite ultrapassado</span>}
                      </div>
                    </div>
                    <div className="plastic-actions">
                      <a className="link" href={`#/fatura/${c.id}`}>Ver faturas ›</a>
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
      {cards.length > 0 && <DueList data={data} />}
    </>
  )
}
