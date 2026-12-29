const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** Money is always an integer number of cents. */
export const formatCents = (cents: number) => brl.format(cents / 100)

/** Reads "1.234,56" (optionally "R$" and a minus sign) into cents; null when it is not an unambiguous amount. */
export function parseCents(text: string): number | null {
  const match = /^(-?)(\d{1,3}(?:\.\d{3}){0,3}|\d{1,12})(?:,(\d{1,2}))?$/.exec(text.replace(/R\$|\s/g, ''))
  if (!match) return null
  const [, sign, units, decimals = ''] = match
  const cents = Number(units.replaceAll('.', '')) * 100 + Number(decimals.padEnd(2, '0'))
  return sign && cents ? -cents : cents
}

/** With the direction written: "+ R$ 1,00" comes in, "− R$ 1,00" goes out. */
export const signed = (cents: number) => `${cents > 0 ? '+ ' : cents < 0 ? '− ' : ''}${formatCents(Math.abs(cents))}`

const amount = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 })

/** Typing fills from the cents up: "1" is 0,01 and then "2" makes it 0,12. A minus sign anywhere keeps it negative. */
export function maskMoney(text: string, deleting = false) {
  const sign = text.includes('-') ? '-' : ''
  const digits = text.replace(/\D/g, '').slice(0, 13)
  if (!digits || (deleting && Number(digits) === 0)) return sign
  return sign + amount.format(Number(digits) / 100)
}
