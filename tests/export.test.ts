import { describe, expect, it } from 'vitest'
import { makePdf } from '../src/render/pdf'
import { composeSheet, textsOf } from '../src/render/sheet'
import { makeRect, makeSym } from '../src/model/ops'
import { fromBackup, toBackup } from '../src/state/transfer'
import { SYM_ORDER } from '../src/symbols/library'
import { uid } from '../src/model/types'
import type { Conn, Doc, Sym } from '../src/model/types'

const P = (x: number, y: number) => ({ x, y })
const opts = { name: 'Casa (Ñ) de mamá', date: new Date(2026, 0, 2), legend: true, measures: false, orientation: 'auto' as const }
const a: Sym = { ...makeSym('interruptor', P(50, 50), 1), name: 'I1 (salón)', nameAt: 'up' }
const b = makeSym('punto-luz', P(300, 200), 1)
const c: Conn = { id: uid(), t: 'conn', a: a.id, b: b.id, pts: [P(100, 200)], kind: 'mando', shape: 'esquina' }
const doc: Doc = [...makeRect([], P(0, 0), P(1000, 500), 'ext'), a, b, c]

describe('hoja', () => {
  it('elige la orientación que mejor aprovecha la hoja', () => {
    expect(composeSheet(doc, opts).w).toBe(297)
    expect(composeSheet(makeRect([], P(0, 0), P(500, 1200), 'ext'), opts).w).toBe(210)
    expect(composeSheet(doc, { ...opts, orientation: 'vertical' }).w).toBe(210)
  })
  it('la leyenda contiene solo lo utilizado', () => {
    const t = composeSheet(doc, opts).nodes.flatMap(textsOf)
    expect(t).toContain('Interruptor simple')
    expect(t).toContain('I1 (salón)')
    expect(t).toContain('Punto de luz')
    expect(t).toContain('Mando de luz')
    expect(t).not.toContain('Enchufe')
    expect(composeSheet(doc, { ...opts, legend: false }).nodes.flatMap(textsOf)).not.toContain('Leyenda')
  })
  it('la leyenda cabe con los 19 símbolos y las tres conexiones, en las dos orientaciones', () => {
    const syms = SYM_ORDER.map((k, i) => makeSym(k, P(60 + i * 45, 250), 1))
    const cs = (['mando', 'fuerza', 'datos'] as const).map((kind, i): Conn => ({ ...c, id: uid(), a: syms[i].id, b: syms[i + 1].id, kind }))
    for (const orientation of ['vertical', 'horizontal'] as const) {
      const s = composeSheet([...doc, ...syms, ...cs], { ...opts, orientation })
      const marks = s.nodes[s.nodes.length - 1].g!
      expect(marks).toHaveLength(22)
      const ys = marks.map((m) => m.m![1])
      expect(Math.max(...ys)).toBeLessThan(s.h - 9 - 13)
    }
  })
  it('un plano vacío también se puede exportar', () => {
    expect(makePdf(composeSheet([], opts)).length).toBeGreaterThan(40000)
  })
})

describe('PDF', () => {
  it('tiene cabecera, cierre y tabla de referencias correcta', () => {
    const s = Buffer.from(makePdf(composeSheet(doc, opts))).toString('latin1')
    expect(s.startsWith('%PDF-1.4')).toBe(true)
    expect(s.endsWith('%%EOF\n')).toBe(true)
    const at = Number(/startxref\n(\d+)/.exec(s)![1])
    expect(s.slice(at, at + 4)).toBe('xref')
    const first = Number(/0000000000 65535 f \n(\d{10})/.exec(s)![1])
    expect(s.slice(first, first + 7)).toBe('1 0 obj')
  })
})

describe('copias de seguridad', () => {
  const project = { id: 'x', name: 'Casa', createdAt: 1, updatedAt: 2, els: doc }
  it('ida y vuelta sin pérdidas', () => {
    const [p] = fromBackup(toBackup([project]))
    expect(p.name).toBe('Casa')
    expect(p.els).toEqual(doc)
  })
  it('descarta datos corruptos y referencias rotas', () => {
    const bad = { ...project, els: [...doc, { t: 'wall', id: 'q', x1: 'a' }, { t: 'door', id: 'd', wall: 'nada', at: 1, w: 80 }, { t: 'sym', id: 's', s: 'constructor', x: 0, y: 0 }, null, 7] }
    const [p] = fromBackup(JSON.stringify({ formato: 'tabique', version: 1, planos: [bad] }))
    expect(p.els).toHaveLength(doc.length)
  })
  it('explica por qué no se puede abrir un archivo ajeno', () => {
    expect(() => fromBackup('hola')).toThrow(/dañado/)
    expect(() => fromBackup('{"a":1}')).toThrow(/no es una copia/)
  })
})
