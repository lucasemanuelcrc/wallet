import { AddCircleBoldIcon, WalletBoldDuotoneIcon } from '@solar-icons/react'
import { useState, type ReactNode } from 'react'
import { CardHead } from './CardHead'
import { categoryIcon } from './categoryIcons'
import { today } from './dates'
import { lines } from './lines'
import { formatCents } from './money'
import { planningActions, SHOWN, type CardProps } from './planning'
import { supabase } from './supabase'
import { CategoryField, cents, Empty, Menu, Modal, MoneyField, text } from './ui'
import { limitPhrase, limitTone } from './voice'

export function LimitsCard({ data, reload, onError }: CardProps) {
  const { limits } = data
  const { save, remove } = planningActions(reload, onError)
  const [allLimits, setAllLimits] = useState(false)
  const month = lines(data).filter((t) => t.date.startsWith(today().slice(0, 7)) && !t.neutral && (t.cents < 0 || t.refund))
  const spent = (category: string) => 0 - month.filter((t) => t.category === category).reduce((sum, t) => sum + t.cents, 0) // 0 - x: a negated zero prints as "-R$ 0,00"

  const limitModal = (trigger?: ReactNode, className = 'button') => (
    <Modal
      title="Definir limite"
      className={className}
      done="Limite salvo."
      trigger={trigger}
      onSave={(form) => save(supabase.from('category_limits').upsert(
        { category: text(form, 'category'), cents: cents(form, 'limit') }, { onConflict: 'user_id,category' },
      ))}
    >
      <MoneyField name="limit" label="Limite mensal" min={1} big />
      <CategoryField categories={data.categories.filter((c) => c !== 'Salário')} />
    </Modal>
  )

  return (
    <section className="panel tab-limits">
      <CardHead Icon={WalletBoldDuotoneIcon} tone="amber" title="Limites do mês" subtitle="Teto por categoria" />
      {limits.length > 0 && (
        <p className="figure">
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
            <li key={l.category} className="limit">
              <strong><Icon size={18} aria-hidden="true" />{l.category}</strong>
              <b>{formatCents(spent(l.category))}</b>
              <Menu label={`Mais ações do limite de ${l.category}`}>
                <button type="button" className="item" onClick={() => void remove(`Excluir o limite de ${l.category}?`, 'Os lançamentos continuam como estão.', 'Limite excluído.', 'category_limits', 'category', l.category)}>Excluir</button>
              </Menu>
              <progress className={limitTone(spent(l.category), l.cents)} max={l.cents} value={Math.max(spent(l.category), 0)} aria-label={`Gasto em ${l.category}`} />
              <small>
                de {formatCents(l.cents)} · <span className={limitTone(spent(l.category), l.cents)}>{limitPhrase(spent(l.category), l.cents)}</span>
              </small>
            </li>
            )
          })}
        </ul>
      )}
      {limits.length > SHOWN && (
        <button type="button" className="link see-all" onClick={() => setAllLimits(!allLimits)}>{allLimits ? 'Ver menos' : `Ver todos (${limits.length})`}</button>
      )}
      {limits.length > 0 && limitModal(<><AddCircleBoldIcon size={18} aria-hidden="true" />Definir limite</>, 'button secondary add')}
    </section>
  )
}
