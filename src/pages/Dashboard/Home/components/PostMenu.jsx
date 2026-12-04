import { useState, useEffect, useRef } from 'react'
import { LuEllipsisVertical } from 'react-icons/lu'

// Dropdown de ações de um post. Quem usa decide quais ações cabem (conforme
// status e permissões): `actions` = [{ id, label, Icon, onClick, danger }].
export default function PostMenu({ actions }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', handler)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', handler)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!actions?.length) return null

  return (
    <div className="post-menu" ref={ref}>
      <button
        type="button"
        className="recent-post__more"
        onClick={() => setOpen(o => !o)}
        aria-label="Opções do post"
        aria-expanded={open}
      >
        <LuEllipsisVertical size={16} />
      </button>
      {open && (
        <div className="post-menu__dropdown" role="menu">
          {actions.map(({ id, label, Icon, onClick, danger }) => (
            <button
              key={id}
              type="button"
              role="menuitem"
              className={danger ? 'post-menu__danger' : undefined}
              onClick={() => { setOpen(false); onClick() }}
            >
              {Icon && <Icon size={14} />} {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
