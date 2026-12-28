import { p1, p2, pointAt, rotate } from '../model/geometry'
import { find, symOf, wallOf } from '../model/ops'
import type { Doc, Id, Pt } from '../model/types'
import { connPath } from '../render/connection'
import { nameBox } from '../render/scene'
import { SYMBOLS } from '../symbols/library'

export interface Handle {
  key: string
  p: Pt
  kind: 'end' | 'rot' | 'bend' | 'add'
  /** Base de la que sale el tirador de giro. */
  from?: Pt
}

/** Tiradores del elemento seleccionado. */
export function handlesFor(doc: Doc, sel: readonly Id[], pxPerCm: number): Handle[] {
  if (sel.length !== 1) return []
  const e = find(doc, sel[0])
  if (!e) return []
  if (e.t === 'wall')
    return [
      { key: 'e1', p: p1(e), kind: 'end' },
      { key: 'e2', p: p2(e), kind: 'end' }
    ]
  if (e.t === 'door' || e.t === 'window') {
    const w = wallOf(doc, e.wall)
    if (!w) return []
    return [
      { key: 'l', p: pointAt(w, e.at - e.w / 2), kind: 'end' },
      { key: 'r', p: pointAt(w, e.at + e.w / 2), kind: 'end' }
    ]
  }
  if (e.t === 'sym') {
    const b = SYMBOLS[e.s].box
    const at = (y: number): Pt => {
      const q = rotate({ x: ((b.x0 + b.x1) / 2) * e.k, y }, e.rot)
      return { x: e.x + q.x, y: e.y + q.y }
    }
    let top = b.y0 * e.k
    // Si el nombre está en medio, el tirador va detrás de él.
    const n = nameBox(e)
    if (n) {
      const c = rotate({ x: n.cx - e.x, y: n.cy - e.y }, -e.rot)
      const a = (e.rot * Math.PI) / 180
      const half = (Math.abs(Math.sin(a)) * n.w + Math.abs(Math.cos(a)) * n.h) / 2
      if (Math.abs(c.x) < 30 * e.k) top = Math.min(top, c.y - half)
    }
    return [{ key: 'rot', p: at(top - 34 / pxPerCm), from: at(top - 5 / pxPerCm), kind: 'rot' }]
  }
  if (e.t === 'conn') {
    const a = symOf(doc, e.a)
    const b = symOf(doc, e.b)
    if (!a || !b) return []
    const path = connPath(e, a, b).poly
    const out: Handle[] = e.pts.map((p, i) => ({ key: `p${i}`, p, kind: 'bend' }))
    // Un tirador más tenue en mitad de cada tramo permite añadir un codo.
    const stops = [path[0], ...e.pts, path[path.length - 1]]
    for (let i = 1; i < stops.length; i++) {
      const p =
        e.shape === 'curva' && !e.pts.length
          ? path[Math.floor(path.length / 2)]
          : { x: (stops[i - 1].x + stops[i].x) / 2, y: (stops[i - 1].y + stops[i].y) / 2 }
      const far = Math.hypot(stops[i].x - stops[i - 1].x, stops[i].y - stops[i - 1].y) * pxPerCm
      if (far > 56) out.push({ key: `a${i - 1}`, p, kind: 'add' })
    }
    return out
  }
  return []
}
