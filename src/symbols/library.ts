/**
 * Biblioteca de símbolos eléctricos.
 *
 * Dibujos propios inspirados en la simbología habitual en España
 * (UNE-EN 60617), en una retícula de unos 45 x 50 unidades. Los símbolos de pared tienen su base en
 * (0, 0) y crecen hacia -y, es decir, hacia el interior de la habitación.
 */
import { arc, circle, closed, isText, line } from '../render/prims'
import type { Cmd, Prim } from '../render/prims'
import { ELEC, PAPER } from '../render/palette'
import type { Box } from '../model/geometry'
import type { SymKey } from '../model/types'

export interface SymDef {
  key: SymKey
  name: string
  /** Nombre corto para la cuadrícula de la biblioteca. */
  short: string
  mount: 'wall' | 'free'
  prims: Prim[]
  box: Box
  /** Punto del que salen las conexiones y radio que dejan libre. */
  anchor: [number, number]
  r: number
}

const W = 3
const s = (c: Cmd[], f?: string): Prim => ({ c, s: ELEC, w: W, f, cap: 'round', join: 'round' })
const solid = (c: Cmd[]): Prim => ({ c, f: ELEC })
const txt = (t: string, x: number, y: number, size: number): Prim => ({
  t,
  x,
  y,
  size,
  f: ELEC,
  a: 'middle',
  wt: 600,
  up: true
})

/** Palanca de un mecanismo: brazo desde el círculo con su trazo final. */
function lever(cx: number, cy: number, r: number, deg: number, len: number, tick: number, turn: 1 | -1 = 1): Cmd[] {
  const a = (deg * Math.PI) / 180
  const [dx, dy] = [Math.cos(a), Math.sin(a)]
  const ex = cx + dx * (r + len)
  const ey = cy + dy * (r + len)
  return line(cx + dx * r, cy + dy * r, ex, ey, ex - dy * tick * turn, ey + dx * tick * turn)
}

/** Radio de un círculo en un ángulo dado, para las aspas de las luces. */
const ray = (cx: number, cy: number, r0: number, r1: number, deg: number): Cmd[] => {
  const a = (deg * Math.PI) / 180
  return line(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1)
}

const box = (x0: number, y0: number, x1: number, y1: number): Box => ({ x0, y0, x1, y1 })

const outlet = (label: string): Prim[] => [
  s(line(0, 0, 0, -11)),
  s(line(-18, -35, -18, -11, 18, -11, 18, -35), PAPER),
  txt(label, 0, -24.5, 18)
]

