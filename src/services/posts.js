import { authFetch } from './api'
import { formatNumber } from '../utils/number'

export const getSocialAccounts = async (companyId) => {
  const token = localStorage.getItem('hs-token')
  if (!token) return []
  try {
    const url = companyId ? `/social/accounts?companyId=${companyId}` : '/social/accounts'
    const res = await authFetch(url)
    if (!res.ok) return []
    return await res.json()
  } catch { return [] }
}

const fmtExact = (n) => formatNumber(Number(n) || 0)

// Ranking real por engajamento (views+likes+comments+shares) via métricas coletadas
// das redes conectadas, respeitando os filtros de período/rede do dashboard.
// Sem sessão ou se a chamada falhar, devolve vazio — nunca dado fabricado.
export const getTopPosts = async (period = '30d', network = 'all', companyId = null) => {
  const token = localStorage.getItem('hs-token')
  if (!token) return []
  try {
    let url = `/analytics/top-posts?limit=5&period=${period}&network=${network}`
    if (companyId) url += `&companyId=${companyId}`
    const res = await authFetch(url)
    if (!res.ok) return []
    const data = await res.json()
    if (!Array.isArray(data)) return []
    return data.map(p => ({
      id: p.id,
      title: p.title,
      date: p.date,
      views: fmtExact(p.views),
      likes: fmtExact(p.likes),
    }))
  } catch {
    return []
  }
}

// Atualiza as métricas de todos os posts publicados da conta de uma vez
// (o backend busca em lote por rede, em vez de 1 chamada por post).
export const refreshAllMetrics = async (companyId = null) => {
  const url = companyId ? `/posts/metrics/refresh?companyId=${companyId}` : '/posts/metrics/refresh'
  const res = await authFetch(url, { method: 'POST' })
  if (!res.ok) throw new Error('Falha ao atualizar métricas')
}

// "Últimos posts agendados" do dashboard: os posts que entraram na fila de
// agendamento mais recentemente — continuam agendados ou já saíram dela
// (publicando, publicado, parcial, falhou). Rascunhos e pendentes de aprovação
// ainda não foram agendados, então ficam de fora.
// O backend não tem um "agendado em": usa a aprovação (reviewedAt), o envio
// (submittedAt) ou a criação, nessa ordem. Lista vazia = conta sem agendamentos.
export const SCHEDULED_FLOW_STATUSES = ['scheduled', 'processing', 'published', 'partial', 'failed']

export const scheduledAtOf = (p) => p.reviewedAt || p.submittedAt || p.createdAt || null
const timeOf = (d) => { const t = new Date(d).getTime(); return Number.isNaN(t) ? 0 : t }

export const pickLastScheduled = (posts, limit = 5) =>
  (Array.isArray(posts) ? posts : [])
    .filter(p => SCHEDULED_FLOW_STATUSES.includes(p.status) && (p.scheduledFor || p.publishedAt))
    .sort((a, b) => timeOf(scheduledAtOf(b)) - timeOf(scheduledAtOf(a)))
    .slice(0, limit)
    .map(p => ({
      id: p.id,
      title: p.title || (p.content ? p.content.slice(0, 80) : '') || 'Sem título',
      networks: p.networks?.length ? p.networks : ['instagram'],
      status: p.status,
      // quando sai (agendado) ou saiu (publicado/falhou)
      publishAt: p.publishedAt || p.scheduledFor,
      scheduledAt: scheduledAtOf(p),
      author: p.author,
      recurrence: p.recurrence || null,
    }))

export const getLastScheduledPosts = async (companyId = null) => {
  const token = localStorage.getItem('hs-token')
  if (!token) return []
  try {
    return pickLastScheduled(await getAllPosts(companyId))
  } catch {
    return []
  }
}

const STATUS_TO_MARKER = {
  draft:           'draft',
  scheduled:       'scheduled',
  posting:         'processing',
  posted:          'published',
  partial_success: 'partial',
  processing:      'processing',
  partial:         'partial',
  failed:          'failed',
  published:       'published',
  error:           'failed',
}
const MARKER_PRIORITY = { failed: 6, partial: 5, processing: 4, published: 3, scheduled: 2, draft: 1 }

export const getCalendarMarkers = async (companyId = null) => {
  const posts = await getAllPosts(companyId)
  const map = {}
  posts.forEach(post => {
    const dateStr = post.scheduledFor || post.publishedAt
    if (!dateStr) return
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
    const marker = STATUS_TO_MARKER[post.status] || 'draft'
    const existing = map[key]
    if (!existing || (MARKER_PRIORITY[marker] || 0) > (MARKER_PRIORITY[existing] || 0)) {
      map[key] = marker
    }
  })
  return map
}


