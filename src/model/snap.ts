import { crossLines, dist, p1, p2, project, projectOnWall, wallDir } from './geometry'
import type { Doc, Pt, Wall } from './types'

/** Línea de guía que se enseña mientras se dibuja. */
export interface Guide {
  a: Pt
  b: Pt
}

export interface SnapResult {
  p: Pt
  kind: 'end' | 'wall' | 'grid' | 'free'
  guides: Guide[]
}

export interface SnapOpts {
  doc: Doc
  /** Ajuste activado: cuadrícula, ángulos rectos y alineaciones. */
  on: boolean
  /** Paso de la cuadrícula visible (cm). */
  step: number
  /** Centímetros por píxel: las tolerancias se piensan en tamaño de dedo. */
  cmPerPx: number
  touch: boolean
  /** Punto inicial del trazo, si se está dibujando. */
  from?: Pt
  /** Paredes que no deben tenerse en cuenta. */
  skip?: ReadonlySet<string>
}

const toStep = (v: number, s: number) => Math.round(v / s) * s

/**
 * Ajusta un punto por este orden: extremos de otras paredes, ángulo recto,
 * cuerpo de otra pared, alineación con esquinas existentes y cuadrícula.
 * Con el ajuste apagado solo se conserva la unión entre paredes, para que las
 * habitaciones se puedan cerrar también dibujando a mano alzada.
 */
export function snapPoint(raw: Pt, o: SnapOpts): SnapResult {
  const px = o.cmPerPx
  const walls = o.doc.filter((e): e is Wall => e.t === 'wall' && !o.skip?.has(e.id))
  const rEnd = (o.on ? (o.touch ? 20 : 12) : o.touch ? 13 : 9) * px
  const rWall = (o.on ? (o.touch ? 14 : 9) : 9) * px
  const rAlign = (o.touch ? 16 : 8) * px

  let end: Pt | null = null
  let ed = rEnd
  for (const w of walls)
    for (const e of [p1(w), p2(w)]) {
      const d = dist(raw, e)
      if (d < ed && !(o.from && dist(e, o.from) < 1)) {
        ed = d
        end = e
      }
    }
  if (end) return { p: { ...end }, kind: 'end', guides: [] }

  // Ángulo recto respecto al inicio del trazo.
  let lock: 'h' | 'v' | null = null
  const q = { ...raw }
  if (o.on && o.from) {
    const dx = Math.abs(raw.x - o.from.x)
    const dy = Math.abs(raw.y - o.from.y)
    const slack = Math.max(12 * px, Math.max(dx, dy) * 0.17)
    if (dy <= dx && dy < slack) {
      lock = 'h'
      q.y = o.from.y
    } else if (dx < dy && dx < slack) {
      lock = 'v'
      q.x = o.from.x
    }
  }

  // Cuerpo de otra pared.
  let hit: { w: Wall; d: number; p: Pt } | null = null
  for (const w of walls) {
    const pr = projectOnWall(q, w)
    if (pr.d < rWall + w.th / 2 && (!hit || pr.d < hit.d)) hit = { w, d: pr.d, p: pr.p }
  }
  if (hit && !(o.from && dist(hit.p, o.from) < 1)) {
    const { w } = hit
    if (lock && o.from) {
      const along = lock === 'h' ? { x: o.from.x + 100, y: o.from.y } : { x: o.from.x, y: o.from.y + 100 }
      const x = crossLines(o.from, along, p1(w), p2(w))
      if (x && project(x.p, p1(w), p2(w)).d < 1 && dist(x.p, q) < rWall + w.th) return { p: x.p, kind: 'wall', guides: [] }
    } else {
      const d = wallDir(w)
      const p = { ...hit.p }
      if (o.on) {
        if (Math.abs(d.y) < 1e-3) p.x = inside(toStep(p.x, o.step), w.x1, w.x2, p.x)
        else if (Math.abs(d.x) < 1e-3) p.y = inside(toStep(p.y, o.step), w.y1, w.y2, p.y)
      }
      return { p, kind: 'wall', guides: [] }
    }
  }

  if (!o.on) return { p: q, kind: 'free', guides: [] }

  // Alineación con esquinas ya dibujadas y, si no la hay, cuadrícula.
  const guides: Guide[] = []
  const ax = lock === 'v' ? null : nearest(walls, 'x', q.x, rAlign, o)
  const ay = lock === 'h' ? null : nearest(walls, 'y', q.y, rAlign, o)
  if (lock !== 'v') q.x = ax ? ax.x : toStep(q.x, o.step)
  if (lock !== 'h') q.y = ay ? ay.y : toStep(q.y, o.step)
  if (ax && Math.abs(ax.y - q.y) > 1) guides.push({ a: ax, b: { ...q } })
  if (ay && Math.abs(ay.x - q.x) > 1) guides.push({ a: ay, b: { ...q } })
  return { p: q, kind: 'grid', guides }
}

const inside = (v: number, a: number, b: number, fallback: number) =>
  v >= Math.min(a, b) && v <= Math.max(a, b) ? v : fallback

/**
 * Esquina con la que alinearse. Pesa más que la cuadrícula: al cerrar una
 * habitación importa quedar a escuadra con la primera pared.
 */
function nearest(walls: Wall[], axis: 'x' | 'y', v: number, tol: number, o: SnapOpts): Pt | null {
  let best: Pt | null = null
  // En cuadros más pequeños que la yema del dedo nadie apunta a una línea concreta.
  const tiny = o.step / o.cmPerPx < 11 ? (o.touch ? 10 : 5) * o.cmPerPx : 0
  let d = Math.min(tol, Math.max(tiny, Math.abs(v - toStep(v, o.step)) / 0.6 + 1))
  for (const w of walls)
    for (const e of [p1(w), p2(w)]) {
      const k = Math.abs(e[axis] - v)
      if (k < d) {
        d = k
        best = e
      }
    }
  return best
}

/**
 * Paso de la cuadrícula en cm. Con `chosen` a 0 se adapta al zoom: 10 cm,
 * 50 cm, 1 m o 5 m.
 */
export function gridStep(pxPerCm: number, chosen = 0): number {
  if (chosen) return chosen
  for (const s of [10, 50, 100, 500]) if (s * pxPerCm >= 11) return s
  return 1000
}

/**
 * Paso para colocar símbolos: una división exacta del cuadro, de 10 cm como
 * mucho, para que siempre encajen con las líneas que se ven.
 */
export function fineStep(step: number): number {
  let n = Math.ceil(step / 10)
  while (step % n) n++
  return step / n
}

/** 50 -> "50 cm", 150 -> "1,5 m" */
export const stepText = (cm: number) => (cm < 100 ? `${cm} cm` : `${String(cm / 100).replace('.', ',')} m`)
