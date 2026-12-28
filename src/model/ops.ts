/**
 * Operaciones puras sobre el plano: reciben un plano y devuelven otro nuevo.
 */
import {
  clamp,
  dist,
  p1,
  p2,
  pointAt,
  projectOnWall,
  wallDir,
  wallLen,
  normDeg
} from './geometry'
import { nextName } from './names'
import { findRooms, roomAt } from './rooms'
import { DOOR_W, uid, WALL_TH, WINDOW_W } from './types'
import type { Doc, El, Id, Label, Opening, Pt, Sym, SymKey, Wall, WallKind } from './types'

export const find = (doc: Doc, id: Id) => doc.find((e) => e.id === id)
export const wallOf = (doc: Doc, id: Id) => doc.find((e): e is Wall => e.t === 'wall' && e.id === id)
export const symOf = (doc: Doc, id: Id) => doc.find((e): e is Sym => e.t === 'sym' && e.id === id)

export function patch(doc: Doc, id: Id, p: Partial<El>): Doc {
  return doc.map((e) => (e.id === id ? ({ ...e, ...p } as El) : e))
}

// ---------------------------------------------------------------- Paredes

export function makeWall(a: Pt, b: Pt, kind: WallKind): Wall {
  return { id: uid(), t: 'wall', kind, x1: a.x, y1: a.y, x2: b.x, y2: b.y, th: WALL_TH[kind] }
}

/**
 * Pared que cierra una habitación entre dos esquinas que no están del todo a
 * escuadra (lo normal dibujando con el dedo): en vez de dejarla torcida,
 * alarga o acorta la pared vecina lo justo para que quede recta.
 */
export function closeSquare(doc: Doc, w: Wall, tol: number): Doc {
  const a = p1(w)
  const b = p2(w)
  const dx = Math.abs(a.x - b.x)
  const dy = Math.abs(a.y - b.y)
  const axis = dx > 0.5 && dx <= tol && dx < dy * 0.2 ? 'x' : dy > 0.5 && dy <= tol && dy < dx * 0.2 ? 'y' : null
  if (!axis) return [...doc, w]
  const other = axis === 'x' ? 'y' : 'x'
  for (const [from, to] of [
    [a, b],
    [b, a]
  ]) {
    const at = doc.filter((o): o is Wall => o.t === 'wall' && (dist(p1(o), from) < 1 || dist(p2(o), from) < 1))
    // Solo si las paredes de esa esquina se pueden estirar sin torcerse.
    if (!at.length || !at.every((o) => Math.abs(p1(o)[other] - p2(o)[other]) < 0.5)) continue
    const moved = { ...from, [axis]: to[axis] }
    let out = doc
    for (const o of at) {
      const first = dist(p1(o), from) < 1
      out = setWallEnds(out, o.id, first ? moved : p1(o), first ? p2(o) : moved)
    }
    const [m, n] = from === a ? [moved, b] : [a, moved]
    return [...out, { ...w, x1: m.x, y1: m.y, x2: n.x, y2: n.y }]
  }
  return [...doc, w]
}

/**
 * Cuatro paredes a partir de dos esquinas opuestas. Los lados que caen sobre
 * paredes que ya existen no se repiten.
 */
export function makeRect(doc: Doc, a: Pt, b: Pt, kind: WallKind): Wall[] {
  const c = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }]
  const out: Wall[] = []
  for (let i = 0; i < 4; i++) {
    const s = c[i]
    const e = c[(i + 1) % 4]
    for (const [m, n] of uncovered(doc, s, e)) out.push(makeWall(m, n, kind))
  }
  return out
}

/** Tramos del segmento a-b que no están ya tapados por otra pared. */
function uncovered(doc: Doc, a: Pt, b: Pt): [Pt, Pt][] {
  const len = dist(a, b)
  if (len < 1) return []
  let free: [number, number][] = [[0, len]]
  for (const w of doc) {
    if (w.t !== 'wall') continue
    const u = lineDist(p1(w), a, b)
    const v = lineDist(p2(w), a, b)
    if (Math.max(Math.abs(u.d), Math.abs(v.d)) > 3) continue
    const lo = Math.min(u.at, v.at)
    const hi = Math.max(u.at, v.at)
    free = free.flatMap(([s, e]): [number, number][] => {
      if (hi <= s || lo >= e) return [[s, e]]
      const r: [number, number][] = []
      if (lo - s > 5) r.push([s, lo])
      if (e - hi > 5) r.push([hi, e])
      return r
    })
  }
  const at = (t: number): Pt => ({ x: a.x + ((b.x - a.x) * t) / len, y: a.y + ((b.y - a.y) * t) / len })
  return free.map(([s, e]) => [at(s), at(e)])
}

