import assert from 'node:assert/strict'
import test from 'node:test'
import { goalPhrase, greeting, limitPhrase } from '../src/voice.ts'

test('sentences follow the data', () => {
  assert.deepEqual([0, 5, 12, 18].map(greeting), ['Boa noite', 'Bom dia', 'Boa tarde', 'Boa noite'])
  assert.match(goalPhrase(120000, 500000), /^Faltam R\$\s3\.800,00\.$/)
  assert.equal(goalPhrase(500000, 500000), 'Meta alcançada.')
  assert.equal(limitPhrase(20000, 30000), 'Você usou 66% do limite.')
  assert.equal(limitPhrase(30000, 30000), 'Você usou 100% do limite.')
  assert.equal(limitPhrase(-500, 30000), 'Nada gasto neste mês.')
  assert.match(limitPhrase(30001, 30000), /^Passou R\$\s0,01 do limite\.$/)
})
