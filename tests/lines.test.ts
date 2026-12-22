import assert from 'node:assert/strict'
import test from 'node:test'
import type { CardEntry, Data } from '../src/data.ts'
import { lines } from '../src/lines.ts'

const entry = (id: string, kind: string, installment: number | null, cents: number, occurred_on: string): CardEntry => ({
  id, kind, installment, cents, occurred_on, invoice_id: 'i', purchase_id: 'p', late: false,
  description: kind === 'refund' ? 'Cancelamento: TV' : 'TV',
})

test('a cancelled purchase is given back month by month', () => {
  const data = {
    accounts: [], cards: [], invoices: [], accountEntries: [], goals: [], limits: [],
    purchases: [{ id: 'p', installments: 3, canceled_at: '2026-12-22', category: null }],
    cardEntries: [
      entry('1', 'purchase', 1, 20000, '2026-12-01'),
      entry('2', 'purchase', 2, 20000, '2026-12-01'),
      entry('3', 'purchase', 3, 20000, '2026-12-01'),
      entry('r', 'refund', null, -20000, '2026-12-22'),
      entry('s', 'refund', null, -40000, '2026-12-22'),
    ],
  } as unknown as Data
  const net = new Map<string, number>()
  for (const t of lines(data)) net.set(t.date.slice(0, 7), (net.get(t.date.slice(0, 7)) ?? 0) + t.cents)
  assert.deepEqual([...net].sort(), [['2026-12', 0], ['2027-01', 0], ['2027-02', 0]])
})
