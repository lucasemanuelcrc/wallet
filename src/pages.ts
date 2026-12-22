import { BillListBoldDuotoneIcon, CardBoldDuotoneIcon, HomeSmileBoldDuotoneIcon, TargetBoldDuotoneIcon } from '@solar-icons/react'

export const pages = [
  { path: '', label: 'Início', Icon: HomeSmileBoldDuotoneIcon, tone: 'blue', hint: '' },
  { path: 'extrato', label: 'Extrato', Icon: BillListBoldDuotoneIcon, tone: 'cyan', hint: 'Entradas e saídas' },
  { path: 'contas', label: 'Contas e cartões', Icon: CardBoldDuotoneIcon, tone: 'yellow', hint: 'Onde seu dinheiro está' },
  { path: 'planejamento', label: 'Planejamento', Icon: TargetBoldDuotoneIcon, tone: 'blue', hint: 'Metas e limites' },
] as const
