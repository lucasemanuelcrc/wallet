export const accountKinds = ['Conta corrente', 'Poupança', 'Dinheiro'] as const
export type Account = { id: string; name: string; kind: string; cents: number }
export type CreditCard = { id: string; name: string; limitCents: number; closingDay: number; dueDay: number }
export type Holdings = { accounts: Account[]; cards: CreditCard[] }
