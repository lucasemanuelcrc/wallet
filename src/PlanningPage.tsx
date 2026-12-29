import { useState } from 'react'
import { useParam } from './address'
import type { Data } from './data'
import { FixedCostsCard } from './FixedCostsCard'
import { GoalsCard } from './GoalsCard'
import { LimitsCard } from './LimitsCard'
import { MonthBudget } from './MonthBudget'

type Props = { data: Data; reload: () => Promise<unknown> }

const tabs = [['fixed', 'Gastos fixos'], ['limits', 'Limites'], ['goals', 'Metas']]

export function PlanningPage({ data, reload }: Props) {
  const [error, setError] = useState('')
  const [tab, setTab] = useParam('aba', 'fixed', (v) => tabs.some(([value]) => value === v))
  const card = { data, reload, onError: setError }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Planejamento</h1>
          <p className="wide-only">O que já está comprometido e o que você quer juntar</p>
        </div>
      </header>
      {error && <p className="panel notice error" role="alert">{error}</p>}

      <MonthBudget data={data} reload={reload} band />

      {/* on a phone the three columns take turns */}
      <div className="segments plan-tabs" role="group" aria-label="O que ver">
        {tabs.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)}>{label}</button>
        ))}
      </div>
      <div className="plan-cols" data-tab={tab}>
        <FixedCostsCard {...card} />
        <LimitsCard {...card} />
        <GoalsCard {...card} />
      </div>
    </>
  )
}