export const getUpcomingPosts = async (companyId = null) => {
  const posts = await getAllPosts(companyId)
  const now = new Date()
  const scheduled = posts
    .filter(p => p.status === 'scheduled' && p.scheduledFor)
    .sort((a, b) => new Date(a.scheduledFor) - new Date(b.scheduledFor))
    .slice(0, 5)
  if (!scheduled.length) return []
  return scheduled.map(p => {
    const d = new Date(p.scheduledFor)
    const diffDays = Math.ceil((d - now) / 86400000)
    const countdown = diffDays <= 0 ? 'Hoje'
      : diffDays === 1 ? 'Amanhã'
      : `em ${diffDays} dias`
    return {
      id: p.id,
      title: p.title || p.content?.slice(0, 50) || '(sem título)',
      network: p.networks?.[0] ?? 'instagram',
      date: d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }),
      time: d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      countdown,
    }
  })
}

export const getAllPosts = async (companyId) => {
  const token = localStorage.getItem('hs-token')
  if (!token) return []
  try {
    const url = companyId ? `/posts/schedule/all-posts?companyId=${companyId}` : '/posts/schedule/all-posts'
    const res = await authFetch(url)
    if (!res.ok) return []
    const data = await res.json()
    return Array.isArray(data) ? data.map(normalizePost) : []
  } catch {
    return []
  }
}

// Achata o bloco `approval` do backend nos campos que a lista/drawer já usam
// (author, submittedAt...) e guarda o formato de cada rede pro Composer.
export const normalizePost = (p) => ({
  ...p,
  author: p.approval?.authorName ? { id: p.approval.authorId, name: p.approval.authorName } : null,
  submittedAt: p.approval?.submittedAt || null,
  reviewedByName: p.approval?.reviewedByName || null,
  reviewedAt: p.approval?.reviewedAt || null,
  rejectionReason: p.approval?.rejectionReason || null,
  contentTypes: Object.fromEntries((p.platforms || []).map(pl => [pl.platform, pl.contentType])),
})

// Mídia já enviada (mediaUrl com URLs separadas por vírgula) no formato que os
// previews usam: { id, url, name, type: 'image' | 'video' }
export const mediaFromUrls = (mediaUrl) =>
  (mediaUrl || '').split(',').map(u => u.trim()).filter(Boolean).map((url, i) => ({
    id: `saved-${i}`,
    url,
    name: url.split('/').pop(),
    type: /\.(mp4|mov|webm|avi|mkv)(\?|$)/i.test(url) ? 'video' : 'image',
  }))

// ── Rascunhos e aprovação (ver docs/api-frontend.md §9.1 no backend) ──────────

