/** Cálculo de los movimientos con ajuste. Funciones puras sobre el plano inicial. */
import { clamp, crossLines, dist, normDeg, p1, p2, projectOnWall, wallDir, wallLen } from '../model/geometry'
import {
  find,
  fitOpening,
  isJoined,
  mountOnWall,
  nearestWall,
  patch,
  setWallEnds,
  shiftWall,
  sideOf,
  symOf,
  translate,
  wallOf
} from '../model/ops'
import { roomAt } from '../model/rooms'
import type { Room } from '../model/rooms'
import { fineStep, snapPoint } from '../model/snap'
import type { Guide } from '../model/snap'
import type { Doc, Id, Opening, Pt, Sym, Wall } from '../model/types'
import { SYMBOLS } from '../symbols/library'

export interface Ctx {
  doc: Doc
  rooms: Room[]
  on: boolean
  k: number
  /** Paso de la cuadrícula en uso (cm). */
  step: number
  touch: boolean
}

export interface Drag {
  doc: Doc
  guides?: Guide[]
}

const near = (v: number, to: number, tol: number) => Math.abs(v - to) < tol
const round = (v: number, s: number) => Math.round(v / s) * s

/** Alinea un punto con el centro de su habitación, con otros símbolos o con la cuadrícula. */
export function snapFree(p: Pt, c: Ctx, skip?: Id): { p: Pt; guides: Guide[]; centered: boolean } {
  if (!c.on) return { p, guides: [], centered: false }
  const tol = (c.touch ? 9 : 6) / c.k
  const r = roomAt(c.rooms, p)
  const others = c.doc.filter((e): e is Sym => e.t === 'sym' && e.id !== skip && SYMBOLS[e.s].mount === 'free')
  const f = fineStep(c.step)
  const q = { x: round(p.x, f), y: round(p.y, f) }
  const refs: Pt[] = r ? [r.center, ...others] : others
  const gx = refs.find((o) => near(p.x, o.x, tol) && dist(o, p) < 1500)
  const gy = refs.find((o) => near(p.y, o.y, tol) && dist(o, p) < 1500)
  if (gx) q.x = gx.x
  if (gy) q.y = gy.y
  const guides: Guide[] = []
  if (gx && !near(gx.y, q.y, 1)) guides.push({ a: gx, b: q })
  if (gy && !near(gy.x, q.x, 1)) guides.push({ a: gy, b: q })
  const centered = !!r && near(q.x, r.center.x, 0.5) && near(q.y, r.center.y, 0.5)
  if (centered) guides.push({ a: { x: q.x - 60, y: q.y }, b: { x: q.x + 60, y: q.y } }, { a: { x: q.x, y: q.y - 60 }, b: { x: q.x, y: q.y + 60 } })
  return { p: q, guides, centered }
}

/** Posición de un símbolo: pegado a la pared si es de pared, alineado si es de techo. */
export function placeSym(s: Sym, raw: Pt, c: Ctx): { s: Sym; guides: Guide[] } {
  const { on: _on, ...bare } = s
  if (SYMBOLS[s.s].mount === 'wall') {
    const m = mountOnWall(c.doc, raw, (c.on ? (c.touch ? 26 : 18) : 8) / c.k)
    if (m) return { s: { ...bare, ...m }, guides: [] }
  }
  const f = snapFree(raw, c, s.id)
  return { s: { ...bare, x: f.p.x, y: f.p.y }, guides: f.guides }
}

export function dragWall(w: Wall, d: Pt, c: Ctx): Drag {
  const step = c.step
  const dir = wallDir(w)
  if (isJoined(c.doc, w)) {
    // Unida a otras: se desliza en perpendicular y las demás se estiran.
    const n = { x: -dir.y, y: dir.x }
    let m = d.x * n.x + d.y * n.y
    if (c.on) {
      const axis = Math.abs(dir.y) < 1e-3 ? 'y' : Math.abs(dir.x) < 1e-3 ? 'x' : null
      if (axis) {
        const from = axis === 'y' ? w.y1 : w.x1
        const sign = n[axis]
        const to = from + m * sign
        const tol = (c.touch ? 9 : 6) / c.k
        const line = c.doc.find((o): o is Wall => {
          if (o.t !== 'wall' || o.id === w.id) return false
          const od = wallDir(o)
          const v = axis === 'y' ? o.y1 : o.x1
          return Math.abs(od[axis]) < 1e-3 && near(v, to, tol) && !near(v, from, 1)
        })
        const snapped = line ? (axis === 'y' ? line.y1 : line.x1) : round(to, step)
        m = (snapped - from) * sign
      } else m = round(m, 5)
    }
    return { doc: shiftWall(c.doc, w.id, n.x * m, n.y * m) }
  }
  let dx = d.x
  let dy = d.y
  const skip = new Set([w.id])
  const o = { doc: c.doc, on: c.on, step, cmPerPx: 1 / c.k, touch: c.touch, skip }
  const a = snapPoint({ x: w.x1 + dx, y: w.y1 + dy }, o)
  const b = snapPoint({ x: w.x2 + dx, y: w.y2 + dy }, o)
  const pinned = (r: typeof a) => r.kind === 'end' || r.kind === 'wall'
  if (pinned(a) || (c.on && !pinned(b))) {
    dx = a.p.x - w.x1
    dy = a.p.y - w.y1
  } else if (pinned(b)) {
    dx = b.p.x - w.x2
    dy = b.p.y - w.y2
  }
  return { doc: shiftWall(c.doc, w.id, dx, dy), guides: pinned(b) ? [] : a.guides }
}

