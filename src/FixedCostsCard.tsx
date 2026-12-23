import { CalendarBoldDuotoneIcon } from '@solar-icons/react'
import { monthlyFixed } from './budget'
import { CardHead } from './CardHead'
import { categoryIcon } from './categoryIcons'
import { explain, type Recurring } from './data'
import { toast } from './feedback'
import { formatCents } from './money'
import { planningActions, type CardProps } from './planning'
import { Confirm, monthState, Skip } from './Recurring'
import { supabase } from './supabase'
import { cents, DayField, Empty, Menu, Modal, MoneyField, NameField, Select, text } from './ui'

const stateText = { paid: 'Confirmado neste mês · ', skipped: 'Pulado neste mês · ', paused: 'Pausado · ', due: '', upcoming: '' }

export function FixedCostsCard({ data, reload, onError }: CardProps) {
  const { recurring } = data
  const { save, remove } = planningActions(reload, onError)
  // where a fixed cost can be paid from, as [value, shown]; the value carries which kind it is
  const sources: [string, string][] = [
    ...data.accounts.map((a): [string, string] => [`account:${a.id}`, a.name]),
    ...data.cards.filter((c) => !c.archived_at).map((c): [string, string] => [`card:${c.id}`, `Cartão ${c.name}`]),
  ]
  const sourceOf = (r: Recurring) => (r.card_id ? `card:${r.card_id}` : `account:${r.account_id}`)

  const recurringForm = (item?: Recurring, trigger?: string) => (
    <Modal
      title={item ? 'Editar gasto fixo' : 'Novo gasto fixo'}
      trigger={item ? 'Editar' : trigger}
      className={item ? 'item' : 'button'}
      done="Gasto fixo salvo."
      onSave={(form, id) => {
        const [kind, source] = text(form, 'source').split(':')
        return save(supabase.from('recurring').upsert({
          id: item?.id ?? id, name: text(form, 'name'), cents: cents(form, 'amount'), category: text(form, 'category'),
          day: Number(text(form, 'day')), account_id: kind === 'account' ? source : null, card_id: kind === 'card' ? source : null,
        }))
      }}
    >
      <NameField placeholder="Ex.: aluguel, streaming…" value={item?.name} />
      <MoneyField name="amount" label="Valor por mês" min={1} value={item?.cents} />
      <Select name="category" label="Categoria" value={item?.category} options={data.categories.filter((c) => c !== 'Salário').map((c) => [c, c])} />
      <DayField name="day" label="Dia do mês" value={item?.day} />
      <Select name="source" label="Sai de" value={item && sourceOf(item)} options={sources} />
    </Modal>
  )

  const pause = async (item: Recurring) => {
    onError('')
    try {
      await save(supabase.from('recurring').update({ paused_at: item.paused_at ? null : new Date().toISOString() }).eq('id', item.id))
      toast(item.paused_at ? 'Gasto fixo retomado.' : 'Gasto fixo pausado.')
    } catch (e) {
      onError(explain(e))
    }
  }

  return (
    <section className="panel holdings wide">
      <CardHead Icon={CalendarBoldDuotoneIcon} tone="cyan" title="Assinaturas e gastos fixos" subtitle="O que volta todo mês">
        {recurring.length > 0 && recurringForm()}
      </CardHead>
      {recurring.length > 0 && (
        <p className="figure tone-cyan">
          <b>{formatCents(monthlyFixed(recurring))}</b>
          <span>por mês · {formatCents(monthlyFixed(recurring) * 12)} por ano</span>
        </p>
      )}
      {recurring.length === 0 ? (
        <Empty Icon={CalendarBoldDuotoneIcon} title="O que volta todo mês" text={sources.length ? 'Cadastre aluguel, assinaturas e outras contas fixas uma única vez.' : 'Crie uma conta em Contas e cartões para cadastrar seus gastos fixos.'}>
          {sources.length > 0 && recurringForm(undefined, 'Cadastrar o primeiro')}
        </Empty>
      ) : (
        <ul className="rows">
          {/* already ordered by day; the paused ones sink to the end */}
          {[...recurring].sort((x, y) => Number(!!x.paused_at) - Number(!!y.paused_at)).map((r) => {
            const Icon = categoryIcon(r.category)
            return (
            <li key={r.id} className={r.paused_at ? 'fixed-row paused' : 'fixed-row'}>
              <span className="cat"><Icon size={20} aria-hidden="true" /></span>
              <span className="what">
                <strong>{r.name}</strong>
                <small>dia {r.day} · {stateText[monthState(data, r)]}{sources.find(([value]) => value === sourceOf(r))?.[1] ?? 'Origem arquivada'} · {r.category}</small>
                {monthState(data, r) === 'due' && <Confirm item={r} reload={reload} trigger="Confirmar" />}
              </span>
              <b>{formatCents(r.cents)}</b>
              <Menu label={`Mais ações de ${r.name}`}>
                {monthState(data, r) === 'upcoming' && <Confirm item={r} reload={reload} trigger="Confirmar este mês" className="item" />}
                {(monthState(data, r) === 'due' || monthState(data, r) === 'upcoming') && <Skip item={r} reload={reload} />}
                {recurringForm(r)}
                <button type="button" className="item" onClick={() => void pause(r)}>{r.paused_at ? 'Retomar' : 'Pausar'}</button>
                <button type="button" className="item" onClick={() => void remove(`Excluir ${r.name}?`, 'Os lançamentos já feitos continuam como estão.', 'Gasto fixo excluído.', 'recurring', 'id', r.id)}>Excluir</button>
              </Menu>
            </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
