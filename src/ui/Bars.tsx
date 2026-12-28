/** Barra superior y barra de herramientas. */
import type { Tool } from '../state/store'
import { chooseSymbol, fitView, redo, setTool, undo, zoomAt } from '../state/actions'
import { renameProject } from '../state/projects'
import { get, set, useStore } from '../state/store'
import { CATEGORIES, SYMBOLS } from '../symbols/library'
import { Icon } from './Icon'
import type { IconName } from './Icon'
import { SymIcon } from './Prims'
import { Switch } from './bits'

const SAVE_TEXT = {
  saved: 'Guardado',
  pending: 'Guardando…',
  error: 'Sin guardar, reintentando',
  volatile: 'Este navegador no guarda'
}

export function TopBar() {
  const name = useStore((s) => s.project.name)
  const save = useStore((s) => s.save)
  const canUndo = useStore((s) => s.past.length > 0)
  const canRedo = useStore((s) => s.future.length > 0)
  const rename = () =>
    set({
      dialog: {
        kind: 'text',
        title: 'Nombre del plano',
        value: name,
        ok: 'Cambiar nombre',
        done: (v) => void renameProject(get().project.id, v)
      }
    })
  return (
    <header className="barra-alta" data-bar="top">
      <button type="button" className="celda" onClick={() => set({ panel: 'projects', toast: null })} aria-label="Mis planos">
        <Icon n="plans" />
      </button>
      <button type="button" className="celda nombre" onClick={rename} title="Cambiar el nombre">
        <strong>{name}</strong>
        <small className={`estado ${save}`} role="status">
          {SAVE_TEXT[save]}
        </small>
      </button>
      <button type="button" className="celda" onClick={undo} disabled={!canUndo} aria-label="Deshacer">
        <Icon n="undo" />
      </button>
      <button type="button" className="celda" onClick={redo} disabled={!canRedo} aria-label="Rehacer">
        <Icon n="redo" />
      </button>
      <button type="button" className="celda exportar" onClick={() => set({ panel: 'export', toast: null })} aria-label="Exportar plano">
        <Icon n="share" />
        <span>Exportar</span>
      </button>
    </header>
  )
}

const TOOLS: { t: Tool; icon: IconName; short: string; long: string; key: string }[] = [
  { t: 'select', icon: 'select', short: 'Seleccionar', long: 'Seleccionar', key: 'V' },
  { t: 'ext', icon: 'ext', short: 'Pared', long: 'Pared exterior', key: 'P' },
  { t: 'int', icon: 'int', short: 'Tabique', long: 'Tabique interior', key: 'T' },
  { t: 'door', icon: 'door', short: 'Puerta', long: 'Puerta', key: 'U' },
  { t: 'window', icon: 'window', short: 'Ventana', long: 'Ventana', key: 'N' },
  { t: 'text', icon: 'text', short: 'Nombre', long: 'Nombre o texto', key: 'H' },
  { t: 'conn', icon: 'conn', short: 'Conexión', long: 'Conexión', key: 'C' },
  { t: 'erase', icon: 'erase', short: 'Borrar', long: 'Borrar', key: 'B' }
]
export const TOOL_KEYS = Object.fromEntries(TOOLS.map((t) => [t.key.toLowerCase(), t.t])) as Record<string, Tool>

/** Móvil: siete botones, todos a la vista. */
export function ToolBar() {
  const tool = useStore((s) => s.tool)
  const library = useStore((s) => s.panel === 'library')
  const sym = useStore((s) => s.symKey)
  const btn = (t: Tool) => {
    const d = TOOLS.find((x) => x.t === t)!
    return (
      <button key={t} type="button" className={tool === t && !library ? 'activo' : ''} aria-pressed={tool === t} onClick={() => setTool(t)}>
        <Icon n={d.icon} />
        <span>{d.short}</span>
      </button>
    )
  }
  const electric = tool === 'sym' || tool === 'conn'
  return (
    <nav className="herramientas" data-bar="tools" aria-label="Herramientas">
      {btn('select')}
      {btn('ext')}
      {btn('int')}
      {btn(tool === 'window' ? 'window' : 'door')}
      <button
        type="button"
        className={`electrico${electric || library ? ' activo' : ''}`}
        aria-pressed={electric}
        aria-expanded={library}
        onClick={() => set({ panel: library ? null : 'library' })}
      >
        {tool === 'sym' ? <SymIcon k={sym} size={26} /> : <Icon n="symbols" />}
        <span>Símbolos</span>
      </button>
      {btn('text')}
      {btn('erase')}
    </nav>
  )
}

/** Ordenador y tableta: herramientas y biblioteca siempre abiertas. */
export function SideBar() {
  const tool = useStore((s) => s.tool)
  const sym = useStore((s) => s.symKey)
  return (
    <aside className="lateral" data-bar="left" aria-label="Herramientas y símbolos">
      <div className="lista">
        {TOOLS.map((d) => (
          <button key={d.t} type="button" className={tool === d.t ? 'activo' : ''} aria-pressed={tool === d.t} onClick={() => setTool(d.t)}>
            <Icon n={d.icon} size={22} />
            <span>{d.long}</span>
            <kbd>{d.key}</kbd>
          </button>
        ))}
      </div>
      <LibraryGrid current={tool === 'sym' ? sym : null} />
    </aside>
  )
}

export function LibraryGrid({ current }: { current: string | null }) {
  return (
    <div className="biblioteca">
      {CATEGORIES.map((c) => (
        <section key={c.name}>
          <h3>{c.name}</h3>
          <div className="casillas">
            {c.keys.map((k) => (
              <button
                key={k}
                type="button"
                className={current === k ? 'activo' : ''}
                aria-pressed={current === k}
                title={SYMBOLS[k].name}
                onClick={() => chooseSymbol(k)}
              >
                <SymIcon k={k} />
                <span>{SYMBOLS[k].short}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

/** Botones flotantes de vista. */
export function ViewButtons({ wide }: { wide: boolean }) {
  const open = useStore((s) => s.panel === 'view')
  const v = useStore((s) => s.settings)
  const put = (p: Partial<typeof v>) => set({ settings: { ...get().settings, ...p } })
  const zoom = (f: number) => {
    const { w, h } = get().size
    zoomAt({ x: w / 2, y: h / 2 }, f)
  }
  return (
    <div className="vista">
      {open && (
        <div className="vista-panel" role="group" aria-label="Opciones de vista">
          <Switch label="Cuadrícula" on={v.grid} onChange={(grid) => put({ grid })} />
          <Switch label="Ajustar al dibujar" hint="Líneas rectas y alineadas" on={v.snap} onChange={(snap) => put({ snap })} />
          <Switch label="Medidas" hint="Longitud de cada pared" on={v.measures} onChange={(measures) => put({ measures })} />
        </div>
      )}
      {wide && (
        <>
          <button type="button" aria-label="Acercar" onClick={() => zoom(1.25)}>
            <Icon n="plus" />
          </button>
          <button type="button" aria-label="Alejar" onClick={() => zoom(0.8)}>
            <Icon n="minus" />
          </button>
        </>
      )}
      <button type="button" aria-label="Centrar el plano" onClick={fitView}>
        <Icon n="fit" />
      </button>
      <button type="button" aria-label="Cuadrícula, ajuste y medidas" aria-expanded={open} className={open ? 'activo' : ''} onClick={() => set({ panel: open ? null : 'view' })}>
        <Icon n="view" />
      </button>
    </div>
  )
}