function lineDist(p: Pt, a: Pt, b: Pt) {
  const l = dist(a, b)
  const dx = (b.x - a.x) / l
  const dy = (b.y - a.y) / l
  return { at: (p.x - a.x) * dx + (p.y - a.y) * dy, d: (p.x - a.x) * dy - (p.y - a.y) * dx }
}

/** Cambia los extremos de una pared dejando sus puertas y ventanas donde estaban. */
export function setWallEnds(doc: Doc, id: Id, a: Pt, b: Pt): Doc {
  const old = wallOf(doc, id)
  if (!old) return doc
  const next: Wall = { ...old, x1: a.x, y1: a.y, x2: b.x, y2: b.y }
  return doc.map((e) => {
    if (e.id === id) return next
    if ((e.t === 'door' || e.t === 'window') && e.wall === id)
      return fitOpening({ ...e, at: projectOnWall(pointAt(old, e.at), next).at }, next)
    return e
  })
}

/** Mantiene el hueco dentro de su pared. */
export function fitOpening(o: Opening, w: Wall): Opening {
  const len = wallLen(w)
  const width = Math.min(o.w, Math.max(len - 4, 10))
  return { ...o, w: width, at: clamp(o.at, width / 2, Math.max(len - width / 2, width / 2)) }
}

/** Extremos de otras paredes que tocan esta y deben seguirla al moverla. */
export function attachedEnds(doc: Doc, w: Wall): { id: Id; end: 1 | 2 }[] {
  const out: { id: Id; end: 1 | 2 }[] = []
  for (const o of doc) {
    if (o.t !== 'wall' || o.id === w.id) continue
    const a = projectOnWall(p1(o), w).d < 4
    const b = projectOnWall(p2(o), w).d < 4
    // Si toca con los dos extremos es que va encima: también se mueve entera.
    if (a) out.push({ id: o.id, end: 1 })
    if (b) out.push({ id: o.id, end: 2 })
  }
  return out
}

/** ¿Está unida a otras paredes, ella o alguna a ella? */
export function isJoined(doc: Doc, w: Wall): boolean {
  if (attachedEnds(doc, w).length) return true
  return doc.some(
    (o) => o.t === 'wall' && o.id !== w.id && (projectOnWall(p1(w), o).d < 4 || projectOnWall(p2(w), o).d < 4)
  )
}

/** Desplaza una pared arrastrando las que están unidas y lo que tiene pegado. */
export function shiftWall(doc: Doc, id: Id, dx: number, dy: number): Doc {
  const w = wallOf(doc, id)
  if (!w) return doc
  const ends = attachedEnds(doc, w)
  let out: Doc = doc.map((e) => {
    if (e.id === id) return { ...w, x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy }
    if (e.t === 'sym' && e.on === id) return { ...e, x: e.x + dx, y: e.y + dy }
    return e
  })
  for (const oid of new Set(ends.map((e) => e.id))) {
    const o = wallOf(doc, oid)!
    const a = p1(o)
    const b = p2(o)
    if (ends.some((e) => e.id === oid && e.end === 1)) {
      a.x += dx
      a.y += dy
    }
    if (ends.some((e) => e.id === oid && e.end === 2)) {
      b.x += dx
      b.y += dy
    }
    if (dist(a, b) > 5) out = setWallEnds(out, oid, a, b)
  }
  return out
}

// ------------------------------------------------------- Puertas y ventanas

