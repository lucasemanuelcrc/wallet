import { TargetBoldDuotoneIcon, WalletBoldDuotoneIcon } from '@solar-icons/react'
import { formatCents, parseCents } from './money'
import { categories, type Plan } from './plan'
import { Empty, MoneyField, NameField, Section } from './ui'

type Props = { plan: Plan; onChange: (next: Plan) => void }

export function PlanningPage({ plan, onChange }: Props) {
  const { goals, limits } = plan

  return (
    <div className="planning">
      <header className="page-head">
        <h1>Planejamento</h1>
      </header>

      <Section
        title="Metas"
        action="Criar meta"
        onSave={(data) => {
          const goal = {
            id: crypto.randomUUID(),
            name: String(data.get('name')).trim(),
            targetCents: parseCents(String(data.get('target')))!,
            savedCents: parseCents(String(data.get('saved')))!,
          }
          onChange({ ...plan, goals: [...goals, goal] })
        }}
        fields={
          <>
            <NameField placeholder="Ex.: viagem, reserva" />
            <MoneyField name="target" label="Valor da meta" min={1} />
            <MoneyField name="saved" label="Já guardado" min={0} />
          </>
        }
      >
        {goals.length === 0 ? (
          <Empty Icon={TargetBoldDuotoneIcon} text="Nenhuma meta criada." />
        ) : (
          <ul className="tiles">
            {goals.map((g) => (
              <li key={g.id} className="tile">
                <strong>{g.name}</strong>
                <b>{formatCents(g.savedCents)}</b>
                <progress max={g.targetCents} value={g.savedCents} aria-label={`Progresso de ${g.name}`} />
                <span>de {formatCents(g.targetCents)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Limites por mês"
        action="Definir limite"
        onSave={(data) => {
          const limit = { category: String(data.get('category')), cents: parseCents(String(data.get('limit')))! }
          // one limit per category: saving again replaces it
          onChange({ ...plan, limits: [...limits.filter((l) => l.category !== limit.category), limit] })
        }}
        fields={
          <>
            <label>
              Categoria
              <select name="category">
                {categories.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <MoneyField name="limit" label="Limite mensal" min={1} />
          </>
        }
      >
        {limits.length === 0 ? (
          <Empty Icon={WalletBoldDuotoneIcon} text="Nenhum limite definido." />
        ) : (
          <ul className="tiles">
            {limits.map((l) => (
              <li key={l.category} className="tile">
                <strong>{l.category}</strong>
                <b>{formatCents(l.cents)}</b>
                <span>por mês</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  )
}
