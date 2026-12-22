import assert from 'node:assert/strict'
import test from 'node:test'
import { goalPhrase, greeting, limitPhrase, limitTone } from '../src/voice.ts'

test('sentences follow the data', () => {
  assert.deepEqual([0, 5, 12, 18].map(greeting), ['Boa noite', 'Bom dia', 'Boa tarde', 'Boa noite'])
  assert.match(goalPhrase(120000, 500000), /^24% do caminho\. Faltam R\$\s3\.800,00\.$/)
  assert.equal(goalPhrase(500000, 500000), 'Meta alcançada.')
  assert.equal(limitPhrase(20000, 30000), 'Você usou 66% do limite.')
  assert.equal(limitPhrase(30000, 30000), 'Você chegou ao limite.')
  assert.equal(limitPhrase(24000, 30000), 'Perto do limite: você usou 80%.')
  assert.deepEqual([23999, 24000, 30000, 30001].map((spent) => limitTone(spent, 30000)), [undefined, 'near', 'near', 'over'])
  assert.equal(limitPhrase(-500, 30000), 'Nada gasto neste mês.')
  assert.match(limitPhrase(30001, 30000), /^Passou R\$\s0,01 do limite\.$/)
})
