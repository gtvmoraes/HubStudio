import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeUsername, validateUsername, usernameBase, suggestUsername } from '../src/utils/username.js'

test('generated username follows the name with a counter', () => {
  assert.equal(suggestUsername('Osvaldo Cruz'), 'osvaldo_cruz0')
  assert.equal(suggestUsername('Osvaldo Cruz', 1), 'osvaldo_cruz1')
  assert.equal(usernameBase('  João  da Conceição '), 'joao_da_conceicao')
  assert.equal(usernameBase('Ana-Maria O\'Neil'), 'anamaria_oneil')
  assert.equal(usernameBase(''), 'usuario')
  assert.ok(suggestUsername('Pedro de Alcântara Francisco Antônio João Carlos', 99).length <= 30)
})

test('typed usernames are cleaned as the person types', () => {
  assert.equal(normalizeUsername('@Breno Dantas'), 'breno_dantas')
  assert.equal(normalizeUsername('josé.silva!'), 'jose.silva')
})

test('username validation', () => {
  assert.equal(validateUsername('osvaldo_cruz0'), '')
  assert.match(validateUsername(''), /Escolha/)
  assert.match(validateUsername('ab'), /pelo menos/)
  assert.match(validateUsername('a'.repeat(31)), /no máximo/)
  assert.match(validateUsername('_breno'), /comece/)
  assert.match(validateUsername('bre__no'), /repetidos/)
})
