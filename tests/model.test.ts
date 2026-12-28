import { describe, expect, it } from 'vitest'
import { visualCenter, wallLen } from '../src/model/geometry'
import { closeSquare, duplicateOffset, insertCopies, makeOpening, makeRect, makeSym, makeWall, mountOnWall, patch, pick, recenterLabels, remove, setWallEnds, shiftWall, wallOf } from '../src/model/ops'
import { hitTest } from '../src/model/hit'
import { nameBox } from '../src/render/scene'
import { findRooms, roomAt } from '../src/model/rooms'
import { nameIdeas, nextName } from '../src/model/names'
import { fineStep, gridStep, snapPoint, stepText } from '../src/model/snap'
import { uid } from '../src/model/types'
import type { Conn, Doc, Opening, Wall } from '../src/model/types'

const P = (x: number, y: number) => ({ x, y })
/** Casa de 10 x 8 m con un tabique vertical y otro que sale de él. */
function house(): { doc: Doc; top: Wall; mid: Wall; side: Wall } {
  const ext = makeRect([], P(0, 0), P(1000, 800), 'ext')
  const mid = makeWall(P(600, 0), P(600, 800), 'int')
  const side = makeWall(P(600, 400), P(1000, 400), 'int')
  return { doc: [...ext, mid, side], top: ext[0], mid, side }
}

describe('habitaciones', () => {
  it('detecta las tres habitaciones y sus superficies', () => {
    const r = findRooms(house().doc)
    expect(r.map((x) => Math.round(x.area)).sort((a, b) => a - b)).toEqual([16, 16, 48])
  })
  it('una casa abierta no tiene habitaciones', () => {
    expect(findRooms(house().doc.slice(1, 4))).toHaveLength(0)
  })
  it('ignora tabiques sueltos y tolera esquinas casi cerradas', () => {
    const doc = [...makeRect([], P(0, 0), P(500, 400), 'ext'), makeWall(P(100, 0), P(100, 200), 'int')]
    doc[0] = { ...doc[0], x1: 5, y1: 3 }
    expect(findRooms(doc)).toHaveLength(1)
  })
  it('funciona con paredes que se cruzan sin extremos comunes', () => {
    const doc = [
      makeWall(P(-50, 0), P(550, 0), 'ext'),
      makeWall(P(-50, 400), P(550, 400), 'ext'),
      makeWall(P(0, -50), P(0, 450), 'ext'),
      makeWall(P(500, -50), P(500, 450), 'ext')
    ]
    const r = findRooms(doc)
    expect(r).toHaveLength(1)
    expect(r[0].area).toBeCloseTo(20)
  })
  it('elige la habitación que contiene el punto', () => {
    const r = findRooms(house().doc)
    expect(Math.round(roomAt(r, P(800, 600))!.area)).toBe(16)
    expect(roomAt(r, P(-100, 100))).toBeNull()
  })
  it('el centro de una habitación en L cae dentro y lejos de las paredes', () => {
    const L = [P(0, 0), P(600, 0), P(600, 200), P(200, 200), P(200, 600), P(0, 600)]
    const c = visualCenter(L)
    expect(c.x < 200 || c.y < 200).toBe(true)
  })
})

describe('ajuste', () => {
  const base = { on: true, step: 50, cmPerPx: 2.5, touch: true }
  it('endereza los trazos casi horizontales y va a la cuadrícula', () => {
    const r = snapPoint(P(613, 28), { ...base, doc: [], from: P(0, 0) })
    expect(r.p).toEqual({ x: 600, y: 0 })
  })
  it('respeta las diagonales claras', () => {
    const r = snapPoint(P(410, 290), { ...base, doc: [], from: P(0, 0) })
    expect(r.p).toEqual({ x: 400, y: 300 })
  })
  it('se une a los extremos de otras paredes', () => {
    const w = makeWall(P(0, 0), P(130, 370), 'ext')
    expect(snapPoint(P(150, 390), { ...base, doc: [w] })).toMatchObject({ p: { x: 130, y: 370 }, kind: 'end' })
  })
  it('un tabique termina exactamente en la pared que toca', () => {
    const r = snapPoint(P(985, 410), { ...base, doc: house().doc.slice(0, 4), from: P(600, 400) })
    expect(r).toMatchObject({ p: { x: 1000, y: 400 }, kind: 'wall' })
  })
  it('al cerrar la casa se alinea con la primera esquina antes que con la cuadrícula', () => {
    const doc = [makeWall(P(0, 0), P(800, 0), 'ext'), makeWall(P(800, 0), P(800, 600), 'ext')]
    expect(snapPoint(P(27, 590), { ...base, doc, from: P(800, 600) }).p).toEqual({ x: 0, y: 600 })
    expect(snapPoint(P(44, 590), { ...base, doc, from: P(800, 600) }).p).toEqual({ x: 50, y: 600 })
  })
  it('a mano libre no toca el punto', () => {
    expect(snapPoint(P(613, 28), { ...base, on: false, doc: [], from: P(0, 0) }).p).toEqual({ x: 613, y: 28 })
  })
  it('la cuadrícula se adapta al zoom', () => {
    expect([2, 0.36, 0.12, 0.05].map((k) => gridStep(k))).toEqual([10, 50, 100, 500])
  })
})

