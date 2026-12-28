/** Compone la hoja A4 que se exporta: plano, leyenda y cajetín. */
import { isEmpty } from '../model/geometry'
import type { ConnKind, Doc, Sym } from '../model/types'
import { SYM_ORDER, SYMBOLS } from '../symbols/library'
import { CONN, INK, INK_SOFT, PAPER } from './palette'
import { closed, isText, line } from './prims'
import type { Node, Prim } from './prims'
import { docBox, SceneBuilder } from './scene'
import { textWidth } from './metrics'

export type Orientation = 'auto' | 'vertical' | 'horizontal'

export interface SheetOpts {
  name: string
  date: Date
  orientation: Orientation
  legend: boolean
  measures: boolean
}

export interface Sheet {
  w: number
  h: number
  nodes: Node[]
  title: string
}

const M = 9
const PAD = 7
const TITLE_H = 13
const SIDE_W = 58

const rule = (...xy: number[]): Prim => ({ c: line(...xy), s: INK, w: 0.25 })
const text = (t: string, x: number, y: number, size: number, wt: 500 | 600 = 500, f = INK, a: 'start' | 'end' = 'start'): Prim => ({
  t,
  x,
  y,
  size,
  f,
  a,
  wt
})

/** Recorta con puntos suspensivos lo que no quepa. */
function fit(t: string, size: number, wt: 500 | 600, max: number): string {
  if (textWidth(t, size, wt) <= max) return t
  let s = t
  while (s && textWidth(s + '…', size, wt) > max) s = s.slice(0, -1)
  return s.trimEnd() + '…'
}

type Entry = { name: string; draw: Node }

/** Símbolos y conexiones que aparecen de verdad en el plano. */
function legendEntries(doc: Doc): Entry[] {
  const used = new Set(doc.filter((e): e is Sym => e.t === 'sym').map((e) => e.s))
  const conns = new Set(doc.flatMap((e) => (e.t === 'conn' ? [e.kind] : [])))
  const out: Entry[] = SYM_ORDER.filter((k) => used.has(k)).map((k) => {
    const d = SYMBOLS[k]
    // Todos a la misma escala, como en el plano.
    const s = 0.095
    return {
      name: d.name,
      draw: { m: [-((d.box.x0 + d.box.x1) / 2) * s, -((d.box.y0 + d.box.y1) / 2) * s, 0, s], p: d.prims }
    }
  })
  for (const k of Object.keys(CONN) as ConnKind[])
    if (conns.has(k))
      out.push({
        name: CONN[k].name,
        draw: { p: [{ c: line(-4.5, 0, 4.5, 0), s: CONN[k].color, w: 0.5, dash: CONN[k].dash?.map((v) => v * 0.16), cap: 'round' }] }
      })
  return out
}

function layout(doc: Doc, o: SheetOpts, vertical: boolean) {
  const [w, h] = vertical ? [210, 297] : [297, 210]
  const entries = o.legend ? legendEntries(doc) : []
  const b = docBox(doc, o.measures)
  const cols = 3
  const rows = Math.ceil(entries.length / cols)
  const bandH = entries.length ? 9 + rows * 8 : 0
  const side = !vertical && entries.length > 0
  const area = {
    x0: M,
    y0: M,
    x1: side ? w - M - SIDE_W : w - M,
    y1: side ? h - M : h - M - TITLE_H - (vertical ? bandH : 0)
  }
  const aw = area.x1 - area.x0 - PAD * 2
  const ah = area.y1 - area.y0 - PAD * 2
  // Un plano casi vacío no se amplía hasta llenar la hoja.
  const k = isEmpty(b) ? 0.2 : Math.min(aw / Math.max(b.x1 - b.x0, 1), ah / Math.max(b.y1 - b.y0, 1), 0.5)
  return { w, h, entries, b, cols, rows, bandH, side, area, k, vertical }
}

export function composeSheet(doc: Doc, o: SheetOpts): Sheet {
  let L = layout(doc, o, o.orientation === 'vertical')
  if (o.orientation === 'auto') {
    const v = layout(doc, o, true)
    if (v.k > L.k) L = v
  }
  const { w, h, entries, b, cols, bandH, side, area, k, vertical } = L
  const frame: Prim[] = [
    { c: closed(0, 0, w, 0, w, h, 0, h), f: PAPER },
    { c: closed(M, M, w - M, M, w - M, h - M, M, h - M), s: INK, w: 0.35, join: 'miter' }
  ]
  const nodes: Node[] = [{ p: frame }]

  if (!isEmpty(b)) {
    const cx = (area.x0 + area.x1) / 2
    const cy = (area.y0 + area.y1) / 2
    nodes.push({
      m: [cx - ((b.x0 + b.x1) / 2) * k, cy - ((b.y0 + b.y1) / 2) * k, 0, k],
      g: new SceneBuilder().build(doc, o.measures).map((i) => i.node)
    })
  }

  const date = o.date.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })
  const deco: Prim[] = []
  const marks: Node[] = []
  const put = (e: Entry, x: number, y: number, max: number) => {
    marks.push({ m: [x + 5, y, 0, 1], g: [e.draw] })
    deco.push(text(fit(e.name, 3.5, 500, max - 13), x + 13, y, 3.5))
  }

  if (side) {
    const x = area.x1
    const ty = h - M - TITLE_H - 5
    deco.push(rule(x, M, x, h - M), rule(x, ty, w - M, ty))
    deco.push(text('Leyenda', x + 4, M + 6, 4.2, 600))
    const step = Math.min(9, (ty - M - 14) / entries.length)
    entries.forEach((e, i) => put(e, x + 3, M + 15 + i * step, SIDE_W - 6))
    deco.push(text(fit(o.name, 5, 600, SIDE_W - 8), x + 4, ty + 6.5, 5, 600), text(date, x + 4, ty + 13, 3.4, 500, INK_SOFT))
  } else {
    const ty = h - M - TITLE_H
    deco.push(rule(M, ty, w - M, ty))
    deco.push(
      text(fit(o.name, 5, 600, w - M * 2 - 60), M + 4, ty + TITLE_H / 2, 5, 600),
      text(date, w - M - 4, ty + TITLE_H / 2, 3.4, 500, INK_SOFT, 'end')
    )
    if (vertical && entries.length) {
      const y = ty - bandH
      const cw = (w - M * 2 - 6) / cols
      deco.push(rule(M, y, w - M, y))
      entries.forEach((e, i) => put(e, M + 3 + (i % cols) * cw, y + 8.5 + Math.floor(i / cols) * 8, cw))
    }
  }
  nodes.push({ p: deco }, { g: marks })
  return { w, h, nodes, title: o.name }
}

/** Todos los textos de un nodo. Lo usan las pruebas. */
export const textsOf = (n: Node): string[] => [
  ...(n.p ?? []).filter(isText).map((p) => p.t),
  ...(n.g ?? []).flatMap(textsOf)
]
