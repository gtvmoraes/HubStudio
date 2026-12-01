// Ajustes da série de /analytics/engagement pro gráfico do dashboard.

const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

// Granularidades que fazem sentido em cada período: "Mensal" em 7 dias daria
// um ponto só, "Semanal" em 24h também.
const GRANULARITIES_BY_PERIOD = {
  '24h': ['daily'],
  '7d':  ['daily'],
  '30d': ['daily', 'weekly'],
  all:   ['daily', 'weekly', 'monthly'],
}
export const allowedGranularities = (period) =>
  GRANULARITIES_BY_PERIOD[period] || GRANULARITIES_BY_PERIOD.all

/**
 * Rótulo do bucket → Date. O backend manda "dd/MM/yy"; aceita também
 * "dd/MM/yyyy", ISO ("2026-12-05…") e mês/ano ("12/26", "2026-12").
 * Formato desconhecido → null (o gráfico mostra o rótulo cru).
 */
export function parseBucketDate(label) {
  if (label instanceof Date) return Number.isNaN(label.getTime()) ? null : label
  const s = String(label ?? '').trim()
  let m
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return new Date(+m[1], +m[2] - 1, +m[3])
  if ((m = s.match(/^(\d{4})-(\d{2})$/))) return new Date(+m[1], +m[2] - 1, 1)
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/))) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]
    return new Date(y, +m[2] - 1, +m[1])
  }
  if ((m = s.match(/^(\d{1,2})\/(\d{2}|\d{4})$/))) {
    const y = m[2].length === 2 ? 2000 + +m[2] : +m[2]
    return new Date(y, +m[1] - 1, 1)
  }
  return null
}

const isEmptyBucket = (d) =>
  !(d.views || d.likes || d.comments) && d.followers == null

/**
 * Em "Geral" o backend devolve buckets desde muito antes da conta ter
 * atividade (anos de zeros), o que espreme os dados reais num canto.
 * Corta esses buckets vazios do começo; série toda vazia → [].
 */
export function trimLeadingEmpty(rows) {
  const list = Array.isArray(rows) ? rows : []
  const first = list.findIndex(d => !isEmptyBucket(d))
  return first === -1 ? [] : list.slice(first)
}

/** Rótulo curto do eixo X conforme a granularidade. */
export function formatTick(date, granularity, withYear = false) {
  if (!date) return ''
  const yy = String(date.getFullYear()).slice(2)
  if (granularity === 'monthly') return `${MONTHS_SHORT[date.getMonth()]}/${yy}`
  const day = String(date.getDate()).padStart(2, '0')
  return `${day} ${MONTHS_SHORT[date.getMonth()]}${withYear ? `/${yy}` : ''}`
}

/** Rótulo completo do tooltip. */
export function formatTooltipDate(date, granularity) {
  if (!date) return ''
  const month = MONTHS_LONG[date.getMonth()]
  if (granularity === 'monthly') return `${month} de ${date.getFullYear()}`
  const base = `${date.getDate()} de ${month} de ${date.getFullYear()}`
  return granularity === 'weekly' ? `Semana de ${base}` : base
}

/**
 * Série pronta pro gráfico: corta os buckets vazios do começo em "Geral" e
 * adiciona os rótulos formatados (`tick`, `fullDate`).
 */
export function buildEngagementSeries(rows, { period, granularity }) {
  const list = period === 'all' ? trimLeadingEmpty(rows) : (Array.isArray(rows) ? rows : [])
  const dates = list.map(d => parseBucketDate(d.date))
  const years = new Set(dates.filter(Boolean).map(d => d.getFullYear()))
  const multiYear = years.size > 1
  return list.map((d, i) => ({
    ...d,
    tick: dates[i] ? formatTick(dates[i], granularity, multiYear) : String(d.date ?? ''),
    fullDate: dates[i] ? formatTooltipDate(dates[i], granularity) : String(d.date ?? ''),
  }))
}
