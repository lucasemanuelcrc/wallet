import {
  BusBoldDuotoneIcon, ChefHatBoldDuotoneIcon, GamepadBoldDuotoneIcon, HeartPulseBoldDuotoneIcon,
  Home2BoldDuotoneIcon, SquareAcademicCapBoldDuotoneIcon, WidgetBoldDuotoneIcon,
} from '@solar-icons/react'

const icons: Record<string, typeof WidgetBoldDuotoneIcon> = {
  Alimentação: ChefHatBoldDuotoneIcon,
  Moradia: Home2BoldDuotoneIcon,
  Transporte: BusBoldDuotoneIcon,
  Saúde: HeartPulseBoldDuotoneIcon,
  Lazer: GamepadBoldDuotoneIcon,
  Educação: SquareAcademicCapBoldDuotoneIcon,
}

/** "Outros" and anything unknown share the plain one. */
export const categoryIcon = (category: string) => icons[category] ?? WidgetBoldDuotoneIcon