describe('tamaño de la cuadrícula', () => {
  it('el elegido manda sobre el zoom, y en automático se adapta', () => {
    expect([0.1, 0.36, 2].map((k) => gridStep(k, 25))).toEqual([25, 25, 25])
    expect(gridStep(0.36, 0)).toBe(50)
  })
  it('las paredes se ajustan al cuadro elegido', () => {
    const r = snapPoint(P(312, 10), { doc: [], on: true, step: 25, cmPerPx: 1, touch: true, from: P(0, 0) })
    expect(r.p).toEqual({ x: 300, y: 0 })
  })
  it('los símbolos van a una división exacta del cuadro', () => {
    for (const s of [2, 5, 7, 10, 15, 20, 25, 35, 50, 100, 200, 1000]) {
      const f = fineStep(s)
      expect(f).toBeLessThanOrEqual(10)
      expect(s % f).toBe(0)
    }
    expect([10, 25, 50, 100].map(fineStep)).toEqual([10, 5, 10, 10])
  })
  it('con cuadros diminutos sigue alineándose con las esquinas', () => {
    const doc = [makeWall(P(0, 0), P(800, 0), 'ext'), makeWall(P(800, 0), P(800, 600), 'ext')]
    const o = { doc, on: true, step: 10, cmPerPx: 2.8, touch: true, from: P(800, 600) }
    expect(snapPoint(P(24, 600), o).p).toEqual({ x: 0, y: 600 })
  })
  it('escribe las medidas en español', () => {
    expect([10, 50, 100, 150].map(stepText)).toEqual(['10 cm', '50 cm', '1 m', '1,5 m'])
  })
})

describe('nombres de símbolos', () => {
  const a = { ...makeSym('enchufe', P(0, 0), 1), name: 'E1' }
  const l = { ...makeSym('punto-luz', P(100, 0), 1), name: 'L1' }
  it('propone el siguiente código libre y, a un interruptor, sus luces', () => {
    expect(nameIdeas([a, l], makeSym('enchufe', P(0, 0), 1))[0]).toBe('E2')
    expect(nameIdeas([a, l], makeSym('interruptor', P(0, 0), 1))).toEqual(['I1', 'L1'])
  })
  it('las copias no repiten número', () => {
    expect(insertCopies([a, l], [a], 50, 0).doc[2]).toMatchObject({ name: 'E2' })
    expect(nextName(new Set(['Nevera']), 'Nevera')).toBe('Nevera')
  })
  it('el nombre queda fuera del dibujo, hacia la habitación o en el lado elegido', () => {
    const s = { ...a, rot: 90 }
    const auto = nameBox(s)!
    expect(auto.cx - auto.w / 2).toBeGreaterThan(40)
    const up = nameBox({ ...s, nameAt: 'up' })!
    expect(up.cy + up.h / 2).toBeLessThan(-20)
    expect(nameBox({ ...a, name: undefined })).toBeNull()
  })
  it('a un costado del mecanismo no se mete en la pared', () => {
    const n = nameBox({ ...a, name: 'Lavavajillas', rot: 90, nameAt: 'down' })!
    expect(n.cx - n.w / 2).toBeGreaterThanOrEqual(3.9)
  })
  it('se elige el símbolo tocando su nombre', () => {
    const n = nameBox(l)!
    expect(hitTest([l], P(n.cx + n.w / 2, n.cy), 5, 1)?.id).toBe(l.id)
  })
})

