import { useState, useEffect, useRef } from 'react'
import { LuRepeat, LuChevronDown, LuCheck } from 'react-icons/lu'

const pad = (n) => String(n).padStart(2, '0')

// Opções seguem a data escolhida: semanal repete no mesmo dia da semana,
// mensal no mesmo dia do mês, sempre no mesmo horário.
export const recurrenceOptions = (scheduledFor) => {
  const d = new Date(scheduledFor)
  const valid = !Number.isNaN(d.getTime())
  const time = valid ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : ''
  const weekday = valid ? d.toLocaleDateString('pt-BR', { weekday: 'long' }) : ''
  const at = valid ? `, às ${time}` : ''
  return [
    { value: '',        label: 'Não repetir', hint: 'Publica uma vez só' },
    { value: 'DAILY',   label: 'Todo dia',    hint: `Todos os dias${at}` },
    { value: 'WEEKLY',  label: 'Toda semana', hint: valid ? `Toda ${weekday}${at}` : 'No mesmo dia da semana' },
    { value: 'MONTHLY', label: 'Todo mês',    hint: valid ? `Todo dia ${d.getDate()}${at}` : 'No mesmo dia do mês' },
  ]
}

/**
 * Seletor de repetição do agendamento, no mesmo visual do DateTimePicker.
 * Substitui o <select> nativo, cuja lista aberta não aceita estilo.
 */
export default function RecurrenceSelect({ id, value, onChange, scheduledFor, openUpward = false }) {
  const wrapRef = useRef(null)
  const listRef = useRef(null)
  const [open, setOpen] = useState(false)
  const options = recurrenceOptions(scheduledFor)
  const current = options.find(o => o.value === value) || options[0]

  useEffect(() => {
    if (!open) return
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', onDown)
    // Foca a opção escolhida pra navegação por teclado começar dela
    listRef.current?.querySelector('[aria-selected="true"]')?.focus()
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const choose = (v) => { onChange(v); setOpen(false) }

  const onListKey = (e) => {
    const items = [...listRef.current.querySelectorAll('[role="option"]')]
    const i = items.indexOf(document.activeElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus() }
    else if (e.key === 'Escape' || e.key === 'Tab') { setOpen(false) }
  }

  return (
    <div className="recur" ref={wrapRef}>
      <button
        id={id}
        type="button"
        className={`recur__trigger${value ? ' recur__trigger--on' : ''}${open ? ' recur__trigger--open' : ''}`}
        onClick={() => setOpen(o => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <LuRepeat size={16} />
        <span className="recur__trigger-text">
          <strong>{current.label}</strong>
          {value && <em>{current.hint}</em>}
        </span>
        <LuChevronDown size={16} className="recur__chevron" />
      </button>

      {open && (
        <ul
          ref={listRef}
          className={`recur__menu${openUpward ? ' recur__menu--up' : ''}`}
          role="listbox"
          aria-labelledby={id}
          onKeyDown={onListKey}
        >
          {options.map(o => {
            const active = o.value === current.value
            return (
              <li
                key={o.value || 'none'}
                role="option"
                aria-selected={active}
                tabIndex={-1}
                className={`recur__option${active ? ' recur__option--active' : ''}`}
                onClick={() => choose(o.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(o.value) } }}
              >
                <span className="recur__option-text">
                  <strong>{o.label}</strong>
                  <em>{o.hint}</em>
                </span>
                {active && <LuCheck size={16} className="recur__check" />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
