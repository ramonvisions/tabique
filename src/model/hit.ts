import { distToPoly, pointAt, projectOnWall, rotate, wallDir } from './geometry'
import { symOf, wallOf } from './ops'
import type { Doc, El, Pt } from './types'
import { connPath } from '../render/connection'
import { labelSize, nameBox } from '../render/scene'
import { SYMBOLS } from '../symbols/library'

/** Distancia (cm) de un punto a una caja girada; 0 si está dentro. */
function boxDist(p: Pt, cx: number, cy: number, rot: number, x0: number, y0: number, x1: number, y1: number): number {
  const q = rotate({ x: p.x - cx, y: p.y - cy }, -rot)
  return Math.hypot(Math.max(x0 - q.x, 0, q.x - x1), Math.max(y0 - q.y, 0, q.y - y1))
}

export function distTo(doc: Doc, e: El, p: Pt): number {
  switch (e.t) {
    case 'wall':
      return Math.max(0, projectOnWall(p, e).d - e.th / 2)
    case 'sym': {
      const b = SYMBOLS[e.s].box
      const d = boxDist(p, e.x, e.y, e.rot, b.x0 * e.k, b.y0 * e.k, b.x1 * e.k, b.y1 * e.k)
      // Tocar el nombre también elige el símbolo.
      const n = nameBox(e)
      return n ? Math.min(d, boxDist(p, n.cx, n.cy, 0, -n.w / 2, -n.h / 2, n.w / 2, n.h / 2) + 2) : d
    }
    case 'text': {
      const s = labelSize(e)
      return boxDist(p, e.x, e.y, e.rot === 90 ? -90 : 0, -s.w / 2, -s.h / 2, s.w / 2, s.h / 2)
    }
    case 'conn': {
      const a = symOf(doc, e.a)
      const b = symOf(doc, e.b)
      return a && b ? distToPoly(p, connPath(e, a, b).poly) : Infinity
    }
    default: {
      const w = wallOf(doc, e.wall)
      if (!w) return Infinity
      const c = pointAt(w, e.at)
      const d = wallDir(w)
      const deg = (Math.atan2(d.y, d.x) * 180) / Math.PI
      const h = w.th / 2
      const on = boxDist(p, c.x, c.y, deg, -e.w / 2, -h, e.w / 2, h)
      if (e.t === 'window') return on
      // La hoja y su barrido también se pueden tocar, con menos prioridad.
      const s = e.side === 0 ? [h, h + e.w] : [-h - e.w, -h]
      return Math.min(on, boxDist(p, c.x, c.y, deg, -e.w / 2, s[0], e.w / 2, s[1]) + 6)
    }
  }
}

/** Preferencia en píxeles: lo pequeño gana a lo grande cuando se solapan. */
const BIAS = { sym: 0, door: 5, window: 2, text: 3, conn: 4, wall: 6 } as const

/** Elemento que hay bajo el dedo, con tolerancia en píxeles. */
export function hitTest(doc: Doc, p: Pt, tolPx: number, cmPerPx: number, only?: (e: El) => boolean): El | null {
  let best: El | null = null
  let score = Infinity
  for (const e of doc) {
    if (only && !only(e)) continue
    const d = distTo(doc, e, p) / cmPerPx
    if (d > tolPx) continue
    const v = d + BIAS[e.t]
    if (v <= score) {
      score = v
      best = e
    }
  }
  return best
}
