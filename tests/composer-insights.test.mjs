import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

async function serviceModule(entry) {
  const result = await build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', define: { 'import.meta.env.VITE_API_URL': '"https://api.example.test"' } })
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`)
}

test('format insight comes from real reach and needs two formats to compare', async () => {
  const { buildContentTypeInsights } = await serviceModule('src/services/posts.js')
  const insights = buildContentTypeInsights([
    { network: 'instagram', type: 'Reels', reach: 600 },
    { network: 'instagram', type: 'CAROUSEL_ALBUM', reach: 300 },
    { network: 'instagram', type: 'Feed', reach: 100 },
    { network: 'tiktok', type: 'Vídeo', reach: 900 },   // só um formato: não compara
  ])
  assert.deepEqual(insights.instagram, { type: 'reel', label: 'Reels', share: 60 })
  assert.equal(insights.tiktok, undefined)
  assert.deepEqual(buildContentTypeInsights([]), {})
  assert.deepEqual(buildContentTypeInsights(null), {})
})

test('unknown format label still shows the insight without highlighting a pill', async () => {
  const { buildContentTypeInsights } = await serviceModule('src/services/posts.js')
  const insights = buildContentTypeInsights([
    { network: 'instagram', type: 'Live', reach: 50 },
    { network: 'instagram', type: 'Stories', reach: 20 },
  ])
  assert.deepEqual(insights.instagram, { type: null, label: 'Live', share: 71 })
})

test('best time slots use the real ranking for the chosen weekday only', async () => {
  const { buildBestTimeSlots } = await serviceModule('src/services/posts.js')
  const slotsFor = buildBestTimeSlots([
    { day: 'Sexta', short: 'Sex', hour: '12h–14h', engagement: 20 },
    { day: 'Sexta', short: 'Sex', hour: '18h–21h', engagement: 40 },
    { day: 'Sábado', short: 'Sáb', hour: '10h–12h', engagement: 35 },
  ])
  const monday = new Date(2026, 11, 7, 9, 0)
  const friday = new Date(2026, 11, 4)
  const saturday = new Date(2026, 11, 5)

  assert.deepEqual(slotsFor(friday, monday).map(s => s.label), ['18:00', '12:00'])
  assert.equal(slotsFor(friday, monday)[0].reason, '+40% engaj.')
  assert.deepEqual(slotsFor(saturday, monday).map(s => s.label), ['10:00'])
  assert.deepEqual(slotsFor(new Date(2026, 11, 7), monday), [])   // segunda sem dado

  const fridayAfternoon = new Date(2026, 11, 4, 15, 0)
  assert.deepEqual(slotsFor(friday, fridayAfternoon).map(s => s.label), ['18:00'])
})

test('no ranking means no suggested times', async () => {
  const { buildBestTimeSlots } = await serviceModule('src/services/posts.js')
  assert.deepEqual(buildBestTimeSlots([])(new Date()), [])
  assert.deepEqual(buildBestTimeSlots(null)(new Date()), [])
})