const defs: SymDef[] = [
  {
    key: 'interruptor',
    name: 'Interruptor simple',
    short: 'Interruptor',
    mount: 'wall',
    prims: [s(circle(0, -9, 7), PAPER), s(lever(0, -9, 7, -60, 30, 12))],
    box: box(-12, -46, 32, 0),
    anchor: [0, -9],
    r: 9
  },
  {
    key: 'interruptor2',
    name: 'Interruptor doble',
    short: 'Interruptor doble',
    mount: 'wall',
    prims: [
      s(circle(0, -9, 7), PAPER),
      s(lever(0, -9, 7, -60, 30, 12)),
      s(lever(0, -9, 7, -120, 30, 12, -1))
    ],
    box: box(-32, -46, 32, 0),
    anchor: [0, -9],
    r: 9
  },
  {
    key: 'conmutador',
    name: 'Conmutador',
    short: 'Conmutador',
    mount: 'wall',
    prims: [
      s(circle(0, -26, 7), PAPER),
      s(lever(0, -26, 7, -60, 19, 11)),
      s(lever(0, -26, 7, 120, 19, 11))
    ],
    box: box(-26, -52, 26, 0),
    anchor: [0, -26],
    r: 9
  },
  {
    key: 'cruzamiento',
    name: 'Cruzamiento',
    short: 'Cruzamiento',
    mount: 'wall',
    prims: [
      s(circle(0, -26, 7), PAPER),
      ...[-45, 45, 135, 225].map((d) => s(lever(0, -26, 7, d, 19, 9)))
    ],
    box: box(-26, -52, 26, 0),
    anchor: [0, -26],
    r: 9
  },
  {
    key: 'pulsador',
    name: 'Pulsador',
    short: 'Pulsador',
    mount: 'wall',
    prims: [s(circle(0, -16, 14), PAPER), solid(circle(0, -16, 5.5))],
    box: box(-16, -32, 16, 0),
    anchor: [0, -16],
    r: 16
  },
  {
    key: 'enchufe',
    name: 'Enchufe',
    short: 'Enchufe',
    mount: 'wall',
    prims: [s(line(0, 0, 0, -13)), s(arc(0, -31, 18, 0, 180), PAPER), s(line(-18, -13, 18, -13))],
    box: box(-20, -33, 20, 0),
    anchor: [0, -22],
    r: 14
  },
  {
    key: 'enchufe2',
    name: 'Enchufe doble',
    short: 'Enchufe doble',
    mount: 'wall',
    prims: [
      s(line(0, 0, 0, -13)),
      s(arc(-17, -28, 15, 0, 180), PAPER),
      s(arc(17, -28, 15, 0, 180), PAPER),
      s(line(-32, -13, 32, -13))
    ],
    box: box(-34, -30, 34, 0),
    anchor: [0, -20],
    r: 12
  },
  {
    key: 'tv',
    name: 'Toma de televisión',
    short: 'Televisión',
    mount: 'wall',
    prims: outlet('TV'),
    box: box(-20, -37, 20, 0),
    anchor: [0, -24],
    r: 19
  },
  {
    key: 'telefono',
    name: 'Toma de teléfono',
    short: 'Teléfono',
    mount: 'wall',
    prims: outlet('TF'),
    box: box(-20, -37, 20, 0),
    anchor: [0, -24],
    r: 19
  },
  {
    key: 'datos',
    name: 'Toma de datos (Ethernet)',
    short: 'Datos / Ethernet',
    mount: 'wall',
    prims: outlet('RJ'),
    box: box(-20, -37, 20, 0),
    anchor: [0, -24],
    r: 19
  },
  {
    key: 'punto-luz',
    name: 'Punto de luz',
    short: 'Punto de luz',
    mount: 'free',
    prims: [s(circle(0, 0, 20), PAPER), s(ray(0, 0, -20, 20, 45)), s(ray(0, 0, -20, 20, -45))],
    box: box(-22, -22, 22, 22),
    anchor: [0, 0],
    r: 22
  },
  {
    key: 'luminaria',
    name: 'Luminaria de techo',
    short: 'Luminaria',
    mount: 'free',
    prims: [
      s(closed(-20, -20, 20, -20, 20, 20, -20, 20), PAPER),
      s(line(-20, -20, 20, 20)),
      s(line(20, -20, -20, 20))
    ],
    box: box(-22, -22, 22, 22),
    anchor: [0, 0],
    r: 22
  },
  {
    key: 'downlight',
    name: 'Downlight',
    short: 'Downlight',
    mount: 'free',
    prims: [
      s(circle(0, 0, 14), PAPER),
      s(circle(0, 0, 6.5)),
      ...[0, 90, 180, 270].map((d) => s(ray(0, 0, 14, 21, d)))
    ],
    box: box(-23, -23, 23, 23),
    anchor: [0, 0],
    r: 16
  },
  {
    key: 'aplique',
    name: 'Aplique de pared',
    short: 'Aplique',
    mount: 'wall',
    prims: [
      s([...arc(0, -2, 22, 180, 360), ['Z']], PAPER),
      s(ray(0, -2, 0, 22, -45)),
      s(ray(0, -2, 0, 22, -135))
    ],
    box: box(-24, -26, 24, 0),
    anchor: [0, -11],
    r: 15
  },
  {
    key: 'lampara',
    name: 'Lámpara',
    short: 'Lámpara',
    mount: 'free',
    prims: [
      { c: circle(0, 0, 21), f: PAPER },
      solid(circle(0, 0, 8)),
      ...[0, 45, 90, 135, 180, 225, 270, 315].map((d) => s(ray(0, 0, 13, 20, d)))
    ],
    box: box(-22, -22, 22, 22),
    anchor: [0, 0],
    r: 22
  },
  {
    key: 'cuadro',
    name: 'Cuadro eléctrico',
    short: 'Cuadro',
    mount: 'wall',
    prims: [
      s(closed(-26, -2, 26, -2, 26, -30, -26, -30), PAPER),
      solid(closed(-26, -2, 26, -2, 26, -30))
    ],
    box: box(-28, -32, 28, 0),
    anchor: [0, -16],
    r: 17
  },
  {
    key: 'timbre',
    name: 'Timbre',
    short: 'Timbre',
    mount: 'wall',
    prims: [
      s(line(-7, 0, -7, -12)),
      s(line(7, 0, 7, -12)),
      s([...arc(0, -12, 18, 180, 360), ['Z']], PAPER)
    ],
    box: box(-20, -32, 20, 0),
    anchor: [0, -19],
    r: 13
  },
  {
    key: 'detector',
    name: 'Detector de presencia',
    short: 'Detector',
    mount: 'free',
    prims: [
      s(circle(0, 0, 20), PAPER),
      solid(circle(0, -10, 4)),
      s(arc(0, -10, 11, 35, 145)),
      s(arc(0, -10, 20, 45, 135))
    ],
    box: box(-22, -22, 22, 22),
    anchor: [0, 0],
    r: 22
  },
  {
    key: 'termostato',
    name: 'Termostato',
    short: 'Termostato',
    mount: 'wall',
    prims: [s(line(0, 0, 0, -6)), s(circle(0, -23, 17), PAPER), txt('T', 0, -23, 24)],
    box: box(-19, -42, 19, 0),
    anchor: [0, -23],
    r: 19
  }
]

