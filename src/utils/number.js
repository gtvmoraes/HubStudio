// Números exatos no padrão brasileiro em todo o site: 107329 → "107.329".
// (Antes cada card abreviava com K/M, ex.: "107.3K".)

const toNumber = (n) => {
  if (n === null || n === undefined || n === '') return null
  const num = typeof n === 'number' ? n : Number(n)
  return Number.isFinite(num) ? num : null
}

/** Número inteiro com separador de milhar; vazio/inválido → "—". */
export function formatNumber(n, { decimals = 0 } = {}) {
  const num = toNumber(n)
  if (num === null) return '—'
  return num.toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}

/** Igual ao formatNumber, mas sempre com sinal: +1.234 / −56 / 0. */
export function formatSigned(n) {
  const num = toNumber(n)
  if (num === null) return '—'
  const body = formatNumber(Math.abs(Math.round(num)))
  return num > 0 ? `+${body}` : num < 0 ? `−${body}` : body
}