export function dragOpening(o: Opening, raw: Pt, c: Ctx): Drag {
  const n = nearestWall(c.doc, raw, 70 / c.k)
  if (!n || wallLen(n.w) < 30) return { doc: c.doc }
  const at = c.on ? round(n.at, 5) : n.at
  const side = o.t === 'door' && n.w.id !== o.wall ? sideOf(n.w, raw) : o.side
  return { doc: patch(c.doc, o.id, fitOpening({ ...o, wall: n.w.id, at, side }, n.w)) }
}

/** Mueve la selección desde su posición original según el arrastre `d`. */
export function dragSelection(sel: readonly Id[], d: Pt, c: Ctx): Drag {
  const e = sel.length === 1 ? find(c.doc, sel[0]) : undefined
  if (e?.t === 'wall') return dragWall(e, d, c)
  if (e?.t === 'door' || e?.t === 'window') {
    const w = wallOf(c.doc, e.wall)!
    const u = wallDir(w)
    return dragOpening(e, { x: w.x1 + u.x * e.at + d.x, y: w.y1 + u.y * e.at + d.y }, c)
  }
  if (e?.t === 'sym') {
    const r = placeSym(e, { x: e.x + d.x, y: e.y + d.y }, c)
    return { doc: c.doc.map((o) => (o.id === e.id ? r.s : o)), guides: r.guides }
  }
  if (e?.t === 'text') {
    const f = snapFree({ x: e.x + d.x, y: e.y + d.y }, c, e.id)
    return { doc: patch(c.doc, e.id, { x: f.p.x, y: f.p.y, auto: f.centered }), guides: f.guides }
  }
  const s = c.on ? fineStep(c.step) : 0
  return { doc: translate(c.doc, new Set(sel), s ? round(d.x, s) : d.x, s ? round(d.y, s) : d.y) }
}

/** Arrastre de un tirador. */
export function dragHandle(id: Id, key: string, p: Pt, c: Ctx): Drag & { dot?: Pt } {
  const e = find(c.doc, id)
  if (!e) return { doc: c.doc }
  if (e.t === 'wall') {
    const fixed = key === 'e1' ? p2(e) : p1(e)
    const r = snapPoint(p, {
      doc: c.doc,
      on: c.on,
      step: c.step,
      cmPerPx: 1 / c.k,
      touch: c.touch,
      from: fixed,
      skip: new Set([id])
    })
    // Con el ajuste activo, cambiar la longitud no tuerce la pared.
    let q = r.p
    const d = wallDir(e)
    if (c.on && r.kind !== 'end') {
      const x = crossLines(p1(e), p2(e), q, { x: q.x - d.y * 100, y: q.y + d.x * 100 })
      if (x && dist(x.p, q) < 24 / c.k) q = x.p
    }
    if (dist(q, fixed) < 10) return { doc: c.doc }
    return {
      doc: key === 'e1' ? setWallEnds(c.doc, id, q, fixed) : setWallEnds(c.doc, id, fixed, q),
      guides: r.guides,
      dot: q
    }
  }
  if (e.t === 'door' || e.t === 'window') {
    const w = wallOf(c.doc, e.wall)
    if (!w) return { doc: c.doc }
    const at = projectOnWall(p, w).at
    const v = c.on ? round(at, 5) : at
    const l = e.at - e.w / 2
    const r = e.at + e.w / 2
    const [a, b] = key === 'l' ? [Math.min(v, r - 30), r] : [l, Math.max(v, l + 30)]
    const lo = clamp(a, 0, wallLen(w))
    const hi = clamp(b, 0, wallLen(w))
    return { doc: patch(c.doc, id, { at: (lo + hi) / 2, w: Math.max(hi - lo, 20) }) }
  }
  if (e.t === 'sym') {
    const deg = (Math.atan2(p.y - e.y, p.x - e.x) * 180) / Math.PI + 90
    return { doc: patch(c.doc, id, { rot: normDeg(c.on ? round(deg, 15) : deg) }) }
  }
  if (e.t === 'conn') {
    const i = Number(key.slice(1))
    const f = fineStep(c.step)
    const q = c.on ? { x: round(p.x, f), y: round(p.y, f) } : p
    const pts = e.pts.slice()
    if (key[0] === 'a') pts.splice(i, 0, q)
    else pts[i] = q
    return { doc: patch(c.doc, id, { pts }), dot: q }
  }
  return { doc: c.doc }
}

/** Al soltar un codo sobre la línea recta entre sus vecinos, el codo desaparece. */
export function dropBend(doc: Doc, id: Id, index: number, tolCm: number): Doc {
  const e = find(doc, id)
  if (e?.t !== 'conn') return doc
  const a = symOf(doc, e.a)
  const b = symOf(doc, e.b)
  if (!a || !b) return doc
  const all: Pt[] = [a, ...e.pts, b]
  const seg = { x1: all[index].x, y1: all[index].y, x2: all[index + 2].x, y2: all[index + 2].y } as Wall
  if (projectOnWall(all[index + 1], seg).d > tolCm) return doc
  return patch(doc, id, { pts: e.pts.filter((_, i) => i !== index) })
}
