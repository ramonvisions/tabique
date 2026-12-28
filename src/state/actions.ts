/** Acciones de la aplicación sobre el estado. */
import { clamp, isEmpty, normDeg, pointAt, wallDir, wallLen } from '../model/geometry'
import type { Box } from '../model/geometry'
import {
  duplicateOffset,
  find,
  fitOpening,
  insertCopies,
  patch,
  pick,
  recenterLabels,
  remove,
  setWallEnds,
  shiftWall,
  translate,
  wallOf
} from '../model/ops'
import { findRooms } from '../model/rooms'
import type { Room } from '../model/rooms'
import { LABEL_SIZE, uid } from '../model/types'
import type { Doc, El, Id, Label, Opening, Pt, SymKey, Wall } from '../model/types'
import { docBox } from '../render/scene'
import { get, set } from './store'
import type { Tool } from './store'

const HISTORY = 200

let lastTag = ''
let lastAt = 0

/**
 * Guarda un plano nuevo en el historial. Los cambios seguidos con la misma
 * etiqueta (pulsar varias veces "+") cuentan como un único paso de deshacer.
 */
export function commit(doc: Doc, extra: Partial<ReturnType<typeof get>> = {}, tag = ''): void {
  const s = get()
  if (doc === s.doc) return set({ draft: null, hud: null, ...extra })
  const t = Date.now()
  const merge = tag !== '' && tag === lastTag && t - lastAt < 900 && s.past.length > 0
  lastTag = tag
  lastAt = t
  const next = recenterLabels(doc)
  set({
    doc: next,
    draft: null,
    hud: null,
    past: merge ? s.past : [...s.past.slice(-HISTORY + 1), s.doc],
    future: [],
    ...extra
  })
}

function travel(from: 'past' | 'future') {
  const s = get()
  const stack = s[from]
  if (!stack.length) return
  const doc = stack[stack.length - 1]
  const ids = new Set(doc.map((e) => e.id))
  lastTag = ''
  set({
    doc,
    draft: null,
    hud: null,
    naming: null,
    wire: null,
    past: from === 'past' ? stack.slice(0, -1) : [...s.past, s.doc],
    future: from === 'past' ? [...s.future, s.doc] : stack.slice(0, -1),
    sel: s.sel.filter((id) => ids.has(id))
  })
}
export const undo = () => travel('past')
export const redo = () => travel('future')

let toastN = 0
export function toast(text: string, undoable = false): void {
  const n = ++toastN
  set({ toast: { text, undo: undoable, n } })
  setTimeout(() => get().toast?.n === n && set({ toast: null }), undoable ? 5000 : 3200)
}

// ------------------------------------------------------------- Herramientas

export function setTool(tool: Tool): void {
  const s = get()
  const keep = tool === 'select' && s.tool !== 'conn'
  set({
    tool,
    sel: keep ? s.sel : [],
    room: null,
    multi: false,
    props: false,
    naming: null,
    wire: null,
    draft: null,
    hud: null,
    panel: null
  })
}

export function chooseSymbol(key: SymKey): void {
  const r = get().recents
  // Los recientes no cambian de sitio si el símbolo ya está a la vista.
  setTool('sym')
  set({ symKey: key, recents: r.includes(key) ? r : [key, ...r].slice(0, 4) })
}

/** Empieza una conexión desde el símbolo seleccionado. */
export function connectFrom(id: Id): void {
  setTool('conn')
  set({ wire: { from: id, pts: [] } })
}

export const select = (ids: readonly Id[]) => set({ sel: ids, room: null, naming: null })

// ----------------------------------------------------------------- Selección

export const selected = (): El[] => {
  const s = get()
  return s.sel.flatMap((id) => find(s.doc, id) ?? [])
}

export function removeSelected(): void {
  const s = get()
  if (!s.sel.length) return
  const n = s.sel.length
  commit(remove(s.doc, s.sel), { sel: [], multi: false, props: false })
  toast(n > 1 ? `${n} elementos eliminados` : 'Elemento eliminado', true)
}