/** Pared más cercana a un punto, contando su grosor. */
export function nearestWall(doc: Doc, p: Pt, max: number): { w: Wall; at: number; d: number } | null {
  let best: { w: Wall; at: number; d: number } | null = null
  for (const w of doc) {
    if (w.t !== 'wall') continue
    const q = projectOnWall(p, w)
    const d = Math.max(0, q.d - w.th / 2)
    if (d <= max && (!best || d < best.d)) best = { w, at: q.at, d }
  }
  return best
}

/** Lado de la pared en el que está el punto: 0 hacia la normal, 1 al contrario. */
export function sideOf(w: Wall, p: Pt): 0 | 1 {
  const d = wallDir(w)
  return -d.y * (p.x - w.x1) + d.x * (p.y - w.y1) >= 0 ? 0 : 1
}

export function makeOpening(doc: Doc, t: 'door' | 'window', p: Pt, max: number, step: number): Opening | null {
  const n = nearestWall(doc, p, max)
  if (!n || wallLen(n.w) < 30) return null
  const at = step ? Math.round(n.at / step) * step : n.at
  return fitOpening(
    { id: uid(), t, wall: n.w.id, at, w: t === 'door' ? DOOR_W : WINDOW_W, hinge: 0, side: sideOf(n.w, p) },
    n.w
  )
}

// ----------------------------------------------------------------- Símbolos

/** Coloca un punto sobre la cara de la pared más próxima, mirando a la habitación. */
export function mountOnWall(doc: Doc, p: Pt, max: number): { x: number; y: number; rot: number; on: Id } | null {
  const n = nearestWall(doc, p, max)
  if (!n) return null
  const { w } = n
  const d = wallDir(w)
  const s = sideOf(w, p) === 0 ? 1 : -1
  const nx = -d.y * s
  const ny = d.x * s
  const q = pointAt(w, n.at)
  // Los símbolos miran hacia -y: el giro lleva -y a la normal.
  const rot = normDeg((Math.atan2(ny, nx) * 180) / Math.PI + 90)
  return { x: q.x + (nx * w.th) / 2, y: q.y + (ny * w.th) / 2, rot, on: w.id }
}

export function makeSym(s: SymKey, p: Pt, k: number): Sym {
  return { id: uid(), t: 'sym', s, x: p.x, y: p.y, rot: 0, k }
}

// ------------------------------------------------------------------ Generales

/** Elimina elementos y todo lo que depende de ellos. */
export function remove(doc: Doc, ids: Iterable<Id>): Doc {
  const gone = new Set(ids)
  return doc
    .filter((e) => {
      if (gone.has(e.id)) return false
      if (e.t === 'door' || e.t === 'window') return !gone.has(e.wall)
      if (e.t === 'conn') return !gone.has(e.a) && !gone.has(e.b)
      return true
    })
    .map((e) => {
      if (e.t !== 'sym' || !e.on || !gone.has(e.on)) return e
      const { on: _on, ...rest } = e
      return rest
    })
}

/** Traslada un conjunto de elementos sin deformarlos. */
export function translate(doc: Doc, ids: ReadonlySet<Id>, dx: number, dy: number): Doc {
  return doc.map((e) => {
    if (e.t === 'conn') {
      // Los codos acompañan si se mueven los dos símbolos que une.
      if (!e.pts.length || !(ids.has(e.a) && ids.has(e.b))) return e
      return { ...e, pts: e.pts.map((p) => ({ x: p.x + dx, y: p.y + dy })) }
    }
    if (!ids.has(e.id)) return e.t === 'sym' && e.on && ids.has(e.on) ? { ...e, x: e.x + dx, y: e.y + dy } : e
    if (e.t === 'wall') return { ...e, x1: e.x1 + dx, y1: e.y1 + dy, x2: e.x2 + dx, y2: e.y2 + dy }
    if (e.t === 'sym') {
      if (e.on && ids.has(e.on)) return { ...e, x: e.x + dx, y: e.y + dy }
      const { on: _on, ...rest } = e
      return { ...rest, x: e.x + dx, y: e.y + dy }
    }
    if (e.t === 'text') return { ...e, x: e.x + dx, y: e.y + dy, auto: false }
    return e
  })
}

