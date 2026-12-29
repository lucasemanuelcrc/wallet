import { BillListBoldDuotoneIcon, CardBoldDuotoneIcon, HomeSmileBoldDuotoneIcon, TargetBoldDuotoneIcon } from '@solar-icons/react'

/** `short` is what fits in the tab bar of a phone. */
export const pages = [
  { path: '', label: 'Início', short: 'Início', Icon: HomeSmileBoldDuotoneIcon },
  { path: 'extrato', label: 'Extrato', short: 'Extrato', Icon: BillListBoldDuotoneIcon },
  { path: 'contas', label: 'Contas e cartões', short: 'Cartões', Icon: CardBoldDuotoneIcon },
  { path: 'planejamento', label: 'Planejamento', short: 'Plano', Icon: TargetBoldDuotoneIcon },
] as const
