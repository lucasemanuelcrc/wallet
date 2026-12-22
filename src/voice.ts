import { formatCents } from './money.ts'

/** The sentences the screens build from the person's own data: facts, without praise or blame. */
export const greeting = (hour: number) => (hour < 5 ? 'Boa noite' : hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite')

export const goalPhrase = (saved: number, target: number) =>
  saved >= target ? 'Meta alcançada.' : `${Math.floor((saved / target) * 100)}% do caminho. Faltam ${formatCents(target - saved)}.`

/** A limit asks for attention from 80% on; the colour always comes with the sentence below. */
export const limitTone = (spent: number, limit: number) => (spent > limit ? 'over' : spent >= limit * 0.8 ? 'near' : undefined)

export function limitPhrase(spent: number, limit: number) {
  if (spent <= 0) return 'Nada gasto neste mês.'
  if (spent > limit) return `Passou ${formatCents(spent - limit)} do limite.`
  if (spent === limit) return 'Você chegou ao limite.'
  const used = Math.floor((spent / limit) * 100)
  return used >= 80 ? `Perto do limite: você usou ${used}%.` : `Você usou ${used}% do limite.`
}
