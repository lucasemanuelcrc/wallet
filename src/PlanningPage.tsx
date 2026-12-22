import { TargetBoldDuotoneIcon, WalletBoldDuotoneIcon } from '@solar-icons/react'
import { useState } from 'react'
import { categories, explain, type Data, type Goal } from './data'
import { today } from './dates'
import { lines } from './lines'
import { formatCents } from './money'
import { MonthBudget } from './MonthBudget'
import { supabase } from './supabase'
import { ask, toast } from './feedback'
import { cents, Empty, Menu, Modal, MoneyField, NameField, Select, text } from './ui'
import { goalPhrase, limitPhrase, limitTone } from './voice'

type Props = { data: Data; reload: () => Promise<unknown> }

export function PlanningPage({ data, reload }: Props) {
  const { goals, limits } = data
  const [error, setError] = useState('')
  const month = lines(data).filter((t) => t.date.startsWith(today().slice(0, 7)) && !t.neutral && (t.cents < 0 || t.refund))
  const spent = (category: string) => -month.filter((t) => t.category === category).reduce((sum, t) => sum + t.cents, 0)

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
        <section className="panel holdings">
          <div className="holdings-head">
            <h2>Metas</h2>
            {goals.length > 0 && goalForm()}
          </div>
          {goals.length === 0 ? (
            <Empty Icon={TargetBoldDuotoneIcon} title="Um objetivo de cada vez" text="Crie sua primeira meta e acompanhe o progresso sem pressa.">
              {goalForm(undefined, 'Criar primeira meta')}
            </Empty>
          ) : (
            <ul className="tiles">
              {goals.map((g) => (
                <li key={g.id} className="tile">
                  <strong>{g.name}</strong>
                  <b>{formatCents(g.saved_cents)}</b>
                  <progress className={g.saved_cents >= g.target_cents ? 'done' : undefined} max={g.target_cents} value={g.saved_cents} aria-label={`Progresso de ${g.name}`} />
                  <span>de {formatCents(g.target_cents)}</span>
                  <span>{goalPhrase(g.saved_cents, g.target_cents)}</span>
                  <Menu label={`Mais ações de ${g.name}`}>
                    {goalForm(g)}
                    <button type="button" className="item" onClick={() => void remove(`Excluir a meta ${g.name}?`, 'A meta e o valor guardado nela saem do planejamento.', 'Meta excluída.', 'goals', 'id', g.id)}>Excluir</button>
                  </Menu>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel holdings">
          <div className="holdings-head">
            <h2>Limites por mês</h2>
            {limits.length > 0 && limitModal()}
          </div>
          {limits.length === 0 ? (
            <Empty Icon={WalletBoldDuotoneIcon} title="Gastos no seu ritmo" text="Escolha quanto quer gastar numa categoria e veja quanto ainda cabe no mês.">
              {limitModal('Definir primeiro limite')}
            </Empty>
          ) : (
            <ul className="tiles">
              {limits.map((l) => (
                <li key={l.category} className="tile">
                  <strong>{l.category}</strong>
                  <b>{formatCents(spent(l.category))}</b>
                  <progress className={limitTone(spent(l.category), l.cents)} max={l.cents} value={Math.max(spent(l.category), 0)} aria-label={`Gasto em ${l.category}`} />
                  <span>de {formatCents(l.cents)} neste mês</span>
                  <span className={limitTone(spent(l.category), l.cents)}>{limitPhrase(spent(l.category), l.cents)}</span>
                  <Menu label={`Mais ações do limite de ${l.category}`}>
                    <button type="button" className="item" onClick={() => void remove(`Excluir o limite de ${l.category}?`, 'Os lançamentos continuam como estão.', 'Limite excluído.', 'category_limits', 'category', l.category)}>Excluir</button>
                  </Menu>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      </div>
    </div>
  )
}
