/** Calendar dates are YYYY-MM-DD strings; "today" is the one in Brazil, the same the database uses. */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

const short = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
const monthYear = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
export const formatDay = (date: string) => short.format(new Date(date))
export const formatMonth = (date: string) => monthYear.format(new Date(date))

/** Same day n months later, or the last day of that month when it is shorter. */
export function addMonths(date: string, n: number) {
  const [y, m, d] = date.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10)
}
