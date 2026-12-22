import assert from 'node:assert/strict'
import test from 'node:test'
import { maskMoney, parseCents } from '../src/money.ts'

test('reads Brazilian amounts into exact cents', () => {
  const cases = { '0': 0, '10,5': 1050, '0,29': 29, '1.234,56': 123456, 'R$ 1234,56': 123456, '-50': -5000, '-0': 0 }
  for (const [text, cents] of Object.entries(cases)) assert.equal(parseCents(text), cents, text)
})

test('rejects ambiguous or invalid amounts', () => {
  for (const text of ['', '1234.56', '1,234', '12.34,00', 'abc', '--1', '1e3']) assert.equal(parseCents(text), null, text)
})

test('typing fills the amount from right to left', () => {
  let text = ''
  const typed = ['1', '2', '3', '4', '5', '6'].map((key) => (text = maskMoney(text + key)))
  assert.deepEqual(typed, ['0,01', '0,12', '1,23', '12,34', '123,45', '1.234,56'])
  assert.equal(parseCents(text), 123456)
  assert.equal(maskMoney('1.234,5', true), '123,45')
  assert.equal(maskMoney('0,0', true), '')
  assert.equal(maskMoney('-'), '-')
  assert.equal(parseCents(maskMoney('-500')), -500)
})