const postJson = async (path, method, body, fallback) => {
  const res = await authFetch(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
  if (!res.ok) {
    const d = await res.json().catch(() => ({}))
    throw new Error(d.message || d.detail || fallback)
  }
  return res.status === 204 ? null : res.json().then(normalizePost)
}

const withCompanyId = (path, companyId) => companyId ? `${path}?companyId=${companyId}` : path

export const uploadMedia = async (file) => {
  const fd = new FormData()
  fd.append('file', file)
  const res = await authFetch('/posts/media', { method: 'POST', body: fd })
  if (!res.ok) {
    const d = await res.json().catch(() => ({}))
    throw new Error(d.message || 'Falha ao enviar mídia')
  }
  return (await res.json()).mediaUrl
}

export const createDraft = (draft, companyId) =>
  postJson(withCompanyId('/posts/drafts', companyId), 'POST', draft, 'Erro ao salvar rascunho')

export const updateDraft = (postId, draft) =>
  postJson(`/posts/drafts/${postId}`, 'PUT', draft, 'Erro ao salvar rascunho')

export const submitPost = (postId, scheduledAt) =>
  postJson(`/posts/${postId}/submit`, 'POST', scheduledAt ? { scheduledAt } : {}, 'Erro ao enviar post')

export const approvePost = (postId, { scheduledAt, publishNow } = {}) =>
  postJson(`/posts/${postId}/approve`, 'POST', { scheduledAt: scheduledAt || null, publishNow: Boolean(publishNow) }, 'Erro ao aprovar post')

export const retryPost = (postId) => postJson(`/posts/${postId}/retry`, 'POST', {}, 'Erro ao tentar publicar novamente')

export const rejectPost = (postId, reason) =>
  postJson(`/posts/${postId}/reject`, 'POST', { reason }, 'Erro ao rejeitar post')

// Cancela um agendado ou retira um pendente — os dois voltam a rascunho.
export const cancelPost = async (postId) => {
  const res = await authFetch(`/posts/schedule/${postId}`, { method: 'DELETE' })
  if (!res.ok) {
    const d = await res.json().catch(() => ({}))
    throw new Error(d.message || 'Erro ao cancelar post')
  }
}

// Busca o post real na lista da API. Antes procurava numa lista mockada, então
// abrir /posts/:id/editar de um post de verdade não carregava nada.
export const getPostById = async (id, companyId = null) => {
  const posts = await getAllPosts(companyId)
  return posts.find(p => String(p.id) === String(id)) || null
}

export const STATUS_META = {
  draft:     { label: 'Rascunho',              color: '#6B7280' },
  pending:   { label: 'Aguardando aprovação',  color: '#F59E0B' },
  scheduled: { label: 'Agendado',              color: '#4F35E8' },
  published: { label: 'Publicado',             color: '#10B981' },
  processing: { label: 'Processando',          color: '#0EA5E9' },
  partial:   { label: 'Publicado parcialmente', color: '#F59E0B' },
  failed:    { label: 'Falhou',                color: '#EF4444' },
  rejected:  { label: 'Rejeitado',             color: '#EF4444' },
}

/**
 * Metadados das redes sociais para o composer.
 * Cada rede tem seus próprios tipos de conteúdo (formatos), limite de caracteres
 * e campos extras necessários (ex: YouTube exige título).
 */
export const NETWORK_META = {
  instagram: {
    label: 'Instagram',
    color: '#E1306C',
    types: [
      { id: 'feed',     label: 'Post',      orientation: 'square'   },
      { id: 'reel',     label: 'Reel',      orientation: 'vertical' },
      { id: 'story',    label: 'Story',     orientation: 'vertical' },
      { id: 'carousel', label: 'Carrossel', orientation: 'square'   },
    ],
    maxChars: 2200,
    needsTitle: false,
  },
  tiktok: {
    label: 'TikTok',
    color: '#010101',
    darkColor: '#F5F5F7',   // preto não aparece no modo escuro
    types: [
      { id: 'video', label: 'Vídeo', orientation: 'vertical' },
      { id: 'photo', label: 'Foto',  orientation: 'vertical' },
    ],
    maxChars: 2200,
    needsTitle: false,
  },
  youtube: {
    label: 'YouTube',
    color: '#FF0000',
    types: [
      { id: 'video',  label: 'Vídeo',  orientation: 'horizontal' },
      { id: 'shorts', label: 'Shorts', orientation: 'vertical'   },
    ],
    maxChars: 5000,
    needsTitle: true,  // YouTube sempre exige título
    needsThumbnail: true,
  },
  facebook: {
    label: 'Facebook',
    color: '#1877F2',
    types: [
      { id: 'post', label: 'Post', orientation: 'square'   },
      { id: 'reel', label: 'Reel', orientation: 'vertical' },
    ],
    maxChars: 5000,
    needsTitle: false,
  },
  linkedin: {
    label: 'LinkedIn',
    color: '#0A66C2',
    types: [
      { id: 'post',    label: 'Post',   orientation: 'square'     },
      { id: 'article', label: 'Artigo', orientation: 'horizontal', needsTitle: true },
      // LinkedIn aceita vídeo em qualquer proporção: 'square' não cria conflito de orientação com as outras redes
      { id: 'video',   label: 'Vídeo',  orientation: 'square'     },
    ],
    maxChars: 3000,
    needsTitle: false,
  },
}

/**
 * Formatos de imagem aceitos por plataforma/tipo.
 * null  = o tipo só aceita vídeo (sem upload de imagem)
 * array = lista de MIME types permitidos
 * key ausente = sem restrição de formato
 */
export const PLATFORM_IMAGE_TYPES = {
  tiktok: {
    photo: ['image/jpeg', 'image/webp'],
    video: null,
  },
  instagram: {
    feed:     ['image/jpeg', 'image/png'],
    carousel: ['image/jpeg', 'image/png'],
    story:    ['image/jpeg', 'image/png'],
    reel:     null,
  },
  youtube: {
    video:  null,
    shorts: null,
  },
  facebook: {
    post: ['image/jpeg', 'image/png', 'image/gif'],
    reel: null,
  },
  linkedin: {
    post:    ['image/jpeg', 'image/png', 'image/gif'],
    article: ['image/jpeg', 'image/png', 'image/gif'],
    video:   null,
  },
}

// Helper — cor da rede ajustada ao tema (preto vira claro no modo escuro)
export const networkColor = (id, theme) => {
  const meta = NETWORK_META[id]
  if (!meta) return 'currentColor'
  return theme === 'dark' && meta.darkColor ? meta.darkColor : meta.color
}

// ════════════════════════════════════════════════════════════════
// Dicas do Composer — montadas só com dado real de /analytics/*.
// Sem dado suficiente, a função devolve vazio e a dica não aparece:
// nada de número fixo ou estimado aqui.
// ════════════════════════════════════════════════════════════════
const pad2 = (n) => String(n).padStart(2, '0')
const normalize = (s) => String(s ?? '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()

// Nomes que o backend pode mandar no `type` de /analytics/content-reach → id do
// formato no NETWORK_META. O campo chega como rótulo de exibição, então aceita
// singular/plural e os enums do Instagram (CAROUSEL_ALBUM, IMAGE...).
const TYPE_ALIASES = {
  instagram: {
    reel: 'reel', reels: 'reel', video: 'reel', videos: 'reel',
    feed: 'feed', post: 'feed', posts: 'feed', image: 'feed', imagem: 'feed', imagens: 'feed', foto: 'feed', fotos: 'feed',
    story: 'story', stories: 'story',
    carousel: 'carousel', carousel_album: 'carousel', carrossel: 'carousel', carrosseis: 'carousel',
  },
}

const matchTypeId = (networkId, label) => {
  const key = normalize(label).replace(/\s+/g, '_')
  const meta = NETWORK_META[networkId]
  const direct = meta?.types.find(t => normalize(t.id) === key || normalize(t.label) === key)
  return direct?.id ?? TYPE_ALIASES[networkId]?.[key] ?? null
}

/**
 * Card 2 — formato que mais trouxe alcance em cada rede, a partir de
 * GET /analytics/content-reach (linhas { network, type, reach, value% }).
 * Só entra rede com 2+ formatos medidos: com um só, "100% do alcance" não
 * diz qual formato funciona melhor.
 *
 * AGUARDANDO BACKEND: hoje só o Instagram tem contentType rastreado, então as
 * outras redes ficam sem dica. Para voltar a comparar formatos ("Reels rendem
 * +X% vs. posts"), o backend precisa expor a média de engajamento por post de
 * cada formato — a fatia do alcance total não serve pra isso.
 */
export const buildContentTypeInsights = (rows) => {
  const byNetwork = {}
  for (const r of Array.isArray(rows) ? rows : []) {
    const reach = Number(r?.reach) || 0
    if (!r?.network || !r?.type || reach <= 0) continue
    ;(byNetwork[r.network] ||= []).push({ ...r, reach })
  }

  const insights = {}
  for (const [networkId, list] of Object.entries(byNetwork)) {
    if (list.length < 2) continue
    const total = list.reduce((sum, r) => sum + r.reach, 0)
    const top = list.reduce((best, r) => (r.reach > best.reach ? r : best))
    insights[networkId] = {
      type: matchTypeId(networkId, top.type),
      label: top.type,
      share: Math.round((top.reach / total) * 100),
    }
  }
  return insights
}

const WEEKDAYS = { dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6 }

/**
 * Card 4 — melhores horários pra data escolhida, a partir do ranking real de
 * GET /analytics/best-times (linhas { day, short: 'Sex', hour: '18h–21h',
 * engagement }). Devolve a função que o DateTimePicker chama durante o render:
 * (dateObj, now) => slots do mesmo dia da semana, sem horários que já passaram.
 * Sem ranking (conta sem posts com métrica), não sugere nada.
 */
export const buildBestTimeSlots = (recommendations) => {
  const ranked = (Array.isArray(recommendations) ? recommendations : [])
    .map(r => ({
      weekday: WEEKDAYS[normalize(r?.short || r?.day).slice(0, 3)],
      h: parseInt(String(r?.hour ?? '').match(/\d{1,2}/)?.[0] ?? '', 10),
      engagement: Number(r?.engagement),
      range: r?.hour,
    }))
    .filter(r => r.weekday !== undefined && r.h >= 0 && r.h <= 23)
    // Maior engajamento primeiro; sem número, mantém a ordem do backend no fim
    .sort((a, b) => (Number.isFinite(b.engagement) ? b.engagement : -Infinity)
                  - (Number.isFinite(a.engagement) ? a.engagement : -Infinity) || 0)

  return (dateObj, now = new Date()) => {
    const date = dateObj || now
    const sameDay =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate()
    const nowMin = now.getHours() * 60 + now.getMinutes()

    const seen = new Set()
    return ranked
      .filter(r => r.weekday === date.getDay())
      .filter(r => !sameDay || r.h * 60 > nowMin + 15) // 15 min de folga
      .filter(r => !seen.has(r.h) && seen.add(r.h))
      .slice(0, 3)
      .map(r => ({
        h: r.h, m: 0,
        label: `${pad2(r.h)}:00`,
        reason: Number.isFinite(r.engagement) ? `+${r.engagement}% engaj.` : r.range,
      }))
  }
}
