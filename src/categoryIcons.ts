import {
  Bag4BoldDuotoneIcon, BusBoldDuotoneIcon, CartLarge2BoldDuotoneIcon, PawBoldDuotoneIcon, RepeatBoldDuotoneIcon, SuitcaseBoldDuotoneIcon, ChefHatBoldDuotoneIcon, GamepadBoldDuotoneIcon, HeartPulseBoldDuotoneIcon,
  Home2BoldDuotoneIcon, MoneyBagBoldDuotoneIcon, SquareAcademicCapBoldDuotoneIcon, WidgetBoldDuotoneIcon,
} from '@solar-icons/react'

const icons: Record<string, typeof WidgetBoldDuotoneIcon> = {
  Alimentação: ChefHatBoldDuotoneIcon,
  Moradia: Home2BoldDuotoneIcon,
  Transporte: BusBoldDuotoneIcon,
  Saúde: HeartPulseBoldDuotoneIcon,
  Lazer: GamepadBoldDuotoneIcon,
  Educação: SquareAcademicCapBoldDuotoneIcon,
  Assinaturas: RepeatBoldDuotoneIcon,
  Compras: Bag4BoldDuotoneIcon,
  Mercado: CartLarge2BoldDuotoneIcon,
  Salário: MoneyBagBoldDuotoneIcon,
  Pets: PawBoldDuotoneIcon,
  Viagem: SuitcaseBoldDuotoneIcon,
}

/** "Outros", the ones people create and anything unknown share the plain one. */
export const categoryIcon = (category: string) => icons[category] ?? WidgetBoldDuotoneIcon
