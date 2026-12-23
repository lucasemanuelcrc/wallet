import assert from 'node:assert/strict'
import test from 'node:test'
import { strength } from '../src/password.ts'

test('password strength grows with length and variety', () => {
  const levels = ['abc12!', 'abcdefghij', 'aaaaaaaa1111', 'casaazul42', 'casa-azul-42!'].map((p) => strength(p).level)
  assert.deepEqual(levels, [0, 1, 1, 2, 3])
})
