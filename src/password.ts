/** A gentle hint, not a rule: Supabase is what accepts or refuses the password. */
export function strength(password: string): { level: 0 | 1 | 2 | 3; label: string } {
  if (password.length < 8) return { level: 0, label: 'Curta demais' }
  const kinds = [/\p{L}/u, /\d/, /[^\p{L}\d]/u].filter((r) => r.test(password)).length
  // few different characters stay weak however long it is
  if (kinds === 1 || new Set(password).size < 5) return { level: 1, label: 'Fraca' }
  return password.length >= 12 && kinds === 3 ? { level: 3, label: 'Forte' } : { level: 2, label: 'Boa' }
}
