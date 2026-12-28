import { dist, rotate } from '../model/geometry'
import type { Conn, Pt, Sym } from '../model/types'
import { SYMBOLS } from '../symbols/library'
import type { Cmd } from './prims'

/** Punto del símbolo del que salen los cables, en coordenadas del plano. */
export function anchorOf(s: Sym): { p: Pt; r: number } {
  const d = SYMBOLS[s.s]
  const a = rotate({ x: d.anchor[0] * s.k, y: d.anchor[1] * s.k }, s.rot)
  return { p: { x: s.x + a.x, y: s.y + a.y }, r: (d.r + 2) * s.k }
}

const towards = (a: Pt, b: Pt, d: number): Pt => {
  const l = dist(a, b)
  if (l < 1e-6) return a
  const k = Math.min(d / l, 0.49)
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
}

export interface ConnPath {
  c: Cmd[]
  /** Versión en segmentos, para seleccionar y borrar. */
  poly: Pt[]
}

const same = (a: Pt, b: Pt) => Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5

export function connPath(c: Conn, a: Sym, b: Sym): ConnPath {
  const A = anchorOf(a)
  const B = anchorOf(b)
  let pts: Pt[] = [A.p, ...c.pts, B.p]

  if (c.shape === 'curva') return curve(pts, A.r, B.r)

  if (c.shape === 'esquina') {
    // Entre punto y punto, un tramo horizontal y otro vertical.
    const out: Pt[] = [pts[0]]
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1]
      const q = pts[i]
      if (!same(p, q)) out.push(Math.abs(q.x - p.x) >= Math.abs(q.y - p.y) ? { x: q.x, y: p.y } : { x: p.x, y: q.y })
      out.push(q)
    }
    pts = out
  }
  pts = pts.slice()
  const n = pts.length
  const s = towards(pts[0], pts[1], A.r)
  const e = towards(pts[n - 1], pts[n - 2], B.r)
  pts[0] = s
  pts[n - 1] = e
  return { c: pts.map((p, i): Cmd => [i ? 'L' : 'M', p.x, p.y]), poly: pts }
}

function curve(pts: Pt[], ra: number, rb: number): ConnPath {
  const P = pts
  const cmds: Cmd[] = []
  const poly: Pt[] = []
  const last = P.length - 1
  const mid = (i: number): Pt => ({ x: (P[i + 1].x - P[i - 1].x) / 2, y: (P[i + 1].y - P[i - 1].y) / 2 })
  const tan = (i: number): Pt => {
    if (i > 0 && i < last) return mid(i)
    const [a, b] = i === 0 ? [P[0], P[1]] : [P[last - 1], P[last]]
    const d = { x: b.x - a.x, y: b.y - a.y }
    if (last === 1) {
      // Arco suave a un lado, como se dibuja a mano en los planos.
      const s = i === 0 ? 0.75 : -0.75
      return { x: d.x - d.y * s, y: d.y + d.x * s }
    }
    const t = mid(i === 0 ? 1 : last - 1)
    return { x: d.x * 1.5 - t.x / 2, y: d.y * 1.5 - t.y / 2 }
  }
  const lead = (p: Pt, t: Pt, s: number): Pt => ({ x: p.x + t.x * s, y: p.y + t.y * s })
  const start = towards(P[0], lead(P[0], tan(0), 1), ra)
  const end = towards(P[last], lead(P[last], tan(last), -1), rb)
  const Q = P.slice()
  Q[0] = start
  Q[last] = end
  cmds.push(['M', start.x, start.y])
  poly.push(start)
  for (let i = 1; i <= last; i++) {
    const p = Q[i - 1]
    const q = Q[i]
    const t0 = tan(i - 1)
    const t1 = tan(i)
    const c1 = { x: p.x + t0.x / 3, y: p.y + t0.y / 3 }
    const c2 = { x: q.x - t1.x / 3, y: q.y - t1.y / 3 }
    cmds.push(['C', c1.x, c1.y, c2.x, c2.y, q.x, q.y])
    for (let k = 1; k <= 10; k++) {
      const t = k / 10
      const u = 1 - t
      const m = (x0: number, x1: number, x2: number, x3: number) =>
        u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3
      poly.push({ x: m(p.x, c1.x, c2.x, q.x), y: m(p.y, c1.y, c2.y, q.y) })
    }
  }
  return { c: cmds, poly }
}
