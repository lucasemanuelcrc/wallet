import type { TargetBoldDuotoneIcon } from '@solar-icons/react'
import type { ReactNode } from 'react'

type Props = { Icon: typeof TargetBoldDuotoneIcon; tone: 'cyan' | 'blue' | 'yellow'; title: ReactNode; subtitle: string; children?: ReactNode }

/** A card's icon, name and action, so each one is told apart at a glance. */
export function CardHead({ Icon, tone, title, subtitle, children }: Props) {
  return (
    <div className={`card-head tone-${tone}`}>
      <span className="badge"><Icon size={24} aria-hidden="true" /></span>
      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      {children}
    </div>
  )
}
