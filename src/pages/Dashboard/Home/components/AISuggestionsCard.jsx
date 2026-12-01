import { motion } from 'framer-motion'
import { LuMessageSquare, LuTrendingUp, LuHash } from 'react-icons/lu'
import { dashFadeUp as fadeUp } from '../../../../styles/animations'

const shorten = (text, max = 70) => {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean
}

/**
 * Atalhos que abrem as ferramentas de IA do Composer (/ai/generate-caption e
 * /ai/suggest-hashtags). "Repetir o que funcionou" usa o post com mais
 * engajamento do período (GET /analytics/top-posts) como tema da nova legenda;
 * sem post com métrica, esse atalho não aparece.
 *
 * AGUARDANDO BACKEND: sugestões personalizadas de verdade (ex.: "você não posta
 * há 5 dias", "seu público reage mais a vídeos") precisam de um endpoint próprio.
 */
export default function AISuggestionsCard({ topPosts, onAction }) {
  const top = Array.isArray(topPosts) ? topPosts.find(p => p?.title?.trim()) : null

  const items = [
    {
      id: 'caption',
      icon: LuMessageSquare,
      label: 'Ideia de post',
      text: 'Sem ideia do que postar? Descreva o tema e a IA escreve a legenda pra você.',
      action: 'Gerar',
      intent: { ai: 'caption' },
    },
    top && {
      id: 'repeat',
      icon: LuTrendingUp,
      label: 'Repetir o que funcionou',
      text: (
        <>
          Seu post com mais engajamento no período foi “{shorten(top.title)}”
          {top.views && top.views !== '0' ? <> ({top.views} visualizações)</> : null}.
          Gere uma nova legenda nessa linha.
        </>
      ),
      action: 'Gerar',
      intent: { ai: 'caption', idea: top.title },
    },
    {
      id: 'hashtags',
      icon: LuHash,
      label: 'Hashtags',
      text: 'Diga o tema do post e a IA sugere as hashtags certas pra ele.',
      action: 'Sugerir',
      intent: { ai: 'hashtags' },
    },
  ].filter(Boolean)

  return (
    <motion.div
      className="chart-card"
      variants={fadeUp} initial="hidden" animate="visible" custom={2}
    >
      <div className="chart-card__header">
        <h3>Atalhos da IA</h3>
      </div>
      <div className="ai-suggestions">
        {items.map(s => {
          const Icon = s.icon
          return (
            <div key={s.id} className="ai-suggestion">
              <div className="ai-suggestion__icon"><Icon size={16} /></div>
              <div className="ai-suggestion__body">
                <span className="ai-suggestion__label">{s.label}</span>
                <p>{s.text}</p>
              </div>
              <button
                type="button"
                className="ai-suggestion__btn"
                onClick={() => onAction(s.intent)}
              >
                {s.action}
              </button>
            </div>
          )
        })}
      </div>
    </motion.div>
  )
}
