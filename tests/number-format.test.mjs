import test from 'node:test'
import assert from 'node:assert/strict'
import { formatNumber, formatSigned } from '../src/utils/number.js'
import { build } from 'esbuild'

async function jsxModule(entry) {
  const result = await build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' } })
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`)
}

test('numbers are shown exact with Brazilian thousand separators', () => {
  assert.equal(formatNumber(107329), '107.329')
  assert.equal(formatNumber(5412), '5.412')
  assert.equal(formatNumber(999), '999')
  assert.equal(formatNumber(1234567), '1.234.567')
  assert.equal(formatNumber('841'), '841')
  assert.equal(formatNumber(null), '—')
  assert.equal(formatNumber('abc'), '—')
})

test('signed numbers keep the exact value', () => {
  assert.equal(formatSigned(1234), '+1.234')
  assert.equal(formatSigned(-56), '−56')
  assert.equal(formatSigned(0), '0')
})

test('the counting animation reads the exact format as a whole number', async () => {
  const { parse } = await jsxModule('src/components/AnimatedNumber/AnimatedNumber.jsx')
  const p = parse('107.329')
  assert.equal(p.num, 107329)
  assert.equal(p.style, 'ptbr')
})
