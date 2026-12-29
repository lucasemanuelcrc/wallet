/** Calendar dates are YYYY-MM-DD strings; "today" is the one in Brazil, the same the database uses. */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

const short = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
const monthYear = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
export const formatDay = (date: string) => short.format(new Date(date))
export const formatMonth = (date: string) => monthYear.format(new Date(date))

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' })
/** "Hoje, 28" or "Sexta, 25": a day inside the month already on screen. */
export function dayLabel(date: string, now = today()) {
  const name = date === now ? 'hoje' : weekday.format(new Date(date)).replace('-feira', '')
  return `${name[0].toUpperCase()}${name.slice(1)}, ${Number(date.slice(8))}`
}

/** Same day n months later, or the last day of that month when it is shorter. */
export function addMonths(date: string, n: number) {
  const [y, m, d] = date.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10)
}
