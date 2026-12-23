import { TargetBoldDuotoneIcon } from '@solar-icons/react'
import { useState } from 'react'
import { CardHead } from './CardHead'
import type { Goal } from './data'
import { formatCents } from './money'
import { planningActions, SHOWN, type CardProps } from './planning'
import { supabase } from './supabase'
import { cents, Empty, Menu, Modal, MoneyField, NameField, text } from './ui'
import { goalPhrase } from './voice'

export function GoalsCard({ data, reload, onError }: CardProps) {
  const { goals } = data
  const { save, remove } = planningActions(reload, onError)
  const [allGoals, setAllGoals] = useState(false)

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
      <NameField placeholder="Ex.: viagem, reserva…" value={goal?.name} />
      <MoneyField name="target" label="Valor da meta" min={1} value={goal?.target_cents} />
      <MoneyField name="saved" label="Já guardado" min={0} value={goal?.saved_cents} />
    </Modal>
  )

  return (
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
  )
}
