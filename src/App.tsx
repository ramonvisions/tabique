import { useEffect } from 'react'
import {
  closeNaming,
  copySelected,
  duplicateSelected,
  fitView,
  nudge,
  paste,
  redo,
  removeSelected,
  rotateBy,
  selectAll,
  selected,
  setFreeArea,
  setTool,
  undo
} from './state/actions'
import { get, set, useStore } from './state/store'
import { GridTag, SideBar, ToolBar, TOOL_KEYS, TopBar, ViewButtons } from './ui/Bars'
import { Canvas } from './ui/Canvas'
import { Export } from './ui/Export'
import { DialogBox, InstallHelp, LibrarySheet, Naming, Toast } from './ui/Panels'
import { Projects } from './ui/Projects'
import { Props, Strip } from './ui/Strip'
import { useMedia, WIDE } from './ui/bits'

/** Zona del lienzo libre de barras, medida sobre la interfaz real. */
function freeArea() {
  const { w, h } = get().size
  const a = { x0: 0, y0: 0, x1: w, y1: h }
  document.querySelectorAll<HTMLElement>('[data-bar]').forEach((el) => {
    const r = el.getBoundingClientRect()
    if (!r.width) return
    if (r.width > r.height) {
      if (r.top < h / 2) a.y0 = Math.max(a.y0, r.bottom)
      else a.y1 = Math.min(a.y1, r.top)
    } else if (r.left < w / 2) a.x0 = Math.max(a.x0, r.right)
    else a.x1 = Math.min(a.x1, r.left)
  })
  return a
}

function onKey(e: KeyboardEvent) {
  const s = get()
  const t = e.target as HTMLElement
  if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || s.dialog || (s.panel && s.panel !== 'view')) return
  const mod = e.ctrlKey || e.metaKey
  const k = e.key.toLowerCase()
  const run = (f: () => void) => {
    e.preventDefault()
    f()
  }
  if (mod) {
    if (k === 'z') run(e.shiftKey ? redo : undo)
    else if (k === 'y') run(redo)
    else if (k === 'c' && s.sel.length) run(copySelected)
    else if (k === 'v') run(paste)
    else if (k === 'd') run(duplicateSelected)
    else if (k === 'a') run(selectAll)
    return
  }
  if (e.altKey) return
  if (k === 'delete' || k === 'backspace') run(removeSelected)
  else if (k === 'escape') {
    if (s.wire) set({ wire: null, hud: null })
    else if (s.naming) closeNaming()
    else if (s.sel.length || s.room) set({ sel: [], multi: false, room: null })
    else setTool('select')
  } else if (k === 'r') run(() => selected().forEach((el) => rotateBy(el, 90)))
  else if (k === '0') run(fitView)
  else if (k.startsWith('arrow') && s.sel.length) {
    const d = e.shiftKey ? 50 : 5
    run(() => nudge(k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0, k === 'arrowup' ? -d : k === 'arrowdown' ? d : 0))
  } else if (TOOL_KEYS[k]) run(() => setTool(TOOL_KEYS[k]))
}

/** Ayuda para empezar sobre la hoja en blanco. */
function Blank() {
  const show = useStore((s) => s.ready && !s.doc.length && !s.draft && !s.panel && (s.tool === 'ext' || s.tool === 'int'))
  const rect = useStore((s) => s.wallMode === 'rect')
  if (!show) return null
  return (
    <div className="hoja-blanca" aria-hidden="true">
      <svg width="168" height="112" viewBox="0 0 168 112" fill="none">
        <path d="M14 98V14h140v84z" stroke="currentColor" strokeWidth="9" opacity=".12" />
        {rect ? (
          <path d="M14 14l140 84" stroke="currentColor" strokeWidth="2" strokeDasharray="5 6" />
        ) : (
          <path d="M9.5 14H154" stroke="currentColor" strokeWidth="9" />
        )}
        <circle cx={154} cy={rect ? 98 : 14} r="12" fill="#fff" stroke="#1450C8" strokeWidth="2.5" />
      </svg>
      <p>{rect ? 'Arrastra de esquina a esquina para dibujar las cuatro paredes' : 'Arrastra el dedo para dibujar la primera pared'}</p>
    </div>
  )
}

export function App() {
  const wide = useMedia(WIDE)
  const panel = useStore((s) => s.panel)
  const naming = useStore((s) => s.naming !== null)
  const dialog = useStore((s) => s.dialog !== null)

  useEffect(() => {
    setFreeArea(freeArea)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    requestAnimationFrame(fitView)
  }, [wide])

  return (
    <div className={wide ? 'app ancha' : 'app movil'}>
      <Canvas />
      <Blank />
      <TopBar />
      {wide && <SideBar />}
      {wide && <GridTag />}
      {wide && <ViewButtons wide />}
      {wide && <Props wide />}
      <Strip wide={wide} />
      {!wide && <ToolBar />}
      {naming && <Naming />}
      {!wide && panel === 'library' && <LibrarySheet />}
      {panel === 'projects' && <Projects />}
      {panel === 'export' && <Export />}
      {panel === 'install' && <InstallHelp />}
      {dialog && <DialogBox />}
      <Toast />
    </div>
  )
}