/** Aumento general: a este tamaño se distinguen bien con la vivienda entera en un iPhone. */
const SIZE = 1.25
const grow = (d: SymDef): SymDef => ({
  ...d,
  prims: d.prims.map(
    (p): Prim =>
      isText(p)
        ? { ...p, x: p.x * SIZE, y: p.y * SIZE, size: p.size * SIZE }
        : { ...p, w: p.w && p.w * SIZE, c: p.c.map((k) => k.map((v) => (typeof v === 'number' ? v * SIZE : v)) as Cmd) }
  ),
  box: box(d.box.x0 * SIZE, d.box.y0 * SIZE, d.box.x1 * SIZE, d.box.y1 * SIZE),
  anchor: [d.anchor[0] * SIZE, d.anchor[1] * SIZE],
  r: d.r * SIZE
})

export const SYMBOLS = Object.fromEntries(defs.map((d) => [d.key, grow(d)])) as Record<SymKey, SymDef>

export const CATEGORIES: { name: string; keys: SymKey[] }[] = [
  { name: 'Interruptores y mecanismos', keys: ['interruptor', 'interruptor2', 'conmutador', 'cruzamiento', 'pulsador'] },
  { name: 'Enchufes y tomas', keys: ['enchufe', 'enchufe2', 'tv', 'telefono', 'datos'] },
  { name: 'Iluminación', keys: ['punto-luz', 'luminaria', 'downlight', 'aplique', 'lampara'] },
  { name: 'Otros elementos', keys: ['cuadro', 'timbre', 'detector', 'termostato'] }
]

/** Orden único para la leyenda. */
export const SYM_ORDER: SymKey[] = CATEGORIES.flatMap((c) => c.keys)
