import { AddCircleBoldIcon, TargetBoldDuotoneIcon } from '@solar-icons/react'
import { useState, type ReactNode } from 'react'
import { CardHead } from './CardHead'
import type { Goal } from './data'
import { formatCents } from './money'
import { planningActions, SHOWN, type CardProps } from './planning'
import { supabase } from './supabase'
import { cents, Empty, Live, Menu, Modal, MoneyField, NameField, text } from './ui'
import { goalPhrase } from './voice'

export function GoalsCard({ data, reload, onError }: CardProps) {
  const { goals } = data
  const { save, remove } = planningActions(reload, onError)
  const [allGoals, setAllGoals] = useState(false)

  const goalForm = (goal?: Goal, trigger?: ReactNode, className = 'button') => (
    <Modal
      title={goal ? 'Editar meta' : 'Criar meta'}
      submit={goal ? 'Salvar' : 'Criar meta'}
      trigger={goal ? 'Editar' : trigger}
      className={goal ? 'item' : className}
      done="Meta salva."
      onSave={(form, id) => save(supabase.from('goals').upsert({
        id: goal?.id ?? id, name: text(form, 'name'), target_cents: cents(form, 'target'), saved_cents: cents(form, 'saved'),
      }))}
    >
      <NameField placeholder="Ex.: viagem, reserva…" value={goal?.name} />
      <MoneyField name="target" label="Valor da meta" min={1} value={goal?.target_cents} big />
      <MoneyField name="saved" label="Já guardado" min={0} value={goal?.saved_cents} />
      <Live>
        {(form) => {
          const target = cents(form, 'target')
          const saved = cents(form, 'saved')
          return target > 0 && (
            <div className="ahead">
              <strong>{saved >= target ? 'Meta alcançada' : `Faltam ${formatCents(target - saved)}`}</strong>
              <progress max={target} value={saved} aria-hidden="true" />
            </div>
          )
        }}
      </Live>
    </Modal>
  )

  return (
    <section className="panel tab-goals">
      <CardHead Icon={TargetBoldDuotoneIcon} tone="blue" title="Metas" subtitle="O que você está juntando" />
      {goals.length > 0 && (
        <p className="figure">
          <b>{formatCents(goals.reduce((sum, g) => sum + g.saved_cents, 0))}</b>
          <span>guardados</span>
        </p>
      )}
      {goals.length === 0 ? (
        <Empty Icon={TargetBoldDuotoneIcon} title="Um objetivo de cada vez" text="Crie sua primeira meta e acompanhe o progresso sem pressa.">
          {goalForm(undefined, 'Criar primeira meta')}
        </Empty>
      ) : (
        <ul>
          {(allGoals ? goals : goals.slice(0, SHOWN)).map((g) => (
            <li key={g.id} className="limit">
              <strong>{g.name}</strong>
              <b>{Math.floor((g.saved_cents / g.target_cents) * 100)}%</b>
              <Menu label={`Mais ações de ${g.name}`}>
                {goalForm(g)}
                <button type="button" className="item" onClick={() => void remove(`Excluir a meta ${g.name}?`, 'A meta e o valor guardado nela saem do planejamento.', 'Meta excluída.', 'goals', 'id', g.id)}>Excluir</button>
              </Menu>
              <progress max={g.target_cents} value={g.saved_cents} aria-label={`Progresso de ${g.name}`} />
              <small>{formatCents(g.saved_cents)} de {formatCents(g.target_cents)} · {goalPhrase(g.saved_cents, g.target_cents)}</small>
            </li>
          ))}
        </ul>
      )}
      {goals.length > SHOWN && (
        <button type="button" className="link see-all" onClick={() => setAllGoals(!allGoals)}>{allGoals ? 'Ver menos' : `Ver todas (${goals.length})`}</button>
      )}
      {goals.length > 0 && goalForm(undefined, <><AddCircleBoldIcon size={18} aria-hidden="true" />Criar meta</>, 'button secondary add')}
    </section>
  )
}
