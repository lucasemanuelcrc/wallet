import { CalendarBoldDuotoneIcon, TargetBoldDuotoneIcon, WalletBoldDuotoneIcon } from '@solar-icons/react'
import { useState } from 'react'
import { monthlyFixed } from './budget'
import { CardHead } from './CardHead'
import { categoryIcon } from './categoryIcons'
import { categories, explain, type Data, type Goal, type Recurring } from './data'
import { today } from './dates'
import { lines } from './lines'
import { formatCents } from './money'
import { MonthBudget } from './MonthBudget'
import { Confirm, monthState, Skip } from './Recurring'
import { supabase } from './supabase'
import { ask, toast } from './feedback'
import { cents, DayField, Empty, Menu, Modal, MoneyField, NameField, Select, text } from './ui'
import { goalPhrase, limitPhrase, limitTone } from './voice'

/** Goals and limits shown before "Ver todas", so the two cards stay alike. */
const SHOWN = 3

type Props = { data: Data; reload: () => Promise<unknown> }

export function PlanningPage({ data, reload }: Props) {
  const { goals, limits, recurring } = data
  // where a fixed cost can be paid from, as [value, shown]; the value carries which kind it is
  const sources: [string, string][] = [
    ...data.accounts.map((a): [string, string] => [`account:${a.id}`, a.name]),
    ...data.cards.filter((c) => !c.archived_at).map((c): [string, string] => [`card:${c.id}`, `Cartão ${c.name}`]),
  ]
  const sourceOf = (r: Recurring) => (r.card_id ? `card:${r.card_id}` : `account:${r.account_id}`)
  const [error, setError] = useState('')
  const [allGoals, setAllGoals] = useState(false)
  const [allLimits, setAllLimits] = useState(false)
  const month = lines(data).filter((t) => t.date.startsWith(today().slice(0, 7)) && !t.neutral && (t.cents < 0 || t.refund))
  const spent = (category: string) => 0 - month.filter((t) => t.category === category).reduce((sum, t) => sum + t.cents, 0) // 0 - x: a negated zero prints as "-R$ 0,00"

  const save = async (request: PromiseLike<{ error: { message: string } | null }>) => {
    const { error: failure } = await request
    if (failure) throw new Error(failure.message)
    await reload()
  }
  const remove = async (title: string, warning: string, done: string, table: string, column: string, value: string) => {
    if (!(await ask(title, warning, 'Excluir'))) return
    setError('')
    try {
      await save(supabase.from(table).delete().eq(column, value))
      toast(done)
    } catch (e) {
      setError(explain(e))
    }
  }

  const limitModal = (trigger?: string) => (
    <Modal
      title="Definir limite"
      className="button secondary"
      done="Limite salvo."
      trigger={trigger}
      onSave={(form) => save(supabase.from('category_limits').upsert(
        { category: text(form, 'category'), cents: cents(form, 'limit') }, { onConflict: 'user_id,category' },
      ))}
    >
      <Select name="category" label="Categoria" options={categories.filter((c) => c !== 'Salário').map((c) => [c, c])} />
      <MoneyField name="limit" label="Limite mensal" min={1} />
    </Modal>
  )

  const goalForm = (goal?: Goal, trigger?: string) => (
    <Modal
      title={goal ? 'Editar meta' : 'Criar meta'}
      trigger={goal ? 'Editar' : trigger}
      className={goal ? 'item' : 'button'}
      done="Meta salva."
      onSave={(form, id) => save(supabase.from('goals').upsert({
        id: goal?.id ?? id, name: text(form, 'name'), target_cents: cents(form, 'target'), saved_cents: cents(form, 'saved'),
      }))}
    >
      <NameField placeholder="Ex.: viagem, reserva" value={goal?.name} />
      <MoneyField name="target" label="Valor da meta" min={1} value={goal?.target_cents} />
      <MoneyField name="saved" label="Já guardado" min={0} value={goal?.saved_cents} />
    </Modal>
  )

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
      <NameField placeholder="Ex.: aluguel, streaming" value={item?.name} />
      <MoneyField name="amount" label="Valor por mês" min={1} value={item?.cents} />
      <Select name="category" label="Categoria" value={item?.category} options={categories.filter((c) => c !== 'Salário').map((c) => [c, c])} />
      <DayField name="day" label="Dia do mês" value={item?.day} />
      <Select name="source" label="Sai de" value={item && sourceOf(item)} options={sources} />
    </Modal>
  )

  const pause = async (item: Recurring) => {
    setError('')
    try {
      await save(supabase.from('recurring').update({ paused_at: item.paused_at ? null : new Date().toISOString() }).eq('id', item.id))
      toast(item.paused_at ? 'Gasto fixo retomado.' : 'Gasto fixo pausado.')
    } catch (e) {
      setError(explain(e))
    }
  }

  const stateText = { paid: 'Confirmado neste mês · ', skipped: 'Pulado neste mês · ', paused: 'Pausado · ', due: '', upcoming: '' }

  return (
    <div className="planning">
      <header className="page-head">
        <h1>Planejamento</h1>
      </header>
      {error && <p className="panel notice error" role="alert">{error}</p>}

      <div className="with-side">
      <aside className="side first">
        <MonthBudget data={data} reload={reload} title="Orçamento do mês" />
      </aside>

      <div className="columns">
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
                    {monthState(data, r) === 'due' && <Confirm item={r} reload={reload} trigger="A confirmar" />}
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

        <section className="panel holdings plan-card">
          <CardHead Icon={TargetBoldDuotoneIcon} tone="blue" title="Metas" subtitle="O que você está juntando">
            {goals.length > 0 && goalForm()}
          </CardHead>
          {goals.length > 0 && (
            <p className="figure tone-blue">
              <b>{formatCents(goals.reduce((sum, g) => sum + g.saved_cents, 0))}</b>
              <span>guardados</span>
            </p>
          )}
          {goals.length === 0 ? (
            <Empty Icon={TargetBoldDuotoneIcon} title="Um objetivo de cada vez" text="Crie sua primeira meta e acompanhe o progresso sem pressa.">
              {goalForm(undefined, 'Criar primeira meta')}
            </Empty>
          ) : (
            <ul className="rows">
              {(allGoals ? goals : goals.slice(0, SHOWN)).map((g) => (
                <li key={g.id} className="bar-row">
                  <strong>{g.name}</strong>
                  <Menu label={`Mais ações de ${g.name}`}>
                    {goalForm(g)}
                    <button type="button" className="item" onClick={() => void remove(`Excluir a meta ${g.name}?`, 'A meta e o valor guardado nela saem do planejamento.', 'Meta excluída.', 'goals', 'id', g.id)}>Excluir</button>
                  </Menu>
                  <progress className={g.saved_cents >= g.target_cents ? 'done' : undefined} max={g.target_cents} value={g.saved_cents} aria-label={`Progresso de ${g.name}`} />
                  <small>{formatCents(g.saved_cents)} de {formatCents(g.target_cents)} · {goalPhrase(g.saved_cents, g.target_cents)}</small>
                </li>
              ))}
            </ul>
          )}
          {goals.length > SHOWN && (
            <button type="button" className="link see-all" onClick={() => setAllGoals(!allGoals)}>{allGoals ? 'Ver menos' : `Ver todas (${goals.length})`}</button>
          )}
        </section>

        <section className="panel holdings plan-card">
          <CardHead Icon={WalletBoldDuotoneIcon} tone="yellow" title="Limites por mês" subtitle="Teto por categoria">
            {limits.length > 0 && limitModal()}
          </CardHead>
          {limits.length > 0 && (
            <p className="figure tone-yellow">
              <b>{formatCents(limits.reduce((sum, l) => sum + spent(l.category), 0))}</b>
              <span>gastos de {formatCents(limits.reduce((sum, l) => sum + l.cents, 0))}</span>
            </p>
          )}
          {limits.length === 0 ? (
            <Empty Icon={WalletBoldDuotoneIcon} title="Gastos no seu ritmo" text="Escolha quanto quer gastar numa categoria e veja quanto ainda cabe no mês.">
              {limitModal('Definir primeiro limite')}
            </Empty>
          ) : (
            <ul className="rows">
              {(allLimits ? limits : limits.slice(0, SHOWN)).map((l) => {
                const Icon = categoryIcon(l.category)
                return (
                <li key={l.category} className="bar-row">
                  <strong><Icon size={18} className="tone-yellow" aria-hidden="true" /> {l.category}</strong>
                  <Menu label={`Mais ações do limite de ${l.category}`}>
                    <button type="button" className="item" onClick={() => void remove(`Excluir o limite de ${l.category}?`, 'Os lançamentos continuam como estão.', 'Limite excluído.', 'category_limits', 'category', l.category)}>Excluir</button>
                  </Menu>
                  <progress className={limitTone(spent(l.category), l.cents)} max={l.cents} value={Math.max(spent(l.category), 0)} aria-label={`Gasto em ${l.category}`} />
                  <small>
                    {formatCents(spent(l.category))} de {formatCents(l.cents)} · <span className={limitTone(spent(l.category), l.cents)}>{limitPhrase(spent(l.category), l.cents)}</span>
                  </small>
                </li>
                )
              })}
            </ul>
          )}
          {limits.length > SHOWN && (
            <button type="button" className="link see-all" onClick={() => setAllLimits(!allLimits)}>{allLimits ? 'Ver menos' : `Ver todos (${limits.length})`}</button>
          )}
        </section>
      </div>
      </div>
    </div>
  )
}
