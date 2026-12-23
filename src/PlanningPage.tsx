import { useState } from 'react'
import type { Data } from './data'
import { FixedCostsCard } from './FixedCostsCard'
import { GoalsCard } from './GoalsCard'
import { LimitsCard } from './LimitsCard'
import { MonthBudget } from './MonthBudget'

type Props = { data: Data; reload: () => Promise<unknown> }

export function PlanningPage({ data, reload }: Props) {
  const [error, setError] = useState('')
  const card = { data, reload, onError: setError }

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
        <FixedCostsCard {...card} />
        <GoalsCard {...card} />
        <LimitsCard {...card} />
      </div>
      </div>
    </div>
  )
}
