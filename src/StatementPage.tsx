import { AddCircleBoldIcon, AltArrowLeftBoldIcon, AltArrowRightBoldIcon, BillListBoldDuotoneIcon, MagnifierBoldDuotoneIcon, TransferHorizontalBoldIcon } from '@solar-icons/react'
import { useMemo } from 'react'
import { useParam } from './address'
import { categoryIcon } from './categoryIcons'
import type { Data } from './data'
import { addMonths, dayLabel, formatMonth, today } from './dates'
import { EntryDetails } from './EntryDetails'
import { lines, type Line } from './lines'
import { formatCents, signed } from './money'
import { NewEntry } from './NewEntry'
import { PurchaseDetails } from './PurchaseDetails'
import { Categories } from './SidePanels'
import { statement, type Kind } from './statement'
import { Empty } from './ui'

const kinds: [Kind, string][] = [['all', 'Tudo'], ['in', 'Entradas'], ['out', 'Saídas']]

type Props = { data: Data; reload: () => Promise<unknown> }

/** One line: what it was, where from, how much, and the way into its details. */
function Entry({ line, data, reload }: Props & { line: Line }) {
  const Icon = line.neutral ? TransferHorizontalBoldIcon : categoryIcon(line.category ?? 'Outros')
  const notes = [line.canceled ? 'cancelada' : '', line.date > today() ? 'previsto' : ''].filter(Boolean)
  return (
    <li className="row">
      <span className={line.cents > 0 && !line.neutral ? 'ic round' : 'ic round gray'}><Icon size={18} aria-hidden="true" /></span>
      <span className="t">
        {line.description}
        <small>
          {[line.source, ...notes].join(' · ')}
          {line.category && <span className="only-phone"> · {line.category}</span>}
        </small>
      </span>
      {line.category && <span className="chip">{line.category}</span>}
      <span className={line.cents > 0 ? 'v in' : 'v'}>{signed(line.cents)}</span>
      {line.entry ? (
        <EntryDetails entry={line.entry} data={data} reload={reload} />
      ) : line.card!.purchase_id ? (
        <PurchaseDetails purchaseId={line.card!.purchase_id} data={data} reload={reload} />
      ) : (
        <a className="open" aria-label={`Ver a fatura de ${line.description}`} href={`#/fatura/${data.invoices.find((i) => i.id === line.card!.invoice_id)?.card_id}`}>›</a>
      )}
    </li>
  )
}

export function StatementPage({ data, reload }: Props) {
  const [month, setMonth] = useParam('mes', `${today().slice(0, 7)}-01`, (v) => /^\d{4}-(0[1-9]|1[0-2])-01$/.test(v))
  const [kindParam, setKind] = useParam('tipo', 'all', (v) => kinds.some(([value]) => value === v))
  const kind = kindParam as Kind
  const [query, setQuery] = useParam('busca', '')
  const all = useMemo(() => lines(data), [data]) // typing in the search must not rebuild it
  const { income, expense, balance, days } = statement(all, month.slice(0, 7), kind, query)
  const monthUsed = all.some((t) => t.date.startsWith(month.slice(0, 7)))
  const found = days.reduce((sum, [, items]) => sum + items.length, 0)
  const showAll = () => {
    setKind('all')
    setQuery('')
  }

  return (
    <>
      <header className="page-head">
        <h1>Extrato</h1>
        <div className="month">
          <button type="button" onClick={() => setMonth(addMonths(month, -1))} aria-label="Mês anterior">
            <AltArrowLeftBoldIcon size={16} aria-hidden="true" />
          </button>
          <span aria-live="polite">{formatMonth(month)}</span>
          <button type="button" onClick={() => setMonth(addMonths(month, 1))} aria-label="Próximo mês">
            <AltArrowRightBoldIcon size={16} aria-hidden="true" />
          </button>
        </div>
        {monthUsed && (
          <div className="right wide-only">
            <NewEntry data={data} reload={reload} trigger={<><AddCircleBoldIcon size={18} aria-hidden="true" />Novo lançamento</>} />
          </div>
        )}
      </header>

      <div className="split-page">
        <div className="main-col">
          <dl className="panel strip">
            <div><dt>Entradas</dt><dd className="in">{formatCents(income)}</dd></div>
            <div><dt>Saídas</dt><dd>{formatCents(expense)}</dd></div>
            <div><dt>Resultado</dt><dd>{balance < 0 ? signed(balance) : formatCents(balance)}</dd></div>
          </dl>

          <section className="panel ledger" aria-label="Lançamentos">
            <div className="tools">
              <div className="segments" role="group" aria-label="Tipo de lançamento">
                {kinds.map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}>{label}</button>
                ))}
              </div>
              <label className="search">
                <MagnifierBoldDuotoneIcon size={18} aria-hidden="true" />
                <input type="search" name="busca" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar lançamento" aria-label="Buscar lançamento" />
              </label>
            </div>
            {query && found > 0 && (
              <p className="results" role="status">
                {found === 1 ? '1 resultado' : `${found} resultados`} para “{query}” · <button type="button" className="link" onClick={showAll}>Limpar filtros</button>
              </p>
            )}

            {days.length === 0 ? (
              data.accounts.length === 0 ? (
                <Empty Icon={BillListBoldDuotoneIcon} title="Seu extrato começa numa conta" text="Adicione uma conta para lançar o primeiro gasto ou recebimento.">
                  <a className="button" href="#/contas">Adicionar conta</a>
                </Empty>
              ) : monthUsed ? (
                <Empty Icon={BillListBoldDuotoneIcon} title="Nada por este filtro" text="Tente outra palavra ou veja todos os lançamentos do mês.">
                  <button type="button" className="button" onClick={showAll}>Ver o mês inteiro</button>
                </Empty>
              ) : (
                <Empty Icon={BillListBoldDuotoneIcon} title="Mês sem lançamentos" text="Quando algo entrar ou sair neste mês, aparece aqui.">
                  <NewEntry data={data} reload={reload} trigger="Fazer um lançamento" />
                </Empty>
              )
            ) : (
              days.map(([day, items]) => {
                const total = items.reduce((sum, t) => sum + (t.neutral ? 0 : t.cents), 0)
                return (
                  <div key={day} className="day">
                    <h2 className="day-head"><b>{dayLabel(day)}</b><span>{signed(total)}</span></h2>
                    <ul className="rows">
                      {items.map((t) => <Entry key={t.id} line={t} data={data} reload={reload} />)}
                    </ul>
                  </div>
                )
              })
            )}
          </section>
        </div>
        <Categories lines={all} month={month} />
      </div>
    </>
  )
}
