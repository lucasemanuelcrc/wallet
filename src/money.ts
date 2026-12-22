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
