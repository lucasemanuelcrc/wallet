import assert from 'node:assert/strict'
import test from 'node:test'
import { statement, type Transaction } from '../src/statement.ts'

const tx = (id: string, date: string, description: string, cents: number): Transaction => ({ id, date, description, cents })
const data = [
  tx('1', '2026-12-01', 'Salário', 500000),
  tx('2', '2026-12-10', 'Café', -10),
  tx('3', '2026-12-10', 'Mercado', -20),
  tx('4', '2026-11-30', 'Outro mês', -999),
]

test('totals only the chosen month, in exact cents', () => {
  const s = statement(data, '2026-12', 'all', '')
  assert.deepEqual([s.income, s.expense, s.balance], [500000, 30, 499970])
  assert.deepEqual(s.days.map(([day, items]) => [day, items.length]), [['2026-12-10', 2], ['2026-12-01', 1]])
})

test('filters by kind and by text ignoring accents and case', () => {
  assert.equal(statement(data, '2026-12', 'in', '').expense, 0)
  assert.equal(statement(data, '2026-12', 'all', 'CAFE').expense, 10)
})

test('payments and transfers are neutral; refunds lower expenses', () => {
  const s = statement(
    [
      tx('1', '2026-12-01', 'Compra', -1000),
      { ...tx('2', '2026-12-02', 'Pagamento de fatura', -1000), neutral: true },
      { ...tx('3', '2026-12-03', 'Estorno', 300), refund: true },
    ],
    '2026-12', 'all', '',
  )
  assert.deepEqual([s.income, s.expense, s.balance], [0, 700, -700])
})
