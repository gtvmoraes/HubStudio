import { useState, useRef, useEffect } from 'react'
import { LuX, LuHash, LuLoaderCircle, LuRefreshCw, LuCheck } from 'react-icons/lu'
import './CaptionIdeaModal.css'

/**
 * Hashtags a partir de um tema: a pessoa diz sobre o que é o post, a IA
 * (POST /ai/suggest-hashtags) sugere, e ela escolhe quais entram na legenda.
 * Usado quando ainda não há legenda escrita (do dashboard ou do Composer).
 */
export default function HashtagIdeaModal({ networkLabel, onGenerate, onSelect, onClose }) {
  const [topic, setTopic] = useState('')
  const [phase, setPhase] = useState('input') // 'input' | 'select'
  const [tags, setTags] = useState([])
  const [picked, setPicked] = useState(new Set())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const textareaRef = useRef(null)

  useEffect(() => {
    if (phase === 'input') textareaRef.current?.focus()
  }, [phase])

  const generate = async () => {
    if (!topic.trim() || loading) return
    setLoading(true)
    setError('')
    try {
      const result = await onGenerate(topic.trim())
      const list = (Array.isArray(result) ? result : [])
        .map(t => String(t).trim())
        .filter(Boolean)
        .map(t => (t.startsWith('#') ? t : `#${t}`))
      if (list.length === 0) throw new Error('A IA não sugeriu hashtags para esse tema. Tente descrever de outro jeito.')
      setTags(list)
      setPicked(new Set(list))   // todas marcadas: a pessoa desmarca o que não quer
      setPhase('select')
    } catch (err) {
      setError(err.message || 'Erro ao sugerir hashtags. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  const toggle = (tag) => setPicked(prev => {
    const next = new Set(prev)
    next.has(tag) ? next.delete(tag) : next.add(tag)
    return next
  })

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') onClose()
    if (phase === 'input' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); generate() }
  }

  return (
    <div className="caption-modal__overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="caption-modal" role="dialog" aria-modal="true" onKeyDown={handleKeyDown}>
        <button className="caption-modal__close" type="button" onClick={onClose} aria-label="Fechar">
          <LuX size={18} />
        </button>

        <div className="caption-modal__header">
          <LuHash size={22} className="caption-modal__icon" />
          <div>
            <h2>{phase === 'input' ? 'Sugerir hashtags com IA' : 'Escolha as hashtags'}</h2>
            <p>Para <strong>{networkLabel}</strong></p>
          </div>
        </div>

        {phase === 'input' && (
          <form onSubmit={(e) => { e.preventDefault(); generate() }}>
            <div className="caption-modal__field">
              <label htmlFor="hashtag-topic">Sobre o que é o post?</label>
              <textarea
                id="hashtag-topic"
                ref={textareaRef}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Ex: receita de bolo de cenoura fit para o café da manhã"
                rows={3}
                maxLength={500}
                disabled={loading}
              />
              <span className="caption-modal__counter">{topic.length} / 500</span>
            </div>

            {error && <p className="caption-modal__error">{error}</p>}

            <div className="caption-modal__actions">
              <button type="button" className="caption-modal__btn caption-modal__btn--ghost" onClick={onClose} disabled={loading}>
                Cancelar
              </button>
              <button type="submit" className="caption-modal__btn caption-modal__btn--primary" disabled={!topic.trim() || loading}>
                {loading
                  ? <><LuLoaderCircle size={15} className="caption-modal__spin" /> Sugerindo...</>
                  : <><LuHash size={15} /> Sugerir hashtags</>}
              </button>
            </div>

            <p className="caption-modal__hint">Ctrl+Enter para sugerir rapidamente</p>
          </form>
        )}

        {phase === 'select' && (
          <div>
            {loading ? (
              <div className="caption-modal__loading">
                <LuLoaderCircle size={22} className="caption-modal__spin" />
                <span>Sugerindo novas hashtags...</span>
              </div>
            ) : (
              <div className="caption-modal__tags" role="group" aria-label="Hashtags sugeridas">
                {tags.map(tag => {
                  const on = picked.has(tag)
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={on}
                      className={`caption-modal__tag${on ? ' caption-modal__tag--on' : ''}`}
                      onClick={() => toggle(tag)}
                    >
                      {on && <LuCheck size={12} />}
                      {tag}
                    </button>
                  )
                })}
              </div>
            )}

            {error && <p className="caption-modal__error">{error}</p>}

            <div className="caption-modal__actions caption-modal__actions--select">
              <button type="button" className="caption-modal__btn caption-modal__btn--ghost" onClick={generate} disabled={loading}>
                <LuRefreshCw size={14} /> Outras
              </button>
              <button type="button" className="caption-modal__btn caption-modal__btn--ghost" onClick={() => setPhase('input')} disabled={loading}>
                Voltar
              </button>
              <button
                type="button"
                className="caption-modal__btn caption-modal__btn--primary"
                onClick={() => onSelect(tags.filter(t => picked.has(t)))}
                disabled={loading || picked.size === 0}
              >
                <LuCheck size={15} /> Adicionar {picked.size > 0 ? picked.size : ''}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
