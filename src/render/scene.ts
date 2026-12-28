/** Convierte el plano en la lista de dibujo. */
import { emptyBox, grow, meters, p1, p2, pointAt, rotate, wallDir, wallLen } from '../model/geometry'
import type { Box } from '../model/geometry'
import type { Conn, Doc, Id, Label, Opening, Pt, Sym, Wall } from '../model/types'
import { SYMBOLS } from '../symbols/library'
import { connPath } from './connection'
import { textWidth } from './metrics'
import { CONN, ELEC, INK, INK_SOFT, PAPER } from './palette'
import { arc, closed, isText, line } from './prims'
import type { Node, PathPrim, Prim } from './prims'

export interface Item {
  id: Id
  node: Node
}

const isOpening = (e: { t: string }): e is Opening => e.t === 'door' || e.t === 'window'

/** Tramos macizos de una pared, descontando puertas y ventanas. */
function solids(w: Wall, holes: Opening[]): [number, number][] {
  const len = wallLen(w)
  let from = 0
  const out: [number, number][] = []
  for (const o of holes.slice().sort((a, b) => a.at - b.at)) {
    const s = Math.max(0, o.at - o.w / 2)
    const e = Math.min(len, o.at + o.w / 2)
    if (s > from + 0.1) out.push([from, s])
    from = Math.max(from, e)
  }
  if (len > from + 0.1) out.push([from, len])
  return out
}

function wallNode(w: Wall, holes: Opening[]): Node {
  const p: Prim[] = solids(w, holes).map(([s, e]) => {
    const a = pointAt(w, s)
    const b = pointAt(w, e)
    return { c: line(a.x, a.y, b.x, b.y), s: INK, w: w.th, cap: 'butt' }
  })
  return { p }
}

/** Remates en inglete donde coinciden los extremos de dos paredes. */
function joints(walls: Wall[]): Item[] {
  const ends: { p: Pt; d: Pt; th: number }[] = []
  for (const w of walls) {
    const d = wallDir(w)
    ends.push({ p: p1(w), d, th: w.th }, { p: p2(w), d: { x: -d.x, y: -d.y }, th: w.th })
  }
  const p: PathPrim[] = []
  for (let i = 0; i < ends.length; i++)
    for (let j = i + 1; j < ends.length; j++) {
      const a = ends[i]
      const b = ends[j]
      if (Math.abs(a.p.x - b.p.x) > 1 || Math.abs(a.p.y - b.p.y) > 1) continue
      const sharp = a.d.x * b.d.x + a.d.y * b.d.y > 0.75
      p.push({
        c: line(a.p.x + a.d.x, a.p.y + a.d.y, a.p.x, a.p.y, b.p.x + b.d.x, b.p.y + b.d.y),
        s: INK,
        w: Math.min(a.th, b.th),
        cap: 'butt',
        join: sharp ? 'round' : 'miter'
      })
    }
  return p.length ? [{ id: '#joints', node: { p } }] : []
}

function openingNode(o: Opening, w: Wall): Node {
  const d = wallDir(w)
  const m: Node['m'] = [w.x1, w.y1, (Math.atan2(d.y, d.x) * 180) / Math.PI, 1]
  const s = o.at - o.w / 2
  const e = o.at + o.w / 2
  const h = w.th / 2
  if (o.t === 'window') {
    return {
      m,
      p: [
        { c: closed(s, -h, e, -h, e, h, s, h), s: INK, w: 2, f: PAPER, join: 'miter' },
        { c: line(s, 0, e, 0), s: INK, w: 2 }
      ]
    }
  }
  const dir = o.side === 0 ? 1 : -1
  const hx = o.hinge === 0 ? s : e
  const face = h * dir
  // La hoja abierta y el cuarto de vuelta que recorre.
  const a0 = o.hinge === 0 ? 0 : 180
  const a1 = 90 * dir
  const sweep = o.hinge === 0 ? a1 : dir === 1 ? 90 : 270
  return {
    m,
    p: [
      { c: arc(hx, face, o.w, a0, sweep), s: INK_SOFT, w: 1.5, cap: 'butt' },
      { c: line(hx, face, hx, face + o.w * dir), s: INK, w: 4, cap: 'butt' }
    ]
  }
}

const NAME_SIZE = 32

