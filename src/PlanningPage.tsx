import { TargetBoldDuotoneIcon, WalletBoldDuotoneIcon } from '@solar-icons/react'
import { useState } from 'react'
import { categories, explain, type Data, type Goal } from './data'
import { today } from './dates'
import { lines } from './lines'
import { formatCents } from './money'
import { supabase } from './supabase'
import { cents, Empty, Modal, MoneyField, NameField, Select, text } from './ui'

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
  const remove = (name: string, table: string, column: string, value: string) => {
    if (!window.confirm(`Excluir ${name}?`)) return
    setError('')
    save(supabase.from(table).delete().eq(column, value)).catch((e) => setError(explain(e)))
  }

  const goalForm = (goal?: Goal) => (
    <Modal
      title={goal ? 'Editar meta' : 'Criar meta'}
      trigger={goal ? 'Editar' : undefined}
      className={goal ? 'link' : 'button'}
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

      <section className="panel holdings">
        <div className="holdings-head">
          <h2>Metas</h2>
          {goalForm()}
        </div>
        {goals.length === 0 ? (
          <Empty Icon={TargetBoldDuotoneIcon} text="Nenhuma meta criada." />
        ) : (
          <ul className="tiles">
            {goals.map((g) => (
              <li key={g.id} className="tile">
                <strong>{g.name}</strong>
                <b>{formatCents(g.saved_cents)}</b>
                <progress max={g.target_cents} value={g.saved_cents} aria-label={`Progresso de ${g.name}`} />
                <span>de {formatCents(g.target_cents)}</span>
                <div className="actions">
                  {goalForm(g)}
                  <button type="button" className="link" onClick={() => remove(g.name, 'goals', 'id', g.id)}>Excluir</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel holdings">
        <div className="holdings-head">
          <h2>Limites por mês</h2>
          <Modal
            title="Definir limite"
            onSave={(form) => save(supabase.from('category_limits').upsert(
              { category: text(form, 'category'), cents: cents(form, 'limit') }, { onConflict: 'user_id,category' },
            ))}
          >
            <Select name="category" label="Categoria" options={categories.filter((c) => c !== 'Salário').map((c) => [c, c])} />
            <MoneyField name="limit" label="Limite mensal" min={1} />
          </Modal>
        </div>
        {limits.length === 0 ? (
          <Empty Icon={WalletBoldDuotoneIcon} text="Nenhum limite definido." />
        ) : (
          <ul className="tiles">
            {limits.map((l) => (
              <li key={l.category} className="tile">
                <strong>{l.category}</strong>
                <b>{formatCents(spent(l.category))}</b>
                <progress max={l.cents} value={Math.max(spent(l.category), 0)} aria-label={`Gasto em ${l.category}`} />
                <span>de {formatCents(l.cents)} neste mês</span>
                {spent(l.category) > l.cents && <span className="warning">Limite ultrapassado</span>}
                <button type="button" className="link" onClick={() => remove(`o limite de ${l.category}`, 'category_limits', 'category', l.category)}>Excluir</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
