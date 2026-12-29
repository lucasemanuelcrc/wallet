import { AddCircleBoldIcon, CalendarBoldDuotoneIcon } from '@solar-icons/react'
import { dueDate, yearlyFixed } from './budget'
import { CardHead } from './CardHead'
import { categoryIcon } from './categoryIcons'
import { explain, type Recurring } from './data'
import { today } from './dates'
import { toast } from './feedback'
import { formatCents } from './money'
import { planningActions, type CardProps } from './planning'
import { Confirm, monthState, Skip } from './Recurring'
import { supabase } from './supabase'
import type { ReactNode } from 'react'
import { CategoryField, cents, DayField, Empty, Menu, Modal, MoneyField, NameField, Select, text } from './ui'

const months = Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2000, i)))
// "0" is every month: a required select cannot submit an empty value
const repeats: [string, string][] = [['0', 'Todo mês'], ...months.map((m, i): [string, string] => [String(i + 1), `Todo ano em ${m}`])]
const whenCharged = (r: Recurring) => (r.yearly_month ? `todo ano em ${r.day} de ${months[r.yearly_month - 1]}` : `dia ${r.day}`)

export function FixedCostsCard({ data, reload, onError }: CardProps) {
  const { recurring } = data
  const { save, remove } = planningActions(reload, onError)
  // where a fixed cost can be paid from, as [value, shown]; the value carries which kind it is
  const sources: [string, string][] = [
    ...data.accounts.map((a): [string, string] => [`account:${a.id}`, a.name]),
    ...data.cards.filter((c) => !c.archived_at).map((c): [string, string] => [`card:${c.id}`, `Cartão ${c.name}`]),
  ]
  const sourceOf = (r: Recurring) => (r.card_id ? `card:${r.card_id}` : `account:${r.account_id}`)
  const yearly = yearlyFixed(recurring)

  const recurringForm = (item?: Recurring, trigger?: ReactNode, className = 'button') => (
    <Modal
      title={item ? 'Editar gasto fixo' : 'Novo gasto fixo'}
      trigger={item ? 'Editar' : trigger}
      className={item ? 'item' : className}
      done="Gasto fixo salvo."
      onSave={(form, id) => {
        const [kind, source] = text(form, 'source').split(':')
        return save(supabase.from('recurring').upsert({
          id: item?.id ?? id, name: text(form, 'name'), cents: cents(form, 'amount'), category: text(form, 'category'),
          day: Number(text(form, 'day')), yearly_month: Number(text(form, 'repeat')) || null, account_id: kind === 'account' ? source : null, card_id: kind === 'card' ? source : null,
        }))
      }}
    >
      <NameField placeholder="Ex.: aluguel, streaming…" value={item?.name} />
      <MoneyField name="amount" label="Valor da cobrança" min={1} value={item?.cents} big />
      <CategoryField categories={data.categories.filter((c) => c !== 'Salário')} value={item?.category} />
      <div className="pair-fields">
        <Select name="repeat" label="Repete" value={String(item?.yearly_month ?? 0)} options={repeats} />
        <DayField name="day" label="Dia do mês" value={item?.day} />
      </div>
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

  /** Where this month stands, as a label; while it waits, the label is the way to confirm. */
  const stateOf = (r: Recurring) => {
    const state = monthState(data, r)
    if (state === 'due') return <Confirm item={r} data={data} reload={reload} trigger="A confirmar" className="chip warn" />
    if (state === 'paid') return <span className="chip ok">Pago</span>
    if (state === 'skipped') return <span className="chip">Pulado</span>
    if (state === 'paused') return <span className="chip">Pausado</span>
    if (state === 'later') return <span className="chip">Em {months[r.yearly_month! - 1]}</span>
    const days = (Date.parse(dueDate(r.day, today())) - Date.parse(today())) / 86_400_000
    return <span className="chip">{days === 1 ? 'Amanhã' : `Em ${days} dias`}</span>
  }

  return (
    <section className="panel tab-fixed">
      <CardHead Icon={CalendarBoldDuotoneIcon} title="Gastos fixos" subtitle="O que se repete" />
      {recurring.length > 0 && (
        <p className="figure">
          <b>{formatCents(Math.round(yearly / 12))}</b>
          {/* yearly charges are spread over the twelve months */}
          <span>por mês{recurring.some((r) => r.yearly_month) && ' em média'} · {formatCents(yearly)} por ano</span>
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
            <li key={r.id} className={r.paused_at ? 'row paused' : 'row'}>
              <span className="ic round gray"><Icon size={18} aria-hidden="true" /></span>
              <span className="t">
                {r.name}
                <small>{whenCharged(r)} · {sources.find(([value]) => value === sourceOf(r))?.[1] ?? 'Origem arquivada'}</small>
              </span>
              <span className="end">
                <strong>{formatCents(r.cents)}</strong>
                {stateOf(r)}
              </span>
              <Menu label={`Mais ações de ${r.name}`}>
                {monthState(data, r) === 'upcoming' && <Confirm item={r} data={data} reload={reload} trigger="Confirmar este mês" className="item" />}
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
      {recurring.length > 0 && recurringForm(undefined, <><AddCircleBoldIcon size={18} aria-hidden="true" />Novo gasto fixo</>, 'button secondary add')}
    </section>
  )
}
