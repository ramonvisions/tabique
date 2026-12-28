import { crossLines, dist, pointInPoly, polyArea, project, projectOnWall, p1, p2, visualCenter } from './geometry'
import type { Doc, Pt, Wall } from './types'

export interface Room {
  poly: Pt[]
  /** Área en m², medida por el eje de las paredes. */
  area: number
  center: Pt
}

/** Holgura para dar por cerrada una esquina (cm). */
const TOL = 8
const MIN_AREA = 0.4

/**
 * Detecta las habitaciones cerradas.
 *
 * Trocea las paredes en sus cruces, construye un grafo plano, elimina los
 * extremos sueltos y recorre las caras interiores del grafo.
 */
export function findRooms(doc: Doc): Room[] {
  const walls = doc.filter((e): e is Wall => e.t === 'wall')
  if (walls.length < 3) return []

  const verts: Pt[] = []
  const vert = (p: Pt): number => {
    for (let i = 0; i < verts.length; i++) if (dist(verts[i], p) <= TOL) return i
    verts.push(p)
    return verts.length - 1
  }

  // Primero los extremos, para que las esquinas manden sobre los cruces.
  for (const w of walls) {
    vert(p1(w))
    vert(p2(w))
  }

  const adj = new Map<number, Set<number>>()
  const link = (a: number, b: number) => {
    if (a === b) return
    if (!adj.has(a)) adj.set(a, new Set())
    if (!adj.has(b)) adj.set(b, new Set())
    adj.get(a)!.add(b)
    adj.get(b)!.add(a)
  }

  for (const w of walls) {
    const a = p1(w)
    const b = p2(w)
    const len = dist(a, b)
    const cuts: { at: number; p: Pt }[] = [
      { at: 0, p: a },
      { at: len, p: b }
    ]
    for (const o of walls) {
      if (o === w) continue
      const x = crossLines(a, b, p1(o), p2(o))
      const lo = dist(p1(o), p2(o))
      if (x && x.s > -TOL && x.s < len + TOL && x.t > -TOL && x.t < lo + TOL) cuts.push({ at: x.s, p: x.p })
      for (const e of [p1(o), p2(o)]) {
        const q = projectOnWall(e, w)
        if (q.d <= TOL) cuts.push({ at: q.at, p: q.p })
      }
    }
    cuts.sort((m, n) => m.at - n.at)
    let prev = vert(cuts[0].p)
    for (const c of cuts.slice(1)) {
      const v = vert(c.p)
      link(prev, v)
      prev = v
    }
  }

  // Quita los extremos sueltos: no cierran ninguna habitación.
  let again = true
  while (again) {
    again = false
    for (const [v, s] of adj)
      if (s.size < 2) {
        for (const o of s) adj.get(o)!.delete(v)
        adj.delete(v)
        again = true
      }
  }

  const order = new Map<number, number[]>()
  for (const [v, s] of adj)
    order.set(
      v,
      [...s].sort(
        (m, n) =>
          Math.atan2(verts[m].y - verts[v].y, verts[m].x - verts[v].x) -
          Math.atan2(verts[n].y - verts[v].y, verts[n].x - verts[v].x)
      )
    )

  const seen = new Set<string>()
  const rooms: Room[] = []
  for (const [u, s] of adj)
    for (const v of s) {
      if (seen.has(`${u}>${v}`)) continue
      const face: number[] = []
      let a = u
      let b = v
      while (!seen.has(`${a}>${b}`)) {
        seen.add(`${a}>${b}`)
        face.push(a)
        const around = order.get(b)!
        const next = around[(around.indexOf(a) - 1 + around.length) % around.length]
        a = b
        b = next
      }
      const poly = simplify(face.map((i) => verts[i]))
      const area = polyArea(poly) / 1e4
      if (poly.length >= 3 && area > MIN_AREA) rooms.push({ poly, area, center: visualCenter(poly) })
    }
  return rooms
}

/** Elimina vértices intermedios alineados. */
function simplify(poly: Pt[]): Pt[] {
  return poly.filter((p, i) => {
    const a = poly[(i - 1 + poly.length) % poly.length]
    const b = poly[(i + 1) % poly.length]
    return dist(a, b) < 1 || project(p, a, b).d > 0.5
  })
}

/** Habitación más pequeña que contiene el punto. */
export function roomAt(rooms: Room[], p: Pt): Room | null {
  let best: Room | null = null
  for (const r of rooms) if (pointInPoly(p, r.poly) && (!best || r.area < best.area)) best = r
  return best
}