export function copySelected(): void {
  const s = get()
  const els = pick(s.doc, new Set(s.sel))
  if (!els.length) return
  set({ clipboard: els })
  toast('Copiado')
}

let pastes = 0
export function paste(): void {
  const s = get()
  if (!s.clipboard.length) return
  pastes++
  // Si lo copiado no se ve en pantalla, se pega en el centro.
  const b = docBox(s.clipboard)
  let d = { x: 50 * (((pastes - 1) % 5) + 1), y: 50 * (((pastes - 1) % 5) + 1) }
  if (!isEmpty(b)) {
    const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }
    const scr = { x: c.x * s.view.k + s.view.x, y: c.y * s.view.k + s.view.y }
    if (scr.x < 0 || scr.y < 0 || scr.x > s.size.w || scr.y > s.size.h) {
      const m = toWorld({ x: s.size.w / 2, y: s.size.h / 2 })
      d = { x: Math.round((m.x - c.x) / 10) * 10, y: Math.round((m.y - c.y) / 10) * 10 }
    }
  }
  const r = insertCopies(s.doc, s.clipboard, d.x, d.y)
  if (!r.ids.length) return toast('No se puede pegar aquí')
  commit(r.doc, { sel: r.ids, tool: 'select', room: null })
}

export function duplicateSelected(): void {
  const s = get()
  const els = pick(s.doc, new Set(s.sel))
  if (!els.length) return
  const o = duplicateOffset(s.doc, els)
  const r = insertCopies(s.doc, els, o.x, o.y)
  // La copia de un mecanismo pegado a la pared sigue pegada a ella.
  let doc = r.doc
  if (els.length === 1 && els[0].t === 'sym' && els[0].on) doc = patch(doc, r.ids[0], { on: els[0].on })
  commit(doc, { sel: r.ids, multi: false })
}

export function selectAll(): void {
  const s = get()
  set({ sel: s.doc.filter((e) => e.t !== 'conn').map((e) => e.id), tool: 'select', multi: true, room: null })
}

export function nudge(dx: number, dy: number): void {
  const s = get()
  if (!s.sel.length) return
  const el = s.sel.length === 1 ? find(s.doc, s.sel[0]) : null
  let doc: Doc
  if (el?.t === 'door' || el?.t === 'window') {
    const w = wallOf(s.doc, el.wall)
    if (!w) return
    const d = wallDir(w)
    doc = patch(s.doc, el.id, fitOpening({ ...el, at: el.at + d.x * dx + d.y * dy }, w))
  } else if (el?.t === 'wall') doc = shiftWall(s.doc, el.id, dx, dy)
  else doc = translate(s.doc, new Set(s.sel), dx, dy)
  commit(doc, {}, `nudge:${s.sel.join()}`)
}

// --------------------------------------------------------------- Propiedades

const update = (el: El, p: Partial<El>, field: string) => commit(patch(get().doc, el.id, p), {}, `${field}:${el.id}`)

export const rotateBy = (el: El, deg: number) => {
  if (el.t === 'sym') update(el, { rot: normDeg(el.rot + deg) }, 'rot')
  else if (el.t === 'text') update(el, { rot: el.rot === 90 ? 0 : 90 }, 'rot')
}

export function resizeBy(el: El, dir: 1 | -1): void {
  if (el.t === 'sym') {
    const k = clamp(Math.round((el.k + dir * 0.1) * 10) / 10, 0.4, 3)
    set({ symScale: k })
    update(el, { k }, 'k')
  } else if (el.t === 'text') update(el, { size: clamp(el.size + dir * 4, 12, 120) }, 'size')
  else if (el.t === 'wall') update(el, { th: clamp(el.th + dir * 2, 4, 60) }, 'th')
  else if (el.t === 'door' || el.t === 'window') setOpeningWidth(el, el.w + dir * 10)
}

export function setOpeningWidth(el: Opening, width: number): void {
  const w = wallOf(get().doc, el.wall)
  if (!w || !Number.isFinite(width)) return
  update(el, fitOpening({ ...el, w: clamp(width, 30, 600) }, w), 'w')
}