describe('edición', () => {
  it('al mover una pared las unidas la siguen y las habitaciones siguen cerradas', () => {
    const { doc, top } = house()
    const d = shiftWall(doc, top.id, 0, -100)
    expect(findRooms(d).map((r) => Math.round(r.area)).sort((a, b) => a - b)).toEqual([16, 20, 54])
  })
  it('puertas y símbolos acompañan a su pared', () => {
    const { doc, mid } = house()
    const door = makeOpening(doc, 'door', P(610, 600), 50, 5)!
    const m = mountOnWall(doc, P(580, 200), 50)!
    const sym = { ...makeSym('enchufe', m, 1), ...m }
    expect(m).toMatchObject({ x: 595, y: 200, rot: 270, on: mid.id })
    const d = shiftWall([...doc, door, sym], mid.id, -100, 0)
    expect(d.find((e) => e.id === sym.id)).toMatchObject({ x: 495, y: 200 })
    expect((d.find((e) => e.id === door.id) as Opening).at).toBe(600)
  })
  it('alargar una pared por su inicio no mueve sus ventanas', () => {
    const { doc, top } = house()
    const win = makeOpening(doc, 'window', P(300, 0), 50, 5)!
    const d = setWallEnds([...doc, win], top.id, P(-200, 0), P(1000, 0))
    expect((d.find((e) => e.id === win.id) as Opening).at).toBe(500)
    expect(wallLen(wallOf(d, top.id)!)).toBe(1200)
  })
  it('la última pared queda recta aunque las esquinas no casen', () => {
    const doc = [makeWall(P(-450, -600), P(450, -600), 'ext'), makeWall(P(450, -600), P(450, 400), 'ext'), makeWall(P(450, 400), P(-400, 400), 'ext')]
    const d = closeSquare(doc, makeWall(P(-400, 400), P(-450, -600), 'ext'), 60) as Wall[]
    expect(d[2].x2).toBe(-450)
    expect(d[3]).toMatchObject({ x1: -450, y1: 400, x2: -450, y2: -600 })
    // Una diagonal de verdad no se toca.
    expect((closeSquare(doc, makeWall(P(-400, 400), P(450, -600), 'ext'), 60) as Wall[])[3].x1).toBe(-400)
  })
  it('un rectángulo pegado a la fachada no duplica paredes', () => {
    const { doc } = house()
    expect(makeRect(doc.slice(0, 4), P(0, 0), P(300, 300), 'int')).toHaveLength(2)
  })
  it('borrar una pared se lleva sus huecos; borrar un símbolo, sus conexiones', () => {
    const { doc, top } = house()
    const win = makeOpening(doc, 'window', P(300, 0), 50, 5)!
    const a = { ...makeSym('interruptor', P(100, 10), 1), on: top.id }
    const b = makeSym('punto-luz', P(300, 300), 1)
    const c: Conn = { id: uid(), t: 'conn', a: a.id, b: b.id, pts: [], kind: 'mando', shape: 'recta' }
    const all: Doc = [...doc, win, a, b, c]
    const d = remove(all, [top.id])
    expect(d.some((e) => e.id === win.id)).toBe(false)
    expect(d.find((e) => e.id === a.id)).not.toHaveProperty('on')
    expect(remove(all, [b.id]).some((e) => e.t === 'conn')).toBe(false)
  })
  it('copia un conjunto completo con sus relaciones', () => {
    const { doc } = house()
    const door = makeOpening(doc, 'door', P(610, 600), 50, 5)!
    const all = [...doc, door]
    const els = pick(all, new Set(doc.map((e) => e.id)))
    const r = insertCopies(all, els, 1500, 0)
    expect(r.doc).toHaveLength(14)
    expect(findRooms(r.doc)).toHaveLength(6)
    const nd = r.doc.filter((e) => e.t === 'door')[1] as Opening
    expect(wallOf(r.doc, nd.wall)!.x1).toBe(2100)
  })
  it('duplicar un enchufe lo coloca más allá en su misma pared', () => {
    const { doc } = house()
    const m = mountOnWall(doc, P(200, 30), 60)!
    const s = { ...makeSym('enchufe', m, 1), ...m }
    expect(duplicateOffset([...doc, s], [s])).toEqual({ x: 60, y: 0 })
  })
  it('los nombres automáticos se recentran; los movidos a mano, no', () => {
    const { doc, mid } = house()
    const l = { id: uid(), t: 'text', x: 300, y: 400, text: 'SALÓN', size: 28, rot: 0, auto: true } as const
    const d = shiftWall([...doc, l], mid.id, -200, 0)
    expect(recenterLabels(d).find((e) => e.id === l.id)).toMatchObject({ x: 200, y: 400 })
    // Con una lámpara en el centro, el nombre baja para no taparla.
    const lamp = recenterLabels([...d, makeSym('punto-luz', P(200, 400), 1)]).find((e) => e.id === l.id)
    expect(lamp).toMatchObject({ x: 200, y: 458 })
    const manual = patch(d, l.id, { auto: false })
    expect(recenterLabels(manual)).toBe(manual)
  })
})
