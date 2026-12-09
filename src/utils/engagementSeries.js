// Ajustes da série de /analytics/engagement pro gráfico do dashboard.

const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

// Janela do gráfico por agrupamento (independe do período do topo) e as
// opções de "Ampliar". Diário: meses (1 = mês atual); Semanal: semanas;
// Mensal: anos (1 = jan–dez do ano atual; 0 = todo o histórico).
export const RANGE_OPTIONS = {
  daily: [
    { value: 1, label: 'Este mês' },
    { value: 3, label: '3 meses' },
    { value: 6, label: '6 meses' },
  ],
  weekly: [
    { value: 12, label: '12 semanas' },
    { value: 26, label: '26 semanas' },
    { value: 52, label: '52 semanas' },
  ],
  monthly: [
    { value: 1, label: 'Este ano' },
    { value: 2, label: '2 anos' },
    { value: 3, label: '3 anos' },
    { value: 0, label: 'Tudo' },
  ],
}
export const DEFAULT_RANGE = { daily: 1, weekly: 12, monthly: 1 }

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

// O backend roda em UTC: depois das 21h (Brasília) o "hoje" dele já é amanhã.
// Aceita até 1 dia à frente como presente, senão o último ponto ia pro ano passado.
const latestAllowed = (now) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 23, 59, 59)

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
        if (new Date(y, p.m, p.d) > latestAllowed(now)) y -= 1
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

const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1)
const dayMonth = (d) => `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`

/**
 * Série pronta pro gráfico, recortada na janela escolhida:
 *   daily   → do dia 1º de (span - 1) meses atrás até hoje
 *   weekly  → as últimas `span` semanas
 *   monthly → jan de (ano atual - span + 1) até dez do ano atual (os meses que
 *             ainda não chegaram entram vazios, `future: true`); span 0 = tudo
 * Janela sem nenhuma atividade → []. Adiciona `tick` e `fullDate`.
 */
export function buildEngagementSeries(rows, { granularity, span = DEFAULT_RANGE[granularity], now = new Date() }) {
  const raw = Array.isArray(rows) ? rows : []
  // O ano dos rótulos sem ano é deduzido com a série inteira, antes de cortar
  const allDates = resolveDates(raw.map(d => parseBucketParts(d.date, granularity)), now)
  let items = raw
    .map((row, i) => ({ row, date: allDates[i] }))
    .filter(it => !it.date || it.date <= latestAllowed(now))

  if (granularity === 'daily') {
    const start = new Date(now.getFullYear(), now.getMonth() - (span - 1), 1)
    items = items.filter(it => !it.date || it.date >= start)
  } else if (granularity === 'weekly') {
    items = items.slice(-span)
  } else if (span > 0) {
    const start = new Date(now.getFullYear() - span + 1, 0, 1)
    items = items.filter(it => !it.date || it.date >= start)
  } else {
    const first = items.findIndex(it => !isEmptyBucket(it.row))
    items = first === -1 ? [] : items.slice(first)
  }

  if (!items.some(it => !isEmptyBucket(it.row))) return []

  // Mensal: completa o ano atual até dezembro
  if (granularity === 'monthly') {
    const last = items[items.length - 1]?.date
    if (last) {
      for (let m = last.getMonth() + 1; last.getFullYear() === now.getFullYear() && m <= 11; m++) {
        items.push({ row: { date: null, future: true }, date: new Date(now.getFullYear(), m, 1) })
      }
    }
  }

  const years = new Set(items.filter(it => it.date).map(it => it.date.getFullYear()))
  const multiYear = years.size > 1
  return items.map(({ row: d, date }) => ({
    ...d,
    tick: date ? formatTick(date, granularity, multiYear) : String(d.date ?? ''),
    fullDate: date ? formatTooltipDate(date, granularity) : String(d.date ?? ''),
  }))
}

/** Texto da janela mostrada, ex.: "Dezembro de 2026", "Últimas 12 semanas · 15 set a 8 dez". */
export function rangeLabel(granularity, span = DEFAULT_RANGE[granularity], now = new Date()) {
  const y = now.getFullYear()
  if (granularity === 'daily') {
    const start = new Date(y, now.getMonth() - (span - 1), 1)
    if (span === 1) return `${cap(MONTHS_LONG[now.getMonth()])} de ${y}`
    return start.getFullYear() === y
      ? `${cap(MONTHS_LONG[start.getMonth()])} a ${MONTHS_LONG[now.getMonth()]} de ${y}`
      : `${cap(MONTHS_LONG[start.getMonth()])} de ${start.getFullYear()} a ${MONTHS_LONG[now.getMonth()]} de ${y}`
  }
  if (granularity === 'weekly') {
    // segunda-feira da semana de `span - 1` semanas atrás
    const monday = new Date(y, now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) - 7 * (span - 1))
    return `Últimas ${span} semanas · ${dayMonth(monday)} a ${dayMonth(now)}`
  }
  if (span === 0) return 'Todo o histórico'
  if (span === 1) return `Janeiro a dezembro de ${y}`
  return `${y - span + 1} a ${y}`
}
