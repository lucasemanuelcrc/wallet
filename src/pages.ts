import { BillListBoldDuotoneIcon, CardBoldDuotoneIcon, HomeSmileBoldDuotoneIcon, TargetBoldDuotoneIcon } from '@solar-icons/react'

export const pages = [
  { path: '', label: 'Início', Icon: HomeSmileBoldDuotoneIcon, tone: 'blue' },
  { path: 'extrato', label: 'Extrato', Icon: BillListBoldDuotoneIcon, tone: 'cyan' },
  { path: 'contas', label: 'Contas e cartões', Icon: CardBoldDuotoneIcon, tone: 'yellow' },
  { path: 'planejamento', label: 'Planejamento', Icon: TargetBoldDuotoneIcon, tone: 'blue' },
] as const
