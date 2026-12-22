export const categories = ['Alimentação', 'Moradia', 'Transporte', 'Saúde', 'Lazer', 'Educação', 'Outros'] as const
export type Goal = { id: string; name: string; targetCents: number; savedCents: number }
export type Limit = { category: string; cents: number }
export type Plan = { goals: Goal[]; limits: Limit[] }
