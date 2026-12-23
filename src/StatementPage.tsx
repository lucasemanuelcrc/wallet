import { AltArrowLeftBoldIcon, AltArrowRightBoldIcon, BillListBoldDuotoneIcon, MagnifierBoldDuotoneIcon } from '@solar-icons/react'
import { useMemo, useState } from 'react'
import { useParam } from './address'
import { call, explain, type Data } from './data'
import { EditEntry } from './EditEntry'
import { History } from './History'
import { addMonths, formatMonth, today } from './dates'
import { lines, type Line } from './lines'
import { formatCents } from './money'
import { NewEntry } from './NewEntry'
import { PurchaseDetails } from './PurchaseDetails'
import { Categories } from './SidePanels'
import { statement, type Kind } from './statement'
import { ask, toast } from './feedback'
import { Empty, Menu } from './ui'

const dayName = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const kinds: [Kind, string][] = [['all', 'Tudo'], ['in', 'Entradas'], ['out', 'Saídas']]

type Props = { data: Data; reload: () => Promise<unknown> }

export function StatementPage({ data, reload }: Props) {
  const [month, setMonth] = useParam('mes', `${today().slice(0, 7)}-01`, (v) => /^\d{4}-(0[1-9]|1[0-2])-01$/.test(v))
  const [kindParam, setKind] = useParam('tipo', 'all', (v) => kinds.some(([value]) => value === v))
  const kind = kindParam as Kind
  const [query, setQuery] = useParam('busca', '')
  const [error, setError] = useState('')
  const all = useMemo(() => lines(data), [data]) // typing in the search must not rebuild it
  const { income, expense, balance, days } = statement(all, month.slice(0, 7), kind, query)
  const monthUsed = all.some((t) => t.date.startsWith(month.slice(0, 7)))

  const remove = async (line: Line) => {
    if (!(await ask('Excluir este lançamento?', `“${line.description}” sai do extrato e o saldo é recalculado.`, 'Excluir'))) return
    setError('')
    try {
      await call('delete_account_entry', { p_id: line.id })
      await reload()
      toast('Lançamento excluído.')
    } catch (e) {
      setError(explain(e))
    }
  }

  return (
    <>
      <header className="page-head">
        <h1>Extrato</h1>
        <div className="month">
          <button type="button" onClick={() => setMonth(addMonths(month, -1))} aria-label="Mês anterior">
            <AltArrowLeftBoldIcon size={18} aria-hidden="true" />
          </button>
          <span aria-live="polite">{formatMonth(month)}</span>
          <button type="button" onClick={() => setMonth(addMonths(month, 1))} aria-label="Próximo mês">
            <AltArrowRightBoldIcon size={18} aria-hidden="true" />
          </button>
        </div>
        {monthUsed && <NewEntry data={data} reload={reload} />}
      </header>
      {error && <p className="panel notice error" role="alert">{error}</p>}

      <div className="with-side">
      <div>
      <dl className="panel totals">
        <div><dt>Entradas</dt><dd className="cyan">{formatCents(income)}</dd></div>
        <div><dt>Saídas</dt><dd className="yellow">{formatCents(expense)}</dd></div>
        <div><dt>Resultado</dt><dd>{formatCents(balance)}</dd></div>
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
            <input type="search" name="busca" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar lançamento…" aria-label="Buscar lançamento" />
          </label>
        </div>

        {days.length === 0 ? (
          data.accounts.length === 0 ? (
            <Empty Icon={BillListBoldDuotoneIcon} title="Seu extrato começa numa conta" text="Adicione uma conta para lançar o primeiro gasto ou recebimento.">
              <a className="button" href="#/contas">Adicionar conta</a>
            </Empty>
          ) : monthUsed ? (
            <Empty Icon={BillListBoldDuotoneIcon} title="Nada por este filtro" text="Tente outra palavra ou veja todos os lançamentos do mês.">
              <button type="button" className="button" onClick={() => { setKind('all'); setQuery('') }}>Ver o mês inteiro</button>
            </Empty>
          ) : (
            <Empty Icon={BillListBoldDuotoneIcon} title="Mês sem lançamentos" text="Quando algo entrar ou sair neste mês, aparece aqui.">
              <NewEntry data={data} reload={reload} trigger="Fazer um lançamento" />
            </Empty>
          )
        ) : (
          days.map(([day, items]) => (
            <div key={day} className="day">
              <h2>{dayName.format(new Date(day))}</h2>
              <ul>
                {items.map((t) => (
                  <li key={t.id}>
                    <span>
                      {t.description}
                      <small>{[t.source, t.category, t.canceled ? 'cancelada' : '', t.date > today() ? 'previsto' : ''].filter(Boolean).join(' · ')}</small>
                    </span>
                    <span className="actions">
                      <strong className={t.cents > 0 ? 'cyan' : undefined}>{formatCents(t.cents)}</strong>
                      {t.entry ? (
                        <Menu label={`Mais ações de ${t.description}`}>
                          {t.entry.kind !== 'invoice_payment' && (
                            <>
                              <EditEntry entry={t.entry} data={data} reload={reload} />
                              <History table="account_entries" current={t.entry} data={data} className="item" />
                            </>
                          )}
                          <button type="button" className="item" onClick={() => void remove(t)}>Excluir</button>
                        </Menu>
                      ) : t.card!.purchase_id ? (
                        <PurchaseDetails purchaseId={t.card!.purchase_id} data={data} reload={reload} />
                      ) : (
                        <a className="link" href={`#/fatura/${data.invoices.find((i) => i.id === t.card!.invoice_id)?.card_id}`}>Fatura</a>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
      </div>
      <aside className="side">
        <Categories lines={all} month={month} />
      </aside>
      </div>
    </>
  )
}
