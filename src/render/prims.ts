/**
 * Lista de dibujo común.
 *
 * Todo lo que se ve en el plano se describe con dos primitivas (trazado y
 * texto). La misma lista se pinta como SVG en pantalla, en un canvas para el
 * PNG y como vectores en el PDF, así que las tres salidas son idénticas.
 */
export type Cmd =
  | ['M', number, number]
  | ['L', number, number]
  | ['C', number, number, number, number, number, number]
  | ['Z']

export interface PathPrim {
  c: Cmd[]
  /** Color de trazo. */
  s?: string
  /** Grosor de trazo. */
  w?: number
  /** Color de relleno. */
  f?: string
  dash?: number[]
  cap?: 'butt' | 'round' | 'square'
  join?: 'miter' | 'round' | 'bevel'
}

export interface TextPrim {
  t: string
  /** Punto de anclaje; en vertical siempre es el centro del texto. */
  x: number
  y: number
  size: number
  f: string
  a?: 'start' | 'middle' | 'end'
  wt?: 500 | 600
  rot?: number
  /** Se mantiene derecho aunque el símbolo esté girado. */
  up?: boolean
  /** Borde blanco alrededor de las letras, para leerlas encima de una línea. */
  halo?: number
}

export type Prim = PathPrim | TextPrim
export const isText = (p: Prim): p is TextPrim => 't' in p

/** Grupo con posición, giro y escala. */
export interface Node {
  /** x, y, grados, escala */
  m?: [number, number, number, number]
  p?: readonly Prim[]
  g?: readonly Node[]
}

/** Desplazamiento de la línea base respecto al centro vertical del texto. */
export const BASELINE = 0.35

export const FONT = 'Barlow Semi Condensed'

export function line(...xy: number[]): Cmd[] {
  const c: Cmd[] = [['M', xy[0], xy[1]]]
  for (let i = 2; i < xy.length; i += 2) c.push(['L', xy[i], xy[i + 1]])
  return c
}

export const closed = (...xy: number[]): Cmd[] => [...line(...xy), ['Z']]

/** Arco de circunferencia en grados (0 = derecha, 90 = abajo) con curvas de Bézier. */
export function arc(cx: number, cy: number, r: number, a0: number, a1: number): Cmd[] {
  const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 90))
  const st = ((a1 - a0) / n) * (Math.PI / 180)
  const h = (4 / 3) * Math.tan(st / 4)
  let a = (a0 * Math.PI) / 180
  const out: Cmd[] = [['M', cx + r * Math.cos(a), cy + r * Math.sin(a)]]
  for (let i = 0; i < n; i++) {
    const b = a + st
    const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)]
    out.push([
      'C',
      cx + r * (ca - h * sa),
      cy + r * (sa + h * ca),
      cx + r * (cb + h * sb),
      cy + r * (sb - h * cb),
      cx + r * cb,
      cy + r * sb
    ])
    a = b
  }
  return out
}

export const circle = (cx: number, cy: number, r: number): Cmd[] => [...arc(cx, cy, r, 0, 360), ['Z']]

const r2 = (n: number) => Math.round(n * 100) / 100

export function toPathData(c: readonly Cmd[]): string {
  let s = ''
  for (const k of c) {
    if (k[0] === 'Z') s += 'Z'
    else if (k[0] === 'C') s += `C${r2(k[1])} ${r2(k[2])} ${r2(k[3])} ${r2(k[4])} ${r2(k[5])} ${r2(k[6])}`
    else s += `${k[0]}${r2(k[1])} ${r2(k[2])}`
  }
  return s
}
