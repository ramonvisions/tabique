import type { Pt, Wall } from './types'

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const p1 = (w: Wall): Pt => ({ x: w.x1, y: w.y1 })
export const p2 = (w: Wall): Pt => ({ x: w.x2, y: w.y2 })
export const wallLen = (w: Wall) => Math.hypot(w.x2 - w.x1, w.y2 - w.y1)

/** Vector unitario a lo largo de la pared. */
export function wallDir(w: Wall): Pt {
  const l = wallLen(w) || 1
  return { x: (w.x2 - w.x1) / l, y: (w.y2 - w.y1) / l }
}

export function pointAt(w: Wall, at: number): Pt {
  const d = wallDir(w)
  return { x: w.x1 + d.x * at, y: w.y1 + d.y * at }
}

export interface Projection {
  /** Punto más cercano dentro del segmento. */
  p: Pt
  /** Distancia a ese punto. */
  d: number
  /** Distancia desde el inicio del segmento. */
  at: number
}

export function project(p: Pt, a: Pt, b: Pt): Projection {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l2 = dx * dx + dy * dy
  const t = l2 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1) : 0
  const q = { x: a.x + dx * t, y: a.y + dy * t }
  return { p: q, d: dist(p, q), at: t * Math.sqrt(l2) }
}

export const projectOnWall = (p: Pt, w: Wall) => project(p, p1(w), p2(w))

/** Distancia de un punto a una línea quebrada. */
export function distToPoly(p: Pt, pts: Pt[]): number {
  let d = Infinity
  for (let i = 1; i < pts.length; i++) d = Math.min(d, project(p, pts[i - 1], pts[i]).d)
  return d
}

/** Corte de dos rectas; devuelve los parámetros (en cm) sobre cada una. */
export function crossLines(a: Pt, b: Pt, c: Pt, d: Pt): { s: number; t: number; p: Pt } | null {
  const rx = b.x - a.x
  const ry = b.y - a.y
  const qx = d.x - c.x
  const qy = d.y - c.y
  const den = rx * qy - ry * qx
  const lr = Math.hypot(rx, ry)
  const lq = Math.hypot(qx, qy)
  if (!lr || !lq || Math.abs(den) < 1e-6 * lr * lq) return null
  const s = ((c.x - a.x) * qy - (c.y - a.y) * qx) / den
  const t = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den
  return { s: s * lr, t: t * lq, p: { x: a.x + rx * s, y: a.y + ry * s } }
}

export function pointInPoly(p: Pt, poly: Pt[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** Área con signo. */
export function polyArea(poly: Pt[]): number {
  let s = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    s += a.x * b.y - b.x * a.y
  }
  return s / 2
}

export interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

export const emptyBox = (): Box => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity })
export const isEmpty = (b: Box) => b.x0 > b.x1

export function grow(b: Box, p: Pt, m = 0): Box {
  b.x0 = Math.min(b.x0, p.x - m)
  b.y0 = Math.min(b.y0, p.y - m)
  b.x1 = Math.max(b.x1, p.x + m)
  b.y1 = Math.max(b.y1, p.y + m)
  return b
}

export function polyBox(poly: Pt[]): Box {
  const b = emptyBox()
  for (const p of poly) grow(b, p)
  return b
}

const distToEdges = (p: Pt, poly: Pt[]) => distToPoly(p, [...poly, poly[0]])

/**
 * Centro visual de una habitación: el centro de su caja si es rectangular y,
 * si tiene forma de L o similar, el punto interior más alejado de las paredes.
 */
export function visualCenter(poly: Pt[]): Pt {
  const b = polyBox(poly)
  const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }
  const boxArea = (b.x1 - b.x0) * (b.y1 - b.y0)
  if (Math.abs(polyArea(poly)) > boxArea * 0.92 && pointInPoly(c, poly)) return c
  let best = c
  let bd = -Infinity
  const N = 24
  for (let i = 1; i < N; i++)
    for (let j = 1; j < N; j++) {
      const p = { x: b.x0 + ((b.x1 - b.x0) * i) / N, y: b.y0 + ((b.y1 - b.y0) * j) / N }
      if (!pointInPoly(p, poly)) continue
      // Un pequeño premio por estar cerca del centro evita resultados descentrados.
      const d = distToEdges(p, poly) - dist(p, c) * 0.05
      if (d > bd) {
        bd = d
        best = p
      }
    }
  return best
}

export function rotate(p: Pt, deg: number): Pt {
  const a = (deg * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
}

export const normDeg = (d: number) => ((Math.round(d) % 360) + 360) % 360

/** 350 -> "3,50 m" */
export const meters = (cm: number) => `${(cm / 100).toFixed(2).replace('.', ',')} m`
