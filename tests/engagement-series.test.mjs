import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseBucketDate, trimLeadingEmpty, allowedGranularities, formatTick, buildEngagementSeries,
} from '../src/utils/engagementSeries.js'

test('parses the date labels the backend sends', () => {
  assert.deepEqual(parseBucketDate('05/12/26'), new Date(2026, 11, 5))
  assert.deepEqual(parseBucketDate('05/12/2026'), new Date(2026, 11, 5))
  assert.deepEqual(parseBucketDate('2026-12-05'), new Date(2026, 11, 5))
  assert.deepEqual(parseBucketDate('12/26'), new Date(2026, 11, 1))
  assert.equal(parseBucketDate('Sem 49'), null)
})

test('"Geral" drops the years of empty buckets before the first activity', () => {
  const rows = [
    { date: '01/01/24', views: 0, likes: 0, comments: 0, followers: null },
    { date: '02/01/24', views: 0, likes: 0, comments: 0, followers: null },
    { date: '03/01/24', views: 5, likes: 0, comments: 0, followers: null },
    { date: '04/01/24', views: 0, likes: 0, comments: 0, followers: null },
  ]
  assert.deepEqual(trimLeadingEmpty(rows).map(r => r.date), ['03/01/24', '04/01/24'])
  assert.deepEqual(trimLeadingEmpty([{ views: 0, followers: null }]), [])
  // Seguidor coletado também conta como atividade
  assert.equal(trimLeadingEmpty([{ views: 0, followers: 10 }]).length, 1)
})

test('short periods keep the whole window (only "Geral" is trimmed)', () => {
  const rows = [{ date: '01/12/26', views: 0, followers: null }, { date: '02/12/26', views: 3, followers: null }]
  assert.equal(buildEngagementSeries(rows, { period: '7d', granularity: 'daily' }).length, 2)
  assert.equal(buildEngagementSeries(rows, { period: 'all', granularity: 'daily' }).length, 1)
})

test('granularities that make sense for each period', () => {
  assert.deepEqual(allowedGranularities('24h'), ['daily'])
  assert.deepEqual(allowedGranularities('7d'), ['daily'])
  assert.deepEqual(allowedGranularities('30d'), ['daily', 'weekly'])
  assert.deepEqual(allowedGranularities('all'), ['daily', 'weekly', 'monthly'])
})

test('axis labels follow the granularity and add the year only across years', () => {
  const d = new Date(2026, 11, 5)
  assert.equal(formatTick(d, 'daily'), '05 dez')
  assert.equal(formatTick(d, 'daily', true), '05 dez/26')
  assert.equal(formatTick(d, 'monthly'), 'dez/26')
  const series = buildEngagementSeries(
    [{ date: '30/12/25', views: 1 }, { date: '02/01/26', views: 1 }],
    { period: 'all', granularity: 'daily' },
  )
  assert.deepEqual(series.map(s => s.tick), ['30 dez/25', '02 jan/26'])
  assert.equal(series[0].fullDate, '30 de dezembro de 2025')
})