/** Copia autónoma de la selección: incluye los huecos de las paredes elegidas. */
export function pick(doc: Doc, ids: ReadonlySet<Id>): El[] {
  return doc.filter((e) => {
    if (e.t === 'door' || e.t === 'window') return ids.has(e.id) || ids.has(e.wall)
    if (e.t === 'conn') return ids.has(e.a) && ids.has(e.b)
    return ids.has(e.id)
  })
}

/** Inserta copias con identificadores nuevos. Devuelve también los nuevos ids. */
export function insertCopies(doc: Doc, els: readonly El[], dx: number, dy: number): { doc: Doc; ids: Id[] } {
  const map = new Map<Id, Id>()
  for (const e of els) map.set(e.id, uid())
  const out: El[] = []
  const names = new Set(doc.flatMap((e) => (e.t === 'sym' && e.name ? [e.name] : [])))
  for (const e of els) {
    const id = map.get(e.id)!
    if (e.t === 'wall') out.push({ ...e, id, x1: e.x1 + dx, y1: e.y1 + dy, x2: e.x2 + dx, y2: e.y2 + dy })
    else if (e.t === 'sym') {
      const { on, ...rest } = e
      const s: Sym = { ...rest, id, x: e.x + dx, y: e.y + dy }
      if (on && map.has(on)) s.on = map.get(on)
      if (s.name) names.add((s.name = nextName(names, s.name)))
      out.push(s)
    } else if (e.t === 'text') out.push({ ...e, id, x: e.x + dx, y: e.y + dy, auto: false })
    else if (e.t === 'conn') {
      if (map.has(e.a) && map.has(e.b))
        out.push({
          ...e,
          id,
          a: map.get(e.a)!,
          b: map.get(e.b)!,
          pts: e.pts.map((p) => ({ x: p.x + dx, y: p.y + dy }))
        })
    } else if (map.has(e.wall)) out.push({ ...e, id, wall: map.get(e.wall)! })
    else {
      // Un hueco suelto se copia en su misma pared, un poco más allá.
      const w = wallOf(doc, e.wall)
      if (!w) continue
      const right = e.at + e.w + 20
      const at = right + e.w / 2 <= wallLen(w) ? right : e.at - e.w - 20
      out.push(fitOpening({ ...e, id, at }, w))
    }
  }
  const selectable = out.filter((e) => e.t !== 'conn' && !((e.t === 'door' || e.t === 'window') && out.some((o) => o.id === e.wall)))
  return { doc: [...doc, ...out], ids: selectable.map((e) => e.id) }
}

/** Desplazamiento natural para duplicar: a lo largo de la pared si está pegado a una. */
export function duplicateOffset(doc: Doc, els: readonly El[]): Pt {
  if (els.length === 1 && els[0].t === 'sym' && els[0].on) {
    const w = wallOf(doc, els[0].on)
    if (w) {
      const d = wallDir(w)
      const at = projectOnWall(els[0], w).at
      const s = at + 60 <= wallLen(w) ? 60 : -60
      return { x: d.x * s, y: d.y * s }
    }
  }
  return { x: 50, y: 50 }
}

/**
 * Recoloca en el centro de su habitación los nombres que nadie ha movido a
 * mano. Si el centro lo ocupa un símbolo (lo habitual es la lámpara), el nombre
 * se queda justo debajo.
 */
export function recenterLabels(doc: Doc): Doc {
  if (!doc.some((e) => e.t === 'text' && e.auto)) return doc
  const rooms = findRooms(doc)
  let changed = false
  const out = doc.map((e) => {
    if (e.t !== 'text' || !e.auto) return e
    const r = roomAt(rooms, e)
    if (!r) return e
    const busy = doc.some((o) => o.t === 'sym' && Math.abs(o.x - r.center.x) < 60 && Math.abs(o.y - r.center.y) < 45)
    const p = { x: r.center.x, y: r.center.y + (busy ? 30 + e.size : 0) }
    if (dist(p, e) < 0.5) return e
    changed = true
    return { ...e, ...p }
  })
  return changed ? out : doc
}

/** Nombre que ya tiene una habitación, si lo tiene. */
export function labelIn(doc: Doc, poly: Pt[]): Label | null {
  const rooms = [{ poly, area: 0, center: poly[0] }]
  return doc.find((e): e is Label => e.t === 'text' && roomAt(rooms, e) !== null) ?? null
}
