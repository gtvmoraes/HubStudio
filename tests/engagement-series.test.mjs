import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseBucketDate, parseBucketParts, resolveDates, trimLeadingEmpty, formatTick, buildEngagementSeries, rangeLabel,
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
  const series = buildEngagementSeries(rows, { granularity: 'daily', span: 6, now })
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

test('axis labels follow the granularity and add the year only across years', () => {
  const d = new Date(2026, 11, 5)
  assert.equal(formatTick(d, 'daily'), '05 dez')
  assert.equal(formatTick(d, 'daily', true), '05 dez/26')
  assert.equal(formatTick(d, 'monthly'), 'dez/26')
  const series = buildEngagementSeries(
    [{ date: '30/12/25', views: 1 }, { date: '02/01/26', views: 1 }],
    { granularity: 'daily', span: 3, now: new Date(2026, 0, 5) },
  )
  assert.deepEqual(series.map(s => s.tick), ['30 dez/25', '02 jan/26'])
  assert.equal(series[0].fullDate, '30 de dezembro de 2025')
})

const NOW = new Date(2026, 11, 8, 12)

test('Diário shows the current month (and 3/6 months when expanded)', () => {
  const rows = [
    { date: '28/10', views: 1 }, { date: '15/11', views: 2 }, { date: '01/12', views: 0 }, { date: '08/12', views: 4 },
  ]
  const month = buildEngagementSeries(rows, { granularity: 'daily', span: 1, now: NOW })
  // o começo vazio do mês continua aparecendo: a janela é fixa
  assert.deepEqual(month.map(s => s.tick), ['01 dez', '08 dez'])
  const three = buildEngagementSeries(rows, { granularity: 'daily', span: 3, now: NOW })
  assert.equal(three.length, 4)
  assert.deepEqual(buildEngagementSeries([{ date: '01/12', views: 0 }], { granularity: 'daily', now: NOW }), [])
})

test('Semanal shows the last N weeks', () => {
  const rows = Array.from({ length: 20 }, (_, i) => {
    const d = new Date(2026, 6, 20 + 7 * i)
    return { date: `${d.getDate()}/${d.getMonth() + 1}/26`, views: 1 }
  })
  assert.equal(buildEngagementSeries(rows, { granularity: 'weekly', span: 12, now: NOW }).length, 12)
  assert.equal(buildEngagementSeries(rows, { granularity: 'weekly', span: 26, now: NOW }).length, 20)
})

test('Mensal shows jan–dez of the current year; more years or everything when expanded', () => {
  const rows = [{ date: '2023-07', views: 9 }, { date: '2025-12', views: 4 }, { date: '2026-01', views: 0 }, { date: '2026-02', views: 2 }]
  const year = buildEngagementSeries(rows, { granularity: 'monthly', span: 1, now: NOW })
  assert.equal(year.length, 12)
  assert.equal(year[0].tick, 'jan/26')
  assert.equal(year[11].tick, 'dez/26')
  assert.equal(year[11].future, true)
  const two = buildEngagementSeries(rows, { granularity: 'monthly', span: 2, now: NOW })
  assert.equal(two[0].tick, 'dez/25')
  const all = buildEngagementSeries(rows, { granularity: 'monthly', span: 0, now: NOW })
  assert.equal(all[0].tick, 'jul/23')
})

test('range label says which window is on screen', () => {
  assert.equal(rangeLabel('daily', 1, NOW), 'Dezembro de 2026')
  assert.equal(rangeLabel('daily', 3, NOW), 'Outubro a dezembro de 2026')
  assert.equal(rangeLabel('weekly', 12, NOW), 'Últimas 12 semanas · 21 set a 8 dez')
  assert.equal(rangeLabel('monthly', 1, NOW), 'Janeiro a dezembro de 2026')
  assert.equal(rangeLabel('monthly', 3, NOW), '2024 a 2026')
  assert.equal(rangeLabel('monthly', 0, NOW), 'Todo o histórico')
})

test('backend em UTC um dia à frente não joga a série pro ano anterior', () => {
  const now = new Date(2026, 11, 8, 23, 22)
  const rows = ['07/12', '08/12', '09/12'].map(date => ({ date, views: 5, followers: 839 }))
  const series = buildEngagementSeries(rows, { granularity: 'daily', span: 1, now })
  assert.equal(series.length, 3)
  assert.equal(series[2].fullDate, '9 de dezembro de 2026')
})
