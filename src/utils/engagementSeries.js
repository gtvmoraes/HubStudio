// Ajustes da série de /analytics/engagement pro gráfico do dashboard.

const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

// Granularidades que fazem sentido em cada período: "Mensal" em 7 dias daria
// um ponto só, "Semanal" em 24h também.
const GRANULARITIES_BY_PERIOD = {
  '24h': ['daily'],
  '7d':  ['daily'],
  '30d': ['daily', 'weekly'],
  all:   ['weekly', 'monthly'],
}
export const allowedGranularities = (period) =>
  GRANULARITIES_BY_PERIOD[period] || GRANULARITIES_BY_PERIOD.all

const MONTH_BY_NAME = Object.fromEntries(MONTHS_SHORT.map((m, i) => [m, i]))
const fullYear = (y) => (String(y).length === 2 ? 2000 + Number(y) : Number(y))

/**
 * Rótulo do bucket → { y, m, d } (m de 0 a 11; y = null quando o rótulo não
 * traz o ano). Formatos que o backend usa:
 *   "25/10"      dia/mês, sem ano (Diário/Semanal nos períodos curtos)
 *   "12/11/23"   dia/mês/ano ("Geral"), também "12/11/2023"
 *   "2026-12-05" ISO;  "2026-12", "12/26" ou "dez/26" = mês/ano (Mensal)
 * "NN/NN" é ambíguo: só no Mensal vira mês/ano; nos outros é dia/mês.
 * Formato desconhecido → null (o gráfico mostra o rótulo cru).
 */
export function parseBucketParts(label, granularity) {
  if (label instanceof Date) {
    return Number.isNaN(label.getTime()) ? null : { y: label.getFullYear(), m: label.getMonth(), d: label.getDate() }
  }
  const s = String(label ?? '').trim().toLowerCase()
  let x
  if ((x = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return { y: +x[1], m: +x[2] - 1, d: +x[3] }
  if ((x = s.match(/^(\d{4})-(\d{2})$/))) return { y: +x[1], m: +x[2] - 1, d: 1 }
  if ((x = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/))) return { y: fullYear(x[3]), m: +x[2] - 1, d: +x[1] }
  if ((x = s.match(/^(\d{1,2})\/(\d{2}|\d{4})$/)) && (granularity === 'monthly' || x[2].length === 4)) {
    return { y: fullYear(x[2]), m: +x[1] - 1, d: 1 }
  }
  if ((x = s.match(/^(\d{1,2})\/(\d{1,2})$/))) return { y: null, m: +x[2] - 1, d: +x[1] }
  if ((x = s.match(/^([a-zç]{3})[a-zç.]*[\s/-]*(\d{2}|\d{4})?$/)) && x[1] in MONTH_BY_NAME) {
    return { y: x[2] ? fullYear(x[2]) : null, m: MONTH_BY_NAME[x[1]], d: 1 }
  }
  return null
}

const validParts = (p) => p && p.m >= 0 && p.m <= 11 && p.d >= 1 && p.d <= 31

/**
 * Completa o ano dos rótulos sem ano. A série termina no presente: o último
 * ponto fica no ano atual (ou no anterior, se cairia no futuro) e, andando pra
 * trás, o ano volta um sempre que a data "sobe" (ex.: 02/01 → 30/12).
 */
export function resolveDates(parts, now = new Date()) {
  const out = new Array(parts.length).fill(null)
  let next = null
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]
    if (!validParts(p)) continue
    let y = p.y
    if (y == null) {
      if (!next) {
        y = now.getFullYear()
        if (new Date(y, p.m, p.d) > now) y -= 1
      } else {
        y = next.getFullYear()
        if (p.m > next.getMonth() || (p.m === next.getMonth() && p.d > next.getDate())) y -= 1
      }
    }
    out[i] = new Date(y, p.m, p.d)
    next = out[i]
  }
  return out
}

/** Um rótulo isolado → Date (null quando não dá pra saber o ano). */
export function parseBucketDate(label, granularity) {
  const p = parseBucketParts(label, granularity)
  return validParts(p) && p.y != null ? new Date(p.y, p.m, p.d) : null
}

const isEmptyBucket = (d) =>
  !(d.views || d.likes || d.comments || d.publications) && d.followers == null &&
  d.likesChange == null && d.followersChange == null && d.viewsChange == null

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
 * "Geral" mostra só o ano corrente (de 1º de janeiro até hoje). Uma semana que
 * começa no fim de dezembro e termina já em janeiro entra.
 */
export function inCurrentYear(date, granularity, now = new Date()) {
  if (!date) return true // rótulo sem data conhecida: não dá pra julgar, mantém
  const start = new Date(now.getFullYear(), 0, 1)
  const end = granularity === 'weekly'
    ? new Date(date.getFullYear(), date.getMonth(), date.getDate() + 6)
    : date
  return end >= start
}

/**
 * Série pronta pro gráfico. Em "Geral": limita ao ano corrente e corta os
 * buckets vazios do começo. Adiciona os rótulos formatados (`tick`, `fullDate`).
 */
export function buildEngagementSeries(rows, { period, granularity, now = new Date() }) {
  const raw = Array.isArray(rows) ? rows : []
  // O ano dos rótulos sem ano é deduzido com a série inteira, antes de cortar
  const allDates = resolveDates(raw.map(d => parseBucketParts(d.date, granularity)), now)
  let items = raw.map((row, i) => ({ row, date: allDates[i] }))
  if (period === 'all') {
    items = items.filter(it => inCurrentYear(it.date, granularity, now))
    const first = items.findIndex(it => !isEmptyBucket(it.row))
    items = first === -1 ? [] : items.slice(first)
  }
  const years = new Set(items.filter(it => it.date).map(it => it.date.getFullYear()))
  const multiYear = years.size > 1
  return items.map(({ row: d, date }) => ({
    ...d,
    tick: date ? formatTick(date, granularity, multiYear) : String(d.date ?? ''),
    fullDate: date ? formatTooltipDate(date, granularity) : String(d.date ?? ''),
  }))
}
