import { motion } from 'framer-motion'
import { FaInstagram, FaTiktok, FaYoutube, FaFacebook, FaLinkedin } from 'react-icons/fa'
import { LuCopy, LuExternalLink, LuCalendarX, LuRotateCcw, LuRepeat } from 'react-icons/lu'
import { dashFadeUp as fadeUp } from '../../../../styles/animations'
import { networkColor, STATUS_META } from '../../../../services/posts'
import { useTheme } from '../../../../contexts/ThemeContext'
import PostMenu from './PostMenu'
import { SkeletonList } from './CardSkeleton'

const NET_ICONS = {
  instagram: FaInstagram,
  tiktok:    FaTiktok,
  youtube:   FaYoutube,
  facebook:  FaFacebook,
  linkedin:  FaLinkedin,
}

const fmtWhen = (iso) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const day = d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace(' de ', ' ').replace('.', '')
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return `${day} · ${time}`
}

// "agora", "há 5 min", "há 3 h", "há 2 dias", ou a data (acima de 30 dias)
export const timeAgo = (iso, now = new Date()) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const min = Math.floor((now - d) / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `há ${h} h`
  const days = Math.floor(h / 24)
  if (days <= 30) return days === 1 ? 'há 1 dia' : `há ${days} dias`
  return `em ${d.toLocaleDateString('pt-BR')}`
}

// Ação principal da linha conforme o status: o que acontece com o post agora
const PUBLISH_VERB = {
  scheduled:  'Publica',
  processing: 'Publicando desde',
  published:  'Publicado',
  partial:    'Publicado em parte',
  failed:     'Falhou em',
}

export default function LastScheduledCard({
  posts, onSeeAll, onSchedule, onDuplicate, onCancel, onRetry, perms,
}) {
  const { theme } = useTheme()

  const actionsFor = (post) => {
    const p = perms(post)
    return [
      { id: 'open', label: 'Ver em Posts', Icon: LuExternalLink, onClick: onSeeAll },
      p.canDuplicate && { id: 'duplicate', label: 'Duplicar', Icon: LuCopy, onClick: () => onDuplicate(post) },
      p.canRetry && { id: 'retry', label: 'Tentar de novo', Icon: LuRotateCcw, onClick: () => onRetry(post) },
      p.canCancel && { id: 'cancel', label: 'Cancelar agendamento', Icon: LuCalendarX, onClick: () => onCancel(post), danger: true },
    ].filter(Boolean)
  }

  return (
    <motion.div
      className="chart-card last-scheduled"
      variants={fadeUp} initial="hidden" animate="visible" custom={3}
    >
      <div className="chart-card__header">
        <h3>Últimos posts agendados</h3>
        {posts?.length > 0 && (
          <button type="button" className="chart-card__link" onClick={onSeeAll}>Ver todos</button>
        )}
      </div>

      <div className="recent-posts">
        {posts === undefined && <SkeletonList rows={4} />}

        {posts && posts.length === 0 && (
          <div className="last-scheduled__empty">
            <p>Você ainda não agendou nenhum post.</p>
            {onSchedule && (
              <button type="button" className="chart-card__link" onClick={() => onSchedule()}>
                Agendar o primeiro
              </button>
            )}
          </div>
        )}

        {(posts || []).map((post) => {
          const meta = STATUS_META[post.status] || STATUS_META.scheduled
          // o roxo #4F35E8 some no modo escuro — usa o token que clareia
          const badgeColor = post.status === 'scheduled' ? 'var(--color-primary)' : meta.color
          const main = post.networks[0]
          const Icon = NET_ICONS[main] ?? NET_ICONS.instagram
          const color = networkColor(main, theme)
          const extra = post.networks.length - 1
          return (
            <div key={post.id} className="recent-post">
              <span className="last-scheduled__net" style={{ background: `${color}18`, color }}>
                <Icon size={14} />
                {extra > 0 && <em>+{extra}</em>}
              </span>
              <div className="recent-post__info">
                <p title={post.title}>{post.title}</p>
                <div className="last-scheduled__meta">
                  <span
                    className="recent-post__badge"
                    style={{ background: `color-mix(in srgb, ${badgeColor} 14%, transparent)`, color: badgeColor }}
                  >
                    {meta.label}
                  </span>
                  <span title={`${PUBLISH_VERB[post.status] || 'Publica'} ${fmtWhen(post.publishAt)}`}>
                    {fmtWhen(post.publishAt)}
                    {post.recurrence && <LuRepeat size={10} className="last-scheduled__repeat" aria-label="Recorrente" />}
                  </span>
                  {post.scheduledAt && (
                    <span className="last-scheduled__ago" title="Quando entrou na fila">
                      · {timeAgo(post.scheduledAt)}
                    </span>
                  )}
                </div>
              </div>
              <PostMenu actions={actionsFor(post)} />
            </div>
          )
        })}
      </div>
    </motion.div>
  )
}
