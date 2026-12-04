import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

async function serviceModule(entry) {
  const result = await build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', define: { 'import.meta.env.VITE_API_URL': '"https://api.example.test"' } })
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`)
}

test('networks the site no longer offers (X/Twitter) are dropped from analytics', async () => {
  const analytics = await serviceModule('src/services/analytics.js')
  const originalFetch = globalThis.fetch, originalStorage = globalThis.localStorage
  const responses = {
    '/analytics/network-comparison': [{ id: 'youtube', name: 'YouTube' }, { id: 'twitter', name: 'X (Twitter)' }, { id: 'LinkedIn', name: 'LinkedIn' }],
    '/analytics/content-reach': [{ network: 'instagram', type: 'Reels' }, { network: 'twitter', type: 'Tweet' }],
    '/analytics/followers': { value: '10', breakdown: [{ network: 'tiktok' }, { network: 'twitter' }] },
  }
  try {
    globalThis.localStorage = { getItem: () => 'token' }
    globalThis.fetch = async (url) => {
      const key = Object.keys(responses).find(k => url.includes(k))
      return { ok: true, status: 200, json: async () => responses[key] }
    }
    assert.deepEqual((await analytics.getNetworkComparison()).map(r => r.id), ['youtube', 'LinkedIn'])
    assert.deepEqual((await analytics.getContentReach()).map(r => r.network), ['instagram'])
    assert.deepEqual((await analytics.getAudienceTotal()).breakdown.map(r => r.network), ['tiktok'])
  } finally { globalThis.fetch = originalFetch; globalThis.localStorage = originalStorage }
})