/** Sitio del nombre de un símbolo: siempre derecho y pegado a su dibujo. */
export function nameBox(s: Sym): { cx: number; cy: number; w: number; h: number; size: number } | null {
  if (!s.name) return null
  const size = NAME_SIZE * s.k
  const w = textWidth(s.name, size, 600)
  const h = size * 0.8
  const d = SYMBOLS[s.s]
  const room = rotate({ x: 0, y: -1 }, s.rot)
  // Sin lado elegido, hacia la habitación si es de pared y a la derecha si es de techo.
  const u = s.nameAt
    ? { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 } }[s.nameAt]
    : d.mount === 'wall'
      ? room
      : { x: 1, y: 0 }
  const c = symCorners(s)
  const mid = { x: (c[0].x + c[2].x) / 2, y: (c[0].y + c[2].y) / 2 }
  const reach = Math.max(...c.map((p) => (p.x - mid.x) * u.x + (p.y - mid.y) * u.y))
  const far = reach + (Math.abs(u.x) * w) / 2 + (Math.abs(u.y) * h) / 2 + 5 * s.k
  let cx = mid.x + u.x * far
  let cy = mid.y + u.y * far
  if (d.mount === 'wall' && Math.abs(u.x * room.x + u.y * room.y) < 0.5) {
    // A un costado del mecanismo: que no se meta en la pared.
    const half = (Math.abs(room.x) * w) / 2 + (Math.abs(room.y) * h) / 2
    const over = 4 * s.k - ((cx - s.x) * room.x + (cy - s.y) * room.y - half)
    if (over > 0) {
      cx += room.x * over
      cy += room.y * over
    }
  }
  return { cx, cy, w, h, size }
}

function symNode(s: Sym): Node {
  const prims = SYMBOLS[s.s].prims
  const upright = prims.some(isText) ? prims.map((p) => (isText(p) && p.up ? { ...p, rot: -s.rot } : p)) : prims
  const draw: Node = { m: [s.x, s.y, s.rot, s.k], p: upright }
  const n = nameBox(s)
  if (!n) return draw
  return { g: [draw, { p: [{ t: s.name!, x: n.cx, y: n.cy, size: n.size, f: ELEC, a: 'middle', wt: 600, halo: n.size * 0.34 }] }] }
}

export const LINE_GAP = 1.15

function labelNode(l: Label): Node {
  const rows = l.text.split('\n')
  const top = (-(rows.length - 1) * l.size * LINE_GAP) / 2
  return {
    m: [l.x, l.y, l.rot === 90 ? -90 : 0, 1],
    p: rows.map((t, i) => ({
      t,
      x: 0,
      y: top + i * l.size * LINE_GAP,
      size: l.size,
      f: INK,
      a: 'middle' as const,
      wt: 600 as const,
      halo: l.size * 0.3
    }))
  }
}

export function labelSize(l: Label): { w: number; h: number } {
  const rows = l.text.split('\n')
  const w = Math.max(...rows.map((t) => textWidth(t, l.size, 600)))
  return { w, h: rows.length * l.size * LINE_GAP }
}

function connNode(c: Conn, a: Sym, b: Sym): Node {
  const st = CONN[c.kind]
  return { p: [{ c: connPath(c, a, b).c, s: st.color, w: 3, dash: st.dash, cap: 'round', join: 'round' }] }
}

function measureNode(w: Wall, mid: Pt): Node | null {
  const len = wallLen(w)
  if (len < 40) return null
  const d = wallDir(w)
  const c = pointAt(w, len / 2)
  // Por fuera: al lado contrario del centro del plano.
  let n = { x: -d.y, y: d.x }
  if (n.x * (c.x - mid.x) + n.y * (c.y - mid.y) < 0) n = { x: -n.x, y: -n.y }
  const off = w.th / 2 + 13
  let deg = (Math.atan2(d.y, d.x) * 180) / Math.PI
  if (deg > 90) deg -= 180
  if (deg <= -90) deg += 180
  return {
    m: [c.x + n.x * off, c.y + n.y * off, deg, 1],
    p: [{ t: meters(len), x: 0, y: 0, size: 16, f: INK_SOFT, a: 'middle', wt: 500 }]
  }
}

/**
 * Construye la escena y recuerda la de cada elemento, de modo que al arrastrar
 * solo cambian de identidad (y se repintan) los elementos afectados.
 */
export class SceneBuilder {
  private cache = new Map<Id, { deps: readonly unknown[]; item: Item }>()

