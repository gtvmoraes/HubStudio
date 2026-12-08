import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseBucketDate, parseBucketParts, resolveDates, trimLeadingEmpty, allowedGranularities, formatTick, buildEngagementSeries,
} from '../src/utils/engagementSeries.js'

test('Geral preserves a measured zero and keeps gaps after it', () => {
  const rows = [
    { date: '01/12', likesChange: null, followersChange: null },
    { date: '02/12', likesChange: 0, followersChange: null },
    { date: '03/12', likesChange: null, followersChange: null },
  ]

  assert.deepEqual(trimLeadingEmpty(rows), rows.slice(1))
  assert.deepEqual(trimLeadingEmpty([{ viewsChange: 0 }]), [{ viewsChange: 0 }])
})

test('parses the date labels the backend sends', () => {
  assert.deepEqual(parseBucketDate('05/12/26'), new Date(2026, 11, 5))
  assert.deepEqual(parseBucketDate('05/12/2026'), new Date(2026, 11, 5))
  assert.deepEqual(parseBucketDate('2026-12-05'), new Date(2026, 11, 5))
  assert.deepEqual(parseBucketDate('12/26', 'monthly'), new Date(2026, 11, 1))
  assert.deepEqual(parseBucketDate('dez/26', 'monthly'), new Date(2026, 11, 1))
  assert.equal(parseBucketDate('Sem 49'), null)
})

test('"dd/MM" without a year is day/month, never month/year (bug: 01/08 became Jan 2008)', () => {
  assert.deepEqual(parseBucketParts('01/08', 'daily'), { y: null, m: 7, d: 1 })
  assert.deepEqual(parseBucketParts('25/10', 'weekly'), { y: null, m: 9, d: 25 })
})

test('missing years are filled backwards from today, crossing the new year', () => {
  const now = new Date(2026, 11, 4, 12)
  const dates = resolveDates(['28/12', '30/12', '02/01', '04/12'].map(l => parseBucketParts(l, 'daily')), now)
  // série termina em 04/12 deste ano; 02/01 é deste ano; 30/12 e 28/12 do ano anterior
  assert.deepEqual(dates, [new Date(2025, 11, 28), new Date(2025, 11, 30), new Date(2026, 0, 2), new Date(2026, 11, 4)])
  // último ponto no futuro cai pro ano anterior
  assert.deepEqual(resolveDates([parseBucketParts('25/12', 'daily')], now), [new Date(2025, 11, 25)])
})

test('the chart from the bug report now shows real recent dates', () => {
  const now = new Date(2026, 11, 4, 12)
  const rows = ['01/08', '01/09', '01/10', '01/11', '01/12'].map(date => ({ date, views: 10 }))
  const series = buildEngagementSeries(rows, { period: '30d', granularity: 'daily', now })
  assert.deepEqual(series.map(s => s.tick), ['01 ago', '01 set', '01 out', '01 nov', '01 dez'])
  assert.equal(series[4].fullDate, '1 de dezembro de 2026')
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
  assert.deepEqual(allowedGranularities('all'), ['weekly', 'monthly'])
})

test('axis labels follow the granularity and add the year only across years', () => {
  const d = new Date(2026, 11, 5)
  assert.equal(formatTick(d, 'daily'), '05 dez')
  assert.equal(formatTick(d, 'daily', true), '05 dez/26')
  assert.equal(formatTick(d, 'monthly'), 'dez/26')
  const series = buildEngagementSeries(
    [{ date: '30/12/25', views: 1 }, { date: '02/01/26', views: 1 }],
    { period: '30d', granularity: 'daily', now: new Date(2026, 0, 5) },
  )
  assert.deepEqual(series.map(s => s.tick), ['30 dez/25', '02 jan/26'])
  assert.equal(series[0].fullDate, '30 de dezembro de 2025')
})

test('"Geral" only shows the current year', () => {
  const now = new Date(2026, 11, 8)
  const monthly = buildEngagementSeries(
    [{ date: '2023-07', views: 9 }, { date: '2025-12', views: 4 }, { date: '2026-01', views: 0 }, { date: '2026-02', views: 2 }],
    { period: 'all', granularity: 'monthly', now },
  )
  // jan/26 vazio fica de fora pelo corte dos vazios do começo
  assert.deepEqual(monthly.map(s => s.tick), ['fev/26'])

  const weekly = buildEngagementSeries(
    [{ date: '22/12/25', views: 1 }, { date: '29/12/25', views: 3 }, { date: '05/01/26', views: 2 }],
    { period: 'all', granularity: 'weekly', now },
  )
  // a semana de 29/12 termina em janeiro, então entra
  assert.deepEqual(weekly.map(s => s.date), ['29/12/25', '05/01/26'])

  // os outros períodos não são afetados
  const short = buildEngagementSeries([{ date: '2025-12-30', views: 1 }], { period: '30d', granularity: 'daily', now })
  assert.equal(short.length, 1)
})
