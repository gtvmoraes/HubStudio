import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { LuCheck, LuTriangleAlert, LuArrowRight } from 'react-icons/lu'
import './SubmitOverlay.css'

/**
 * Tela por cima do Composer enquanto o post é publicado/agendado.
 * phase: 'sending' (animação + etapa atual + progresso do upload),
 *        'success' (confirmação) ou 'error' (motivo + voltar pra corrigir).
 */
export default function SubmitOverlay({
  phase, title, message, step, progress = 0,
  onViewPosts, onClose,
}) {
  // Enquanto envia, avisa antes de fechar/recarregar a aba (o upload seria perdido)
  useEffect(() => {
    if (phase !== 'sending') return
    const warn = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [phase])

  // Esc só fecha quando não há envio em andamento
  useEffect(() => {
    if (phase !== 'error') return
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, onClose])

  const showBar = phase === 'sending' && progress > 0 && progress < 100

  return createPortal(
    <AnimatePresence>
      {phase && (
        <motion.div
          className="submit-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <motion.div
            className={`submit-overlay__card submit-overlay__card--${phase}`}
            role={phase === 'error' ? 'alertdialog' : 'status'}
            aria-live="polite"
            aria-busy={phase === 'sending'}
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          >
            <div className="submit-overlay__visual" aria-hidden="true">
              {phase === 'sending' && (
                <div className="submit-overlay__loader">
                  <span className="submit-overlay__ring" />
                  <span className="submit-overlay__ring submit-overlay__ring--2" />
                  <span className="submit-overlay__core">
                    {showBar ? `${progress}%` : <span className="submit-overlay__dots"><i /><i /><i /></span>}
                  </span>
                </div>
              )}
              {phase === 'success' && (
                <motion.span
                  className="submit-overlay__badge submit-overlay__badge--success"
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 16 }}
                >
                  <LuCheck size={34} strokeWidth={3} />
                </motion.span>
              )}
              {phase === 'error' && (
                <span className="submit-overlay__badge submit-overlay__badge--error">
                  <LuTriangleAlert size={30} />
                </span>
              )}
            </div>

            <h2 className="submit-overlay__title">{title}</h2>
            {message && <p className="submit-overlay__message">{message}</p>}

            {phase === 'sending' && (
              <>
                {step && <p className="submit-overlay__step">{step}</p>}
                {showBar && (
                  <div className="submit-overlay__bar">
                    <span style={{ transform: `scaleX(${progress / 100})` }} />
                  </div>
                )}
                <p className="submit-overlay__hint">Isso pode levar alguns instantes. Não feche esta página.</p>
              </>
            )}

            {phase === 'success' && (
              <>
                <button type="button" className="submit-overlay__btn submit-overlay__btn--primary" onClick={onViewPosts}>
                  Ver meus posts <LuArrowRight size={15} />
                </button>
                <span className="submit-overlay__redirect" aria-hidden="true"><span /></span>
              </>
            )}

            {phase === 'error' && (
              <button type="button" className="submit-overlay__btn" onClick={onClose} autoFocus>
                Voltar e corrigir
              </button>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}
