/** Biblioteca, nombres, instalación, diálogos y avisos. */
import { useEffect, useRef, useState } from 'react'
import { nameIdeas } from '../model/names'
import { find } from '../model/ops'
import { closeNaming, saveName, setTool, undo } from '../state/actions'
import { isIOS } from '../state/files'
import { get, set, useStore } from '../state/store'
import { SYMBOLS } from '../symbols/library'
import { LibraryGrid } from './Bars'
import { Icon } from './Icon'
import { Page } from './bits'
import { suggestions } from './Strip'

/** Biblioteca de símbolos en móvil: hoja inferior. */
export function LibrarySheet() {
  const tool = useStore((s) => s.tool)
  const sym = useStore((s) => s.symKey)
  const close = () => set({ panel: null })
  return (
    <>
      <div className="velo-ligero" onPointerDown={close} />
      <section className="hoja" role="dialog" aria-label="Símbolos eléctricos">
        <header>
          <h2>Símbolos</h2>
          <button type="button" className="ficha" onClick={() => setTool('conn')}>
            <Icon n="conn" size={20} />
            Dibujar conexión
          </button>
          <button type="button" className="cerrar" aria-label="Cerrar" onClick={close}>
            <Icon n="close" />
          </button>
        </header>
        <LibraryGrid current={tool === 'sym' ? sym : null} />
      </section>
    </>
  )
}

/**
 * Poner o cambiar un nombre. Va arriba para que el teclado del iPhone nunca lo
 * tape, y propone nombres para no tener que escribir.
 */
export function Naming() {
  const n = useStore((s) => s.naming)!
  const doc = useStore((s) => s.doc)
  const old = n.id ? find(doc, n.id) : undefined
  const sym = old?.t === 'sym' ? old : null
  const before = (old?.t === 'text' ? old.text : sym?.name) ?? ''
  const [v, setV] = useState(before)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    setV(before)
    if (before) ref.current?.select()
  }, [n, before])
  const list = sym ? nameIdeas(doc, sym) : suggestions(doc)
  return (
    <form
      className="nombrar"
      onSubmit={(e) => {
        e.preventDefault()
        saveName(v)
      }}
    >
      <div className="escribir">
        <input
          ref={ref}
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder="Escribe un nombre"
          aria-label={sym ? `Nombre de ${SYMBOLS[sym.s].name}` : 'Nombre de la habitación o texto'}
          autoCapitalize={sym ? 'sentences' : 'characters'}
          autoCorrect="off"
          enterKeyHint="done"
          maxLength={sym ? 40 : 80}
        />
        <button type="submit" className="principal">
          {before ? 'Cambiar' : 'Añadir'}
        </button>
        <button type="button" className="cerrar" aria-label="Cerrar" onClick={closeNaming}>
          <Icon n="close" />
        </button>
      </div>
      <div className="fichas">
        {sym && before && (
          <button type="button" className="ficha quitar" onClick={() => saveName('')}>
            Quitar nombre
          </button>
        )}
        {list.map((t) => (
          <button key={t} type="button" className="ficha" onClick={() => saveName(t)}>
            {t}
          </button>
        ))}
      </div>
    </form>
  )
}

export function DialogBox() {
  const d = useStore((s) => s.dialog)!
  const [v, setV] = useState(d.value ?? '')
  const ref = useRef<HTMLInputElement>(null)
  const ok = useRef<HTMLButtonElement>(null)
  const close = () => set({ dialog: null })
  useEffect(() => {
    if (d.kind === 'confirm') ok.current?.focus()
    else {
      ref.current?.focus()
      ref.current?.select()
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      close()
    }
    window.addEventListener('keydown', esc, true)
    return () => window.removeEventListener('keydown', esc, true)
  }, [d])
  return (
    <div className="velo alto" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <form
        className="dialogo"
        role={d.kind === 'confirm' ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-label={d.title}
        onSubmit={(e) => {
          e.preventDefault()
          close()
          d.done(v)
        }}
      >
        <h2>{d.title}</h2>
        {d.body && <p>{d.body}</p>}
        {d.kind !== 'confirm' && (
          <div className="campo">
            <input
              ref={ref}
              value={v}
              aria-label={d.title}
              inputMode={d.kind === 'number' ? 'decimal' : 'text'}
              enterKeyHint="done"
              autoCorrect="off"
              maxLength={60}
              onChange={(e) => setV(e.target.value)}
            />
            {d.unit && <span>{d.unit}</span>}
          </div>
        )}
        <div className="botones">
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button ref={ok} type="submit" className={d.danger ? 'principal peligro' : 'principal'}>
            {d.ok}
          </button>
        </div>
      </form>
    </div>
  )
}

export function Toast() {
  // Mientras se escribe un nombre, el aviso taparía el campo.
  const t = useStore((s) => (s.naming ? null : s.toast))
  return (
    <div className="aviso-zona" role="status" aria-live="polite">
      {t && (
        <div className="aviso" key={t.n}>
          {t.text}
          {t.undo && (
            <button
              type="button"
              onClick={() => {
                undo()
                set({ toast: null })
              }}
            >
              Deshacer
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** Cómo instalar la app. En iPhone no hay botón automático: hay que explicarlo. */
export function InstallHelp() {
  const close = () => set({ panel: get().doc.length ? 'projects' : null })
  return (
    <Page title="Instalar en el iPhone" onClose={close} className="instalar">
      <div className="cuerpo">
        <p>
          <strong>Hazlo antes de dibujar.</strong> La app instalada guarda sus planos aparte: los que hagas aquí, en Safari, no
          aparecerán en ella.
        </p>
        <ol>
          <li>
            Abre esta página en <strong>Safari</strong> y toca el botón <strong>Compartir</strong> <Icon n="share" size={20} />. Si no lo
            ves, está dentro del menú <strong>•••</strong> de la barra de direcciones.
          </li>
          <li>
            Baja por la lista y elige <strong>Añadir a pantalla de inicio</strong>.
          </li>
          <li>
            Si aparece un interruptor para abrirla como app web, déjalo activado. Toca <strong>Añadir</strong>.
          </li>
          <li>
            Abre <strong>Tabique</strong> desde su icono. Funciona también sin conexión.
          </li>
        </ol>
        <button type="button" className="principal ancho" onClick={close}>
          {isIOS ? 'Entendido' : 'Cerrar'}
        </button>
      </div>
    </Page>
  )
}
