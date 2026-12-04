import { useNavigate } from 'react-router-dom'
import {
  LuImage, LuVideo, LuLayoutGrid, LuFileText,
  LuEye, LuHeart, LuMessageCircle, LuRepeat,
} from 'react-icons/lu'
import StatusBadge from './StatusBadge'
import NetworkPills from './NetworkPills'
import PostMenu from './PostMenu'
import { STATUS_META, NETWORK_META } from '../../../../services/posts'
import { formatNumber } from '../../../../utils/number'

const TYPE_ICONS = {
  reel:     LuVideo,
  carousel: LuLayoutGrid,
  image:    LuImage,
  post:     LuFileText,
}

function formatDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

function relativeDate(iso, status) {
  if (!iso) return ''
  const d = new Date(iso)
  const date = d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  if (status === 'published') return `Publicado em ${date} · ${time}`
  if (status === 'scheduled') return `Agendado para ${date} · ${time}`
  if (status === 'failed')    return `Tentativa em ${date} · ${time}`
  if (status === 'pending')   return `Submetido em ${date} · ${time}`
  return `${date} · ${time}`
}

// Série recorrente: cada publicação agenda a próxima (ver Composer > Repetir)
function recurrenceLabel(recurrence, iso) {
  const d = iso ? new Date(iso) : null
  const valid = d && !Number.isNaN(d.getTime())
  if (recurrence === 'DAILY') return 'Repete todo dia'
  if (recurrence === 'WEEKLY') {
    if (!valid) return 'Repete toda semana'
    const weekday = d.toLocaleDateString('pt-BR', { weekday: 'long' })
    return `Repete ${[0, 6].includes(d.getDay()) ? 'todo' : 'toda'} ${weekday}`
  }
  if (recurrence === 'MONTHLY') return valid ? `Repete todo dia ${d.getDate()}` : 'Repete todo mês'
  return null
}

export default function PostListItem({ post, perms = {}, submitLabel, onAction, onReview, selected, onToggleSelect }) {
  const navigate = useNavigate()
  const TypeIcon = TYPE_ICONS[post.type] || LuFileText

  const dateRef =
    post.status === 'published' ? post.publishedAt :
    post.status === 'pending'   ? post.submittedAt :
    post.status === 'failed'    ? post.scheduledFor :
                                  post.scheduledFor

  // Clicar no título: quem revisa abre o drawer; o autor de um rascunho/rejeitado
  // abre o editor. Agendados/publicados não são editáveis (cancele antes).
  const handleTitleClick = () => {
    if (onReview) onReview()
    else if (perms.canEdit) navigate(`/dashboard/posts/${post.id}/editar`)
  }

  return (
    <div className={`post-row post-row--${post.status}${selected ? ' post-row--selected' : ''}`}>
      {/* Checkbox de seleção (bulk) */}
      {onToggleSelect && (
        <label className="post-row__select" onClick={e => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={selected}
            onChange={onToggleSelect}
          />
        </label>
      )}

      {/* Thumb / placeholder */}
      <div className="post-row__thumb">
        <TypeIcon size={22} />
      </div>

      {/* Body */}
      <div className="post-row__body">
        <div className="post-row__head">
          <h3 className="post-row__title" onClick={handleTitleClick}>{post.title}</h3>
          <StatusBadge status={post.status} />
        </div>
        <p className="post-row__content">{post.content}</p>
        {['processing', 'partial', 'failed'].includes(post.status) && (
          <ul className="post-row__platform-results">
            {(post.platforms || []).map(pl => <li key={pl.postPlatformId || pl.platform}>
              <strong>{NETWORK_META[pl.platform]?.label || pl.platform}:</strong>{' '}
              {STATUS_META[pl.status]?.label || pl.status}
              {pl.errorMessage && <span> — {pl.errorMessage}</span>}
            </li>)}
          </ul>
        )}
        <div className="post-row__meta">
          <NetworkPills networks={post.networks} size={13} />
          <span className="post-row__sep">·</span>
          <span className="post-row__date">{relativeDate(dateRef, post.status)}</span>
          {post.recurrence && (
            <>
              <span className="post-row__sep">·</span>
              <span className="post-row__recurrence">
                <LuRepeat size={12} aria-hidden="true" /> {recurrenceLabel(post.recurrence, post.scheduledFor)}
              </span>
            </>
          )}
          {post.author && (
            <>
              <span className="post-row__sep">·</span>
              <span className="post-row__author" title={post.author.email}>
                {post.author.name}
              </span>
            </>
          )}
        </div>

        {/* Métricas compactas só pra publicados */}
        {post.status === 'published' && post.metrics && (
          <div className="post-row__metrics">
            <span><LuEye size={12} /> {formatNumber(post.metrics.views)}</span>
            <span><LuHeart size={12} /> {formatNumber(post.metrics.likes)}</span>
            <span><LuMessageCircle size={12} /> {formatNumber(post.metrics.comments)}</span>
          </div>
        )}

        {/* Motivo da rejeição — o autor corrige e reenvia */}
        {post.status === 'rejected' && post.rejectionReason && (
          <div className="post-row__alert">
            <strong>{post.reviewedByName ? `${post.reviewedByName} pediu alterações: ` : 'Motivo: '}</strong>
            {post.rejectionReason}
          </div>
        )}

        {/* Razão da falha */}
        {post.status === 'failed' && post.failureReason && (
          <div className="post-row__alert">{post.failureReason}</div>
        )}
      </div>

      {/* Menu + botão de revisar (pra posts pending) */}
      <div className="post-row__actions">
        {onReview && (
          <button
            type="button"
            className="post-row__review-btn"
            onClick={onReview}
          >
            Revisar
          </button>
        )}
        <PostMenu
          post={post}
          perms={perms}
          submitLabel={submitLabel}
          onAction={(action) => onAction(action, post)}
        />
      </div>
    </div>
  )
}
