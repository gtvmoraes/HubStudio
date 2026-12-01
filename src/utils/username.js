// Regras do nome de usuário (@). A mesma regra de geração deve existir no
// backend, que é quem garante a unicidade (só ele sabe quais @ já existem).

export const USERNAME_MIN = 3
export const USERNAME_MAX = 30

/**
 * Limpa o que a pessoa digita: minúsculas, sem acento, só letras, números,
 * "_" e "."; espaço vira "_". Não corta o tamanho (a validação avisa).
 */
export function normalizeUsername(input) {
  return String(input ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_.]/g, '')
}

/** Mensagem de erro do @ ou '' quando está válido. */
export function validateUsername(username) {
  const u = String(username ?? '')
  if (!u) return 'Escolha um nome de usuário.'
  if (u.length < USERNAME_MIN) return `Use pelo menos ${USERNAME_MIN} caracteres.`
  if (u.length > USERNAME_MAX) return `Use no máximo ${USERNAME_MAX} caracteres.`
  if (!/^[a-z0-9_.]+$/.test(u)) return 'Use só letras minúsculas, números, "_" e ".".'
  if (/^[._]|[._]$/.test(u)) return 'Não comece nem termine com "_" ou ".".'
  if (/[._]{2}/.test(u)) return 'Não use "_" ou "." repetidos em sequência.'
  return ''
}

/**
 * Base do @ gerado a partir do nome: "Osvaldo Cruz" → "osvaldo_cruz".
 * O backend acrescenta o contador: o 1º vira osvaldo_cruz0, o 2º osvaldo_cruz1…
 */
export function usernameBase(name) {
  const base = normalizeUsername(String(name ?? '').trim())
    .replace(/\./g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
  // Reserva espaço pro contador numérico caber em USERNAME_MAX
  return (base || 'usuario').slice(0, USERNAME_MAX - 4).replace(/_$/, '')
}

/** @ sugerido com contador (n = quantos já existem com a mesma base). */
export const suggestUsername = (name, n = 0) => `${usernameBase(name)}${n}`
