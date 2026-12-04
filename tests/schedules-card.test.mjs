import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

async function bundle(entry) {
  const result = await build({
    entryPoints: [entry], bundle: true, write: false, format: 'esm', jsx: 'automatic',
    define: { 'import.meta.env.VITE_API_URL': '"https://api.example.test"', 'process.env.NODE_ENV': '"production"' },
  })
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`)
}

const post = (id, status, extra = {}) => ({
  id, status, title: `Post ${id}`, networks: ['tiktok'], scheduledFor: '2026-12-10T18:00:00', ...extra,
})

test('only posts that went through scheduling are listed, most recently scheduled first', async () => {
  const { pickLastScheduled } = await bundle('src/services/posts.js')
  const list = pickLastScheduled([
    post('draft', 'draft', { createdAt: '2026-12-04T10:00:00Z' }),
    post('pending', 'pending', { createdAt: '2026-12-04T10:00:00Z' }),
    post('old', 'published', { createdAt: '2026-11-01T10:00:00Z', publishedAt: '2026-11-02T10:00:00Z' }),
    // aprovado ontem, embora criado há muito tempo: conta a aprovação
    post('approved', 'scheduled', { createdAt: '2026-10-01T10:00:00Z', reviewedAt: '2026-12-03T10:00:00Z' }),
    post('new', 'scheduled', { createdAt: '2026-12-04T09:00:00Z' }),
    post('failed', 'failed', { createdAt: '2026-12-02T09:00:00Z' }),
  ])
  assert.deepEqual(list.map(p => p.id), ['new', 'approved', 'failed', 'old'])
  assert.equal(list[3].publishAt, '2026-11-02T10:00:00Z')  // publicado mostra quando saiu
  assert.equal(list[0].publishAt, '2026-12-10T18:00:00')   // agendado mostra quando sai
})

test('caps at five and survives missing dates and titles', async () => {
  const { pickLastScheduled } = await bundle('src/services/posts.js')
  const many = Array.from({ length: 8 }, (_, i) => post(`p${i}`, 'scheduled', { createdAt: `2026-12-0${i + 1}T00:00:00Z` }))
  assert.equal(pickLastScheduled(many).length, 5)
  assert.equal(pickLastScheduled(many)[0].id, 'p7')
  const [p] = pickLastScheduled([{ id: 'x', status: 'scheduled', scheduledFor: '2026-12-10T18:00:00', content: 'Só conteúdo' }])
  assert.equal(p.title, 'Só conteúdo')
  assert.deepEqual(p.networks, ['instagram'])
  assert.deepEqual(pickLastScheduled(null), [])
})

test('"agendado há" reads naturally', async () => {
  const { timeAgo } = await bundle('src/pages/Dashboard/Home/components/SchedulesCard.jsx')
  const now = new Date('2026-12-04T12:00:00Z')
  assert.equal(timeAgo('2026-12-04T11:59:40Z', now), 'agora')
  assert.equal(timeAgo('2026-12-04T11:15:00Z', now), 'há 45 min')
  assert.equal(timeAgo('2026-12-04T07:00:00Z', now), 'há 5 h')
  assert.equal(timeAgo('2026-12-03T10:00:00Z', now), 'há 1 dia')
  assert.equal(timeAgo('2026-11-30T10:00:00Z', now), 'há 4 dias')
  assert.equal(timeAgo('nada', now), '')
})

test('"Próximos" lists only scheduled posts, soonest first', async () => {
  const { pickUpcoming } = await bundle('src/services/posts.js')
  const list = pickUpcoming([
    post('later', 'scheduled', { scheduledFor: '2026-12-20T10:00:00' }),
    post('soon', 'scheduled', { scheduledFor: '2026-12-05T09:00:00' }),
    post('done', 'published', { scheduledFor: '2026-12-01T09:00:00' }),
    post('draft', 'draft', { scheduledFor: '2026-12-06T09:00:00' }),
    post('nodate', 'scheduled', { scheduledFor: null }),
  ])
  assert.deepEqual(list.map(p => p.id), ['soon', 'later'])
})

test('countdown reads in calendar days and flags late posts', async () => {
  const { countdown } = await bundle('src/pages/Dashboard/Home/components/SchedulesCard.jsx')
  const now = new Date(2026, 11, 4, 22, 0)
  assert.equal(countdown(new Date(2026, 11, 4, 23, 30).toISOString(), now), 'Hoje')
  assert.equal(countdown(new Date(2026, 11, 5, 0, 30).toISOString(), now), 'Amanhã')
  assert.equal(countdown(new Date(2026, 11, 8, 9, 0).toISOString(), now), 'em 4 dias')
  assert.equal(countdown(new Date(2026, 11, 4, 21, 0).toISOString(), now), 'Atrasado')
})
