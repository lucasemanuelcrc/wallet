import assert from 'node:assert/strict'
import test from 'node:test'
import { changes } from '../src/versions.ts'

test('history shows only what changed, newest first', () => {
  const versions = [
    { at: '1', old_row: { cents: -5000, description: 'Mercado', other: 1 } },
    { at: '2', old_row: { cents: -4500, description: 'Mercado', other: 2 } },
    { at: '3', old_row: { cents: -4500, description: 'Feira', other: 3 } },
  ]
  assert.deepEqual(changes(versions, { cents: -4500, description: 'Feira', other: 4 }, ['cents', 'description']), [
    { at: '2', changed: [{ field: 'description', before: 'Mercado', after: 'Feira' }] },
    { at: '1', changed: [{ field: 'cents', before: -5000, after: -4500 }] },
  ])
})
