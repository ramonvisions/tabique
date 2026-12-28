/** Piezas pequeñas de interfaz que comparten las pantallas. */
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from './Icon'
import type { IconName } from './Icon'

export const WIDE = '(min-width: 900px) and (min-height: 520px)'

export function useMedia(q: string): boolean {
  const [ok, setOk] = useState(() => matchMedia(q).matches)
  useEffect(() => {
    const m = matchMedia(q)
    const f = () => setOk(m.matches)
    f()
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [q])
  return ok
}

interface ActProps {
  icon: IconName
  label: string
  onClick: () => void
  on?: boolean
  danger?: boolean
  disabled?: boolean
}

/** Botón con icono y texto debajo. */
export function Act({ icon, label, onClick, on, danger, disabled }: ActProps) {
  return (
    <button
      type="button"
      className={`acto${on ? ' activo' : ''}${danger ? ' peligro' : ''}`}
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon n={icon} size={22} />
      <span>{label}</span>
    </button>
  )
}

/** Botón que repite la acción mientras se mantiene pulsado. */
export function Hold({ label, children, onStep }: { label: string; children: ReactNode; onStep: () => void }) {
  const t = useRef(0)
  const step = useRef(onStep)
  step.current = onStep
  const stop = () => {
    clearTimeout(t.current)
    t.current = 0
  }
  useEffect(() => stop, [])
  const go = (wait: number) => {
    t.current = window.setTimeout(() => {
      step.current()
      go(90)
    }, wait)
  }
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(e) => {
        if (e.button) return
        step.current()
        go(420)
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          step.current()
        }
      }}
    >
      {children}
    </button>
  )
}

export function Stepper(p: { label: string; value: string; dec: () => void; inc: () => void; onEdit?: () => void }) {
  return (
    <div className="fila">
      <span className="rotulo">{p.label}</span>
      <div className="paso">
        <Hold label={`${p.label}: menos`} onStep={p.dec}>
          <Icon n="minus" size={20} />
        </Hold>
        {p.onEdit ? (
          <button type="button" className="valor" onClick={p.onEdit} aria-label={`${p.label}: ${p.value}. Escribir otro valor`}>
            {p.value}
          </button>
        ) : (
          <output className="valor">{p.value}</output>
        )}
        <Hold label={`${p.label}: más`} onStep={p.inc}>
          <Icon n="plus" size={20} />
        </Hold>
      </div>
    </div>
  )
}

export function Switch(p: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="fila conmuta">
      <span className="rotulo">
        {p.label}
        {p.hint && <small>{p.hint}</small>}
      </span>
      <input type="checkbox" role="switch" checked={p.on} onChange={(e) => p.onChange(e.target.checked)} />
    </label>
  )
}

export function Segmented<T extends string>(p: {
  label: string
  value: T
  options: { v: T; text: string; icon?: IconName }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="tramos" role="radiogroup" aria-label={p.label}>
      {p.options.map((o) => (
        <button key={o.v} type="button" role="radio" aria-checked={o.v === p.value} onClick={() => p.onChange(o.v)}>
          {o.icon && <Icon n={o.icon} size={20} />}
          {o.text}
        </button>
      ))}
    </div>
  )
}

/** Panel a pantalla completa en móvil y ventana centrada en ordenador. */
export function Page(p: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && p.onClose()
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('keydown', esc)
      back?.focus?.()
    }
    // Solo al montar: el cierre no cambia mientras el panel está abierto.
  }, [])
  return (
    <div className="velo" onPointerDown={(e) => e.target === e.currentTarget && p.onClose()}>
      <div ref={ref} className={`pagina ${p.className ?? ''}`} role="dialog" aria-modal="true" aria-label={p.title} tabIndex={-1}>
        <header>
          <h2>{p.title}</h2>
          <button type="button" className="cerrar" aria-label="Cerrar" onClick={p.onClose}>
            <Icon n="close" />
          </button>
        </header>
        {p.children}
      </div>
    </div>
  )
}