  build(doc: Doc, measures: boolean): Item[] {
    const next = new Map<Id, { deps: readonly unknown[]; item: Item }>()
    const memo = (id: Id, deps: readonly unknown[], make: () => Node): Item => {
      const old = this.cache.get(id)
      const hit = old && old.deps.length === deps.length && old.deps.every((d, i) => d === deps[i])
      const entry = hit ? old : { deps, item: { id, node: make() } }
      next.set(id, entry)
      return entry.item
    }

    const walls: Wall[] = []
    const holes = new Map<Id, Opening[]>()
    const syms = new Map<Id, Sym>()
    const byId = new Map<Id, Wall>()
    for (const e of doc) {
      if (e.t === 'wall') {
        walls.push(e)
        byId.set(e.id, e)
      } else if (isOpening(e)) holes.set(e.wall, [...(holes.get(e.wall) ?? []), e])
      else if (e.t === 'sym') syms.set(e.id, e)
    }

    const base: Item[] = []
    const open: Item[] = []
    const conn: Item[] = []
    const sym: Item[] = []
    const text: Item[] = []
    const dims: Item[] = []

    for (const w of walls) {
      const h = holes.get(w.id) ?? []
      base.push(memo(w.id, [w, ...h], () => wallNode(w, h)))
    }
    const [j] = joints(walls)
    if (j) base.push(memo('#joints', walls, () => j.node))

    for (const e of doc) {
      if (isOpening(e)) {
        const w = byId.get(e.wall)
        if (w) open.push(memo(e.id, [e, w], () => openingNode(e, w)))
      } else if (e.t === 'conn') {
        const a = syms.get(e.a)
        const b = syms.get(e.b)
        if (a && b) conn.push(memo(e.id, [e, a, b], () => connNode(e, a, b)))
      } else if (e.t === 'sym') sym.push(memo(e.id, [e], () => symNode(e)))
      else if (e.t === 'text') text.push(memo(e.id, [e], () => labelNode(e)))
    }

    if (measures && walls.length) {
      const b = emptyBox()
      for (const w of walls) grow(grow(b, p1(w)), p2(w))
      const mid = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }
      for (const w of walls) {
        const node = measureNode(w, mid)
        if (node) dims.push({ id: `#m${w.id}`, node })
      }
    }

    this.cache = next
    return [...base, ...open, ...conn, ...sym, ...text, ...dims]
  }
}

/** Esquinas en el plano de la caja de un símbolo. */
export function symCorners(s: Sym, pad = 0): Pt[] {
  const b = SYMBOLS[s.s].box
  return (
    [
      [b.x0 - pad, b.y0 - pad],
      [b.x1 + pad, b.y0 - pad],
      [b.x1 + pad, b.y1 + pad],
      [b.x0 - pad, b.y1 + pad]
    ] as const
  ).map(([x, y]) => {
    const p = rotate({ x: x * s.k, y: y * s.k }, s.rot)
    return { x: p.x + s.x, y: p.y + s.y }
  })
}

/** Caja que ocupa todo lo dibujado. */
export function docBox(doc: Doc, measures = false): Box {
  const b = emptyBox()
  for (const e of doc) {
    if (e.t === 'wall') {
      const m = e.th / 2 + (measures ? 24 : 0)
      grow(grow(b, p1(e), m), p2(e), m)
    } else if (e.t === 'sym') {
      for (const p of symCorners(e)) grow(b, p)
      const n = nameBox(e)
      if (n) grow(grow(b, { x: n.cx - n.w / 2, y: n.cy - n.h / 2 }), { x: n.cx + n.w / 2, y: n.cy + n.h / 2 })
    } else if (e.t === 'text') {
      const s = labelSize(e)
      const [w, h] = e.rot === 90 ? [s.h, s.w] : [s.w, s.h]
      grow(grow(b, { x: e.x - w / 2, y: e.y - h / 2 }), { x: e.x + w / 2, y: e.y + h / 2 })
    } else if (e.t === 'conn') for (const p of e.pts) grow(b, p)
    else if (e.t === 'door') {
      const w = doc.find((o): o is Wall => o.t === 'wall' && o.id === e.wall)
      if (!w) continue
      const d = wallDir(w)
      const s = e.side === 0 ? 1 : -1
      const c = pointAt(w, e.at)
      const out = w.th / 2 + e.w
      const q = { x: c.x - d.y * s * out, y: c.y + d.x * s * out }
      for (const k of [-1, 1]) grow(b, { x: q.x + (d.x * k * e.w) / 2, y: q.y + (d.y * k * e.w) / 2 }, 2)
    }
  }
  return b
}


