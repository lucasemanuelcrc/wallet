import { formatCents } from './money.ts'

/** The sentences the screens build from the person's own data: facts, without praise or blame. */
export const greeting = (hour: number) => (hour < 5 ? 'Boa noite' : hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite')

export const goalPhrase = (saved: number, target: number) =>
  saved >= target ? 'Meta alcançada.' : `Faltam ${formatCents(target - saved)}.`

export function limitPhrase(spent: number, limit: number) {
  if (spent <= 0) return 'Nada gasto neste mês.'
  if (spent > limit) return `Passou ${formatCents(spent - limit)} do limite.`
  return `Você usou ${Math.floor((spent / limit) * 100)}% do limite.`
}