/** Cambia la longitud conservando el inicio de la pared. */
export function setWallLength(w: Wall, len: number): void {
  if (!Number.isFinite(len)) return
  const l = clamp(len, 10, 10000)
  if (Math.abs(l - wallLen(w)) < 0.01) return
  commit(setWallEnds(get().doc, w.id, { x: w.x1, y: w.y1 }, pointAt(w, l)), {}, `len:${w.id}`)
}

export const change = (el: El, p: Partial<El>) => commit(patch(get().doc, el.id, p))

// -------------------------------------------------------------- Habitaciones

let roomsFor: Doc | null = null
let roomsOf: Room[] = []
/** Habitaciones cerradas del plano (calculadas una vez por versión). */
export function rooms(doc: Doc): Room[] {
  if (doc !== roomsFor) {
    roomsFor = doc
    roomsOf = findRooms(doc)
  }
  return roomsOf
}

/** Con la herramienta Nombre no se deja nada elegido: se va de uno a otro. */
const afterNaming = () => ({ naming: null, room: null, sel: get().tool === 'text' ? [] : get().sel })
export const closeNaming = () => set(afterNaming())

export function saveName(text: string): void {
  const s = get()
  const n = s.naming
  if (!n) return
  const t = text.replace(/\s+$/g, '').slice(0, 80)
  const old = n.id ? find(s.doc, n.id) : undefined
  if (old?.t === 'sym') return commit(patch(s.doc, old.id, { name: t.trim().slice(0, 40) || undefined }), afterNaming())
  if (n.id) {
    if (!t) commit(remove(s.doc, [n.id]), { naming: null, sel: [] })
    else commit(patch(s.doc, n.id, { text: t }), afterNaming())
    return
  }
  if (!t) return set({ naming: null })
  const l: Label = { id: uid(), t: 'text', x: n.at.x, y: n.at.y, text: t, size: LABEL_SIZE, rot: 0 }
  if (n.auto) l.auto = true
  commit([...s.doc, l], { naming: null, room: null, sel: s.tool === 'select' ? [l.id] : [] })
}

// --------------------------------------------------------------------- Vista

export function toWorld(p: Pt): Pt {
  const { x, y, k } = get().view
  return { x: (p.x - x) / k, y: (p.y - y) / k }
}

export const ZOOM = { min: 0.04, max: 8 }

export function zoomAt(p: Pt, factor: number): void {
  const v = get().view
  const k = clamp(v.k * factor, ZOOM.min, ZOOM.max)
  const f = k / v.k
  set({ view: { k, x: p.x - (p.x - v.x) * f, y: p.y - (p.y - v.y) * f } })
}

/** Zona del lienzo que no tapan las barras. La mide la interfaz. */
let freeArea: () => { x0: number; y0: number; x1: number; y1: number } = () => {
  const { w, h } = get().size
  return { x0: 0, y0: 0, x1: w, y1: h }
}
export const setFreeArea = (f: typeof freeArea) => {
  freeArea = f
}

/** Centra el plano y ajusta el zoom para verlo entero. */
export function fitView(): void {
  const s = get()
  const a = freeArea()
  const w = Math.max(a.x1 - a.x0, 50)
  const h = Math.max(a.y1 - a.y0, 50)
  const b = docBox(s.doc, s.settings.measures)
  const cx = (a.x0 + a.x1) / 2
  const cy = (a.y0 + a.y1) / 2
  if (isEmpty(b)) {
    // Hoja en blanco: caben unos 11 metros de ancho.
    const k = clamp(Math.min(w, h) / 1100, 0.3, 0.9)
    return set({ view: { k, x: cx, y: cy } })
  }
  const m = Math.min(28, w * 0.07)
  const k = clamp(Math.min((w - m * 2) / Math.max(b.x1 - b.x0, 1), (h - m * 2) / Math.max(b.y1 - b.y0, 1)), ZOOM.min, 1.6)
  set({ view: view(b, k, cx, cy) })
}

const view = (b: Box, k: number, cx: number, cy: number) => ({
  k,
  x: cx - ((b.x0 + b.x1) / 2) * k,
  y: cy - ((b.y0 + b.y1) / 2) * k
})
