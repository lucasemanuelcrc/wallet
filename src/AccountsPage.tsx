import { CardBoldDuotoneIcon, WalletBoldDuotoneIcon } from '@solar-icons/react'
import { accountKinds, type Holdings } from './accounts'
import { formatCents, parseCents } from './money'
import { DayField, Empty, MoneyField, NameField, Section } from './ui'

type Props = { holdings: Holdings; onChange: (next: Holdings) => void }

export function AccountsPage({ holdings, onChange }: Props) {
  const { accounts, cards } = holdings
  const total = accounts.reduce((sum, a) => sum + a.cents, 0)

  return (
    <>
      <header className="page-head">
        <h1>Contas e cartões</h1>
      </header>

      <Section
        title="Contas"
        summary={`Saldo: ${formatCents(total)}`}
        action="Adicionar conta"
        onSave={(data) => {
          const cents = parseCents(String(data.get('balance')))!
          const account = { id: crypto.randomUUID(), name: String(data.get('name')).trim(), kind: String(data.get('kind')), cents }
          onChange({ ...holdings, accounts: [...accounts, account] })
        }}
        fields={
          <>
            <NameField placeholder="Ex.: banco ou carteira" />
            <label>
              Tipo
              <select name="kind">
                {accountKinds.map((kind) => <option key={kind}>{kind}</option>)}
              </select>
            </label>
            <MoneyField name="balance" label="Saldo atual" />
          </>
        }
      >
        {accounts.length === 0 ? (
          <Empty Icon={WalletBoldDuotoneIcon} text="Nenhuma conta cadastrada." />
        ) : (
          <ul className="tiles">
            {accounts.map((a) => (
              <li key={a.id} className="tile">
                <span>{a.kind}</span>
                <strong>{a.name}</strong>
                <b>{formatCents(a.cents)}</b>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Cartões de crédito"
        action="Adicionar cartão"
        onSave={(data) => {
          const card = {
            id: crypto.randomUUID(),
            name: String(data.get('name')).trim(),
            limitCents: parseCents(String(data.get('limit')))!,
            closingDay: Number(data.get('closing')),
            dueDay: Number(data.get('due')),
          }
          onChange({ ...holdings, cards: [...cards, card] })
        }}
        fields={
          <>
            <NameField placeholder="Ex.: nome do cartão" />
            <MoneyField name="limit" label="Limite" min={0} />
            <DayField name="closing" label="Dia do fechamento" />
            <DayField name="due" label="Dia do vencimento" />
          </>
        }
      >
        {cards.length === 0 ? (
          <Empty Icon={CardBoldDuotoneIcon} text="Nenhum cartão cadastrado." />
        ) : (
          <ul className="tiles">
            {cards.map((c) => (
              <li key={c.id} className="tile credit">
                <span>Limite</span>
                <strong>{c.name}</strong>
                <b>{formatCents(c.limitCents)}</b>
                <span>Fecha dia {c.closingDay} · Vence dia {c.dueDay}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  )
}
