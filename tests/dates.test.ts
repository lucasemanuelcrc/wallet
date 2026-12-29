import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dayLabel } from '../src/dates.ts'
import { signed } from '../src/money.ts'

test('a day is named by today or by the weekday', () => {
  assert.equal(dayLabel('2026-12-28', '2026-12-28'), 'Hoje, 28')
  assert.equal(dayLabel('2026-12-25', '2026-12-28'), 'Sexta, 25')
  assert.equal(dayLabel('2026-12-05', '2026-12-28'), 'Sábado, 5')
})

test('a signed value says where the money went', () => {
  assert.equal(signed(4200).replace(/\s/g, ' '), '+ R$ 42,00')
  assert.equal(signed(-980).replace(/\s/g, ' '), '− R$ 9,80')
  assert.equal(signed(0).replace(/\s/g, ' '), 'R$ 0,00')
})
