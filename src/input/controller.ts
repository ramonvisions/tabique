/**
 * Gestos del lienzo.
 *
 * Reglas (las mismas con cualquier herramienta):
 *  - Dos dedos: siempre zoom y desplazamiento. Si había un trazo a medias, se cancela.
 *  - Un dedo: lo que diga la herramienta.
 *  - En "Seleccionar", arrastrar solo mueve lo que ya está seleccionado; sobre
 *    lo demás desplaza el lienzo. Así no se mueve nada sin querer.
 *
 * Usa Pointer Events y bloquea los gestos propios de Safari (zoom de página,
 * lupa, menú contextual y retroceso desde el borde) solo sobre el lienzo.
 */
import { dist, meters, wallLen } from '../model/geometry'
import { hitTest, distTo } from '../model/hit'
import { closeSquare, find, makeOpening, makeRect, makeSym, makeWall, remove, symOf, labelIn } from '../model/ops'
import { roomAt } from '../model/rooms'
import { fineStep, gridStep, snapPoint } from '../model/snap'
import type { Conn, ConnKind, Doc, El, Id, Pt, SymKey } from '../model/types'
import { uid } from '../model/types'
import { symCorners } from '../render/scene'
import { closeNaming, commit, rooms, select, toast, toWorld, zoomAt } from '../state/actions'
import { get, set } from '../state/store'
import { dragHandle, dragSelection, dropBend, placeSym } from './drag'
import type { Ctx } from './drag'
import { handlesFor } from './handles'

interface Action {
  /** Se llama al empezar a moverse y en cada movimiento. */
  move?(w: Pt, s: Pt): void
  up?(w: Pt, s: Pt, tap: boolean): void
  cancel?(): void
  /** Vista previa al dejar el dedo quieto un instante. */
  hold?(w: Pt): void
  holdMs?: number
}

const ctx = (touch: boolean): Ctx => {
  const s = get()
  return { doc: s.doc, rooms: rooms(s.doc), on: s.settings.snap, k: s.view.k, step: gridStep(s.view.k, s.settings.step), touch }
}

/** Pasos de 5 cm en una pared; sin ajuste, posición libre. */
const openStep = () => (get().settings.snap ? 5 : 0)

const LIGHTING: SymKey[] = ['punto-luz', 'luminaria', 'downlight', 'aplique', 'lampara', 'interruptor', 'interruptor2', 'conmutador', 'cruzamiento', 'detector']
const DATA: SymKey[] = ['tv', 'telefono', 'datos']

/** Tipo de conexión más probable según lo que une. */
export function guessKind(a: SymKey, b: SymKey): ConnKind {
  if (DATA.includes(a) || DATA.includes(b)) return 'datos'
  if (LIGHTING.includes(a) && LIGHTING.includes(b)) return 'mando'
  return 'fuerza'
}

export function attachGestures(el: SVGSVGElement): () => void {
  const pointers = new Map<number, Pt>()
  let action: Action | null = null
  let start: Pt = { x: 0, y: 0 }
  let startW: Pt = { x: 0, y: 0 }
  let moved = false
  let slop = 8
  let holdTimer = 0
  let pinch: { d: number; c: Pt } | null = null
  /** Tras un gesto de dos dedos se ignora el dedo que quede hasta levantarlo. */
  let blocked = false
  let space = false

  const local = (e: { clientX: number; clientY: number }): Pt => {
    const r = el.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const stopHold = () => {
    clearTimeout(holdTimer)
    holdTimer = 0
  }

  const cancel = () => {
    stopHold()
    action?.cancel?.()
    action = null
    set({ draft: null, hud: null })
  }

  // ------------------------------------------------------- Acciones de un dedo

  const pan = (): Action => {
    const v0 = get().view
    return {
      move: (_w, s) => set({ view: { ...v0, x: v0.x + s.x - start.x, y: v0.y + s.y - start.y } })
    }
  }

  const drawWall = (touch: boolean): Action => {
    const s = get()
    const kind = s.tool === 'int' ? 'int' : 'ext'
    const opt = () => {
      const { view, settings } = get()
      return { doc: s.doc, on: settings.snap, step: gridStep(view.k, settings.step), cmPerPx: 1 / view.k, touch }
    }
    const a = snapPoint(startW, opt()).p
    let doc: Doc | null = null
    return {
      move: (w) => {
        const rect = s.wallMode === 'rect'
        const r = snapPoint(w, rect ? opt() : { ...opt(), from: a })
        const b = r.p
        const min = Math.max(12, 10 / s.view.k)
        const hud = { guides: r.guides, dot: { p: b, strong: r.kind === 'end' || r.kind === 'wall' } }
        if (rect) {
          const ok = Math.abs(b.x - a.x) > min && Math.abs(b.y - a.y) > min
          doc = ok ? [...s.doc, ...makeRect(s.doc, a, b, kind)] : null
          const text = `${meters(Math.abs(b.x - a.x))} × ${meters(Math.abs(b.y - a.y))}`
          set({ draft: doc, hud: { ...hud, tag: ok ? { p: b, text } : undefined } })
        } else {
          const wall = makeWall(a, b, kind)
          doc = wallLen(wall) <= min ? null : r.kind === 'end' && opt().on ? closeSquare(s.doc, wall, 24 / s.view.k) : [...s.doc, wall]
          set({ draft: doc, hud: { ...hud, tag: doc ? { p: b, text: meters(wallLen(wall)) } : undefined } })
        }
      },
      up: (_w, _s, tap) => {
        if (tap) {
          set({ hud: null, draft: null })
          toast('Mantén el dedo y arrastra para dibujar')
        } else commit(doc ?? s.doc)
      }
    }
  }

  const placeOpening = (touch: boolean): Action => {
    const s = get()
    const t = s.tool === 'window' ? 'window' : 'door'
    const at = (w: Pt) => makeOpening(s.doc, t, w, (touch ? 30 : 16) / s.view.k, openStep())
    const show = (w: Pt) => {
      const o = at(w)
      set({ draft: o ? [...s.doc, o] : null, sel: [] })
    }
    return {
      hold: show,
      holdMs: 140,
      move: show,
      up: (w) => {
        const o = at(w)
        if (o) return commit([...s.doc, o], { sel: [o.id] })
        set({ draft: null, hud: null })
        toast(s.doc.some((e) => e.t === 'wall') ? 'Toca encima de una pared' : 'Primero dibuja una pared')
      }
    }
  }

  const placeSymbol = (touch: boolean): Action => {
    const s = get()
    const sym = makeSym(s.symKey, startW, s.symScale)
    const at = (w: Pt) => placeSym({ ...sym, x: w.x, y: w.y }, w, ctx(touch))
    const show = (w: Pt) => {
      const r = at(w)
      set({ draft: [...s.doc, r.s], hud: { guides: r.guides }, sel: [] })
    }
    return {
      hold: show,
      holdMs: 140,
      move: show,
      up: (w, _s, tap) => {
        // Tocar justo encima de otro símbolo lo selecciona en vez de apilar uno nuevo.
        const under = tap ? hitTest(s.doc, w, 2, 1 / s.view.k, (e) => e.t === 'sym') : null
        if (under) return set({ sel: [under.id], draft: null, hud: null })
        const r = at(w)
        commit([...s.doc, r.s], { sel: [r.s.id] })
      }
    }
  }

  const symUnder = (w: Pt, touch: boolean) =>
    hitTest(get().doc, w, touch ? 18 : 8, 1 / get().view.k, (e) => e.t === 'sym')

  const finishWire = (to: Id) => {
    const s = get()
    const { from, pts } = s.wire!
    const a = symOf(s.doc, from)
    const b = symOf(s.doc, to)
    if (!a || !b) return set({ wire: null, hud: null })
    const kind = guessKind(a.s, b.s)
    const twin = s.doc.find(
      (e) => e.t === 'conn' && e.kind === kind && ((e.a === from && e.b === to) || (e.a === to && e.b === from))
    )
    if (twin) return set({ wire: null, hud: null, sel: [twin.id] })
    const c: Conn = { id: uid(), t: 'conn', a: from, b: to, pts, kind, shape: s.connShape }
    commit([...s.doc, c], { wire: null, sel: [c.id] })
  }

  const connect = (touch: boolean): Action => {
    const s = get()
    const hit = symUnder(startW, touch)
    const f = fineStep(gridStep(s.view.k, s.settings.step))
    const snapBend = (w: Pt): Pt => (s.settings.snap ? { x: Math.round(w.x / f) * f, y: Math.round(w.y / f) * f } : w)
    if (!s.wire && !hit) {
      const p = pan()
      return {
        move: p.move,
        up: (w, _s, tap) => {
          if (!tap) return
          const c = hitTest(s.doc, w, touch ? 16 : 7, 1 / s.view.k, (e) => e.t === 'conn')
          set({ sel: c ? [c.id] : [] })
          if (!c) toast(s.doc.some((e) => e.t === 'sym') ? 'Empieza tocando un símbolo' : 'Primero coloca algún símbolo')
        }
      }
    }
    const fresh = !s.wire
    if (fresh) set({ wire: { from: hit!.id, pts: [] }, sel: [] })
    const from = get().wire!.from
    return {
      move: (w) => {
        const t = symUnder(w, touch)
        set({ hud: { wireTo: w, glow: t && t.id !== from ? t.id : undefined } })
      },
      up: (w, _s, tap) => {
        const t = symUnder(w, touch)
        if (t && t.id !== from) return finishWire(t.id)
        if (t) {
          // Tocar otra vez el origen lo suelta.
          return set(fresh ? { hud: null } : { hud: null, wire: null })
        }
        if (tap && fresh) return set({ hud: null })
        const wire = get().wire!
        set({ wire: { from, pts: [...wire.pts, snapBend(w)] }, hud: null })
      },
      cancel: () => fresh && set({ wire: null })
    }
  }

  const writeText = (touch: boolean): Action => {
    const s = get()
    const p = pan()
    return {
      move: p.move,
      up: (w, _s, tap) => {
        if (!tap) return
        const old = hitTest(s.doc, w, touch ? 12 : 6, 1 / s.view.k, (e) => e.t === 'text')
        if (old?.t === 'text') return set({ naming: { at: old, id: old.id, auto: !!old.auto }, sel: [old.id] })
        const sym = hitTest(s.doc, w, touch ? 6 : 2, 1 / s.view.k, (e) => e.t === 'sym')
        if (sym?.t === 'sym') return set({ naming: { at: sym, id: sym.id, auto: false }, sel: [sym.id], room: null })
        const r = roomAt(rooms(s.doc), w)
        const free = r && !labelIn(s.doc, r.poly)
        set({ naming: { at: free ? r.center : w, id: null, auto: !!free }, sel: [], room: free ? w : null })
      }
    }
  }

  const erase = (touch: boolean): Action => {
    const s = get()
    const gone = new Set<Id>()
    // Una pasada borra solo elementos del tipo que se toca primero: así, al
    // borrar un enchufe no se pierde también la pared que tiene detrás.
    let type: El['t'] | null = null
    let last = startW
    const rub = (w: Pt, tol: number) => {
      const steps = Math.max(1, Math.ceil((dist(last, w) * s.view.k) / 6))
      for (let i = 1; i <= steps; i++) {
        const p = { x: last.x + ((w.x - last.x) * i) / steps, y: last.y + ((w.y - last.y) * i) / steps }
        const h = hitTest(s.doc, p, tol, 1 / s.view.k, (e) => !gone.has(e.id) && (!type || e.t === type))
        if (h) {
          type = h.t
          gone.add(h.id)
        }
      }
      last = w
    }
    const show = () => set({ draft: gone.size ? remove(s.doc, gone) : null })
    return {
      move: (w) => {
        rub(w, touch ? 8 : 4)
        show()
      },
      up: (w, _s, tap) => {
        if (tap) rub(w, touch ? 16 : 7)
        if (!gone.size) return set({ draft: null, hud: null })
        commit(remove(s.doc, gone), { sel: [] })
      }
    }
  }

  const moveSelection = (sel: readonly Id[], touch: boolean, onTap?: () => void): Action => {
    const c = ctx(touch)
    let doc = c.doc
    return {
      move: (w) => {
        const r = dragSelection(sel, { x: w.x - startW.x, y: w.y - startW.y }, c)
        doc = r.doc
        set({ draft: doc, hud: { guides: r.guides } })
      },
      up: (_w, _s, tap) => {
        if (tap) {
          set({ draft: null, hud: null })
          onTap?.()
        } else commit(doc)
      }
    }
  }

  const moveHandle = (id: Id, key: string, touch: boolean): Action => {
    const c = ctx(touch)
    let doc = c.doc
    return {
      move: (w) => {
        const r = dragHandle(id, key, w, c)
        doc = r.doc
        const e = find(doc, id)
        let tag
        if (e?.t === 'wall' && r.dot) tag = { p: r.dot, text: meters(wallLen(e)) }
        else if (e?.t === 'door' || e?.t === 'window') tag = { p: w, text: meters(e.w) }
        else if (e?.t === 'sym') tag = { p: w, text: `${e.rot}°` }
        set({ draft: doc, hud: { guides: r.guides, tag, dot: r.dot && { p: r.dot, strong: true } } })
      },
      up: (_w, _s, tap) => {
        if (tap) return set({ draft: null, hud: null })
        if (key[0] === 'p' || key[0] === 'a') doc = dropBend(doc, id, Number(key.slice(1)), 9 / c.k)
        commit(doc)
      }
    }
  }

  const marquee = (): Action => {
    const s = get()
    const base = s.multi ? s.sel : []
    let sel: readonly Id[] = base
    return {
      move: (w) => {
        const [x0, x1] = [Math.min(startW.x, w.x), Math.max(startW.x, w.x)]
        const [y0, y1] = [Math.min(startW.y, w.y), Math.max(startW.y, w.y)]
        const inBox = (p: Pt) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1
        const hits = s.doc.filter((e) => {
          if (e.t === 'wall') return inBox({ x: e.x1, y: e.y1 }) && inBox({ x: e.x2, y: e.y2 })
          if (e.t === 'sym') return symCorners(e).every(inBox)
          return e.t === 'text' && inBox(e)
        })
        sel = [...new Set([...base, ...hits.map((e) => e.id)])]
        set({ sel, room: null, hud: { marquee: { a: startW, b: w } } })
      },
      up: () => set({ hud: null, multi: get().sel.length > 1 })
    }
  }

  const selectTool = (touch: boolean, add: boolean): Action => {
    const s = get()
    const px = 1 / s.view.k
    const multi = s.multi || add
    const hit = hitTest(s.doc, startW, touch ? 18 : 6, px, multi ? (e) => e.t !== 'conn' : undefined)
    const inSel = hit && s.sel.includes(hit.id)
    // Lo seleccionado tiene un margen mayor para agarrarlo con el dedo.
    const grabbed =
      !add &&
      (inSel ||
        s.sel.some((id) => {
          const e = find(s.doc, id)
          return e && e.t !== 'conn' && distTo(s.doc, e, startW) * s.view.k < (touch ? 22 : 5) && !(hit && !touch)
        }))

    const tap = () => {
      if (multi) {
        if (!hit) return
        const next = inSel ? s.sel.filter((i) => i !== hit.id) : [...s.sel, hit.id]
        return set({ sel: next, multi: next.length > 0 && (s.multi || next.length > 1), room: null })
      }
      if (hit) {
        if (inSel && hit.t === 'text') return set({ naming: { at: hit, id: hit.id, auto: !!hit.auto } })
        return select([hit.id])
      }
      const r = roomAt(rooms(s.doc), startW)
      set({ sel: [], props: false, naming: null, room: r ? startW : null })
    }

    const longPress = (): void => {
      if (!hit || hit.t === 'conn' || s.multi) return
      set({ multi: true, sel: inSel ? s.sel : [hit.id], room: null, draft: null, hud: null })
      toast('Toca más elementos para añadirlos')
      action = null
      blocked = true
    }

    if (grabbed) return { ...moveSelection(s.sel, touch, tap), hold: longPress, holdMs: 480 }
    if (!touch && hit && !multi && hit.t !== 'conn') {
      // Con ratón se puede agarrar y mover directamente.
      const a = moveSelection([hit.id], touch, tap)
      return { ...a, move: (w, sc) => (get().sel[0] !== hit.id && set({ sel: [hit.id], room: null }), a.move!(w, sc)) }
    }
    if (!touch || (multi && !hit)) {
      const m = marquee()
      return { move: m.move, up: (w, sc, t) => (t ? tap() : m.up!(w, sc, t)) }
    }
    const p = pan()
    return { move: p.move, up: (_w, _s, t) => t && tap(), hold: longPress, holdMs: 480 }
  }

  const begin = (e: PointerEvent): Action => {
    const s = get()
    const touch = e.pointerType !== 'mouse'
    if (e.button === 1 || space) return pan()

    // El elemento recién colocado se puede ajustar sin cambiar de herramienta.
    if (s.sel.length === 1 && s.tool !== 'erase' && !s.multi && !s.wire) {
      const el0 = find(s.doc, s.sel[0])
      let best = touch ? 24 : 10
      let key: string | null = null
      const size = el0?.t === 'wall' ? wallLen(el0) * s.view.k : el0?.t === 'door' || el0?.t === 'window' ? el0.w * s.view.k : Infinity
      best = Math.min(best, Math.max(size / 3, 8))
      for (const h of handlesFor(s.doc, s.sel, s.view.k)) {
        const d = dist(h.p, startW) * s.view.k
        if (d < best) {
          best = d
          key = h.key
        }
      }
      if (key) return moveHandle(s.sel[0], key, touch)
      if ((s.tool === 'sym' || s.tool === 'door' || s.tool === 'window') && el0 && distTo(s.doc, el0, startW) * s.view.k < (touch ? 8 : 2))
        return moveSelection(s.sel, touch)
    }

    switch (s.tool) {
      case 'ext':
      case 'int':
        return drawWall(touch)
      case 'door':
      case 'window':
        return placeOpening(touch)
      case 'sym':
        return placeSymbol(touch)
      case 'conn':
        return connect(touch)
      case 'text':
        return writeText(touch)
      case 'erase':
        return erase(touch)
      default:
        return selectTool(touch, e.shiftKey)
    }
  }

  // ------------------------------------------------------------------ Eventos

  const onDown = (e: PointerEvent) => {
    if (e.button === 2) return
    e.preventDefault()
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    if (get().panel === 'view') set({ panel: null })
    pointers.set(e.pointerId, local(e))
    try {
      el.setPointerCapture(e.pointerId)
    } catch {
      /* el puntero ya no existe */
    }
    if (pointers.size === 2) {
      cancel()
      blocked = true
      const [a, b] = [...pointers.values()]
      pinch = { d: dist(a, b), c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
      return
    }
    if (pointers.size > 2 || blocked) return
    if (get().naming) {
      closeNaming()
      blocked = true
      return
    }
    start = local(e)
    startW = toWorld(start)
    moved = false
    slop = e.pointerType === 'mouse' ? 3 : 8
    action = begin(e)
    if (action.hold) {
      holdTimer = window.setTimeout(() => {
        holdTimer = 0
        if (!moved) action?.hold?.(startW)
      }, action.holdMs)
    }
  }

  const onMove = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return
    const p = local(e)
    pointers.set(e.pointerId, p)
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()]
      const d = dist(a, b)
      const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const v = get().view
      set({ view: { ...v, x: v.x + c.x - pinch.c.x, y: v.y + c.y - pinch.c.y } })
      if (pinch.d > 0 && d > 0) zoomAt(c, d / pinch.d)
      pinch = { d, c }
      return
    }
    if (blocked || !action) return
    if (!moved && dist(p, start) < slop) return
    if (!moved) {
      moved = true
      stopHold()
    }
    action.move?.(toWorld(p), p)
  }

  const onUp = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return
    const p = local(e)
    pointers.delete(e.pointerId)
    if (pointers.size < 2) pinch = null
    if (!blocked && action) {
      stopHold()
      const a = action
      action = null
      if (moved) a.move?.(toWorld(p), p)
      a.up?.(moved ? toWorld(p) : startW, p, !moved)
    }
    if (pointers.size === 0) blocked = false
  }

  const onCancel = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return
    cancel()
    if (pointers.size < 2) pinch = null
    blocked = pointers.size > 0
  }

  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    const v = get().view
    // Pellizco de trackpad o rueda de ratón: zoom. Dos dedos en trackpad: mover.
    const wheel = e.deltaMode !== 0 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY))
    if (e.ctrlKey || e.metaKey || wheel) zoomAt(local(e), Math.exp(-e.deltaY * (e.ctrlKey && !wheel ? 0.012 : 0.0016)))
    else set({ view: { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY } })
  }

  // Safari en Mac no convierte el pellizco del trackpad en rueda.
  let lastScale = 1
  const onGesture = (e: Event) => {
    e.preventDefault()
    if (pointers.size) return
    const g = e as Event & { scale: number; clientX: number; clientY: number }
    if (e.type === 'gesturestart') lastScale = 1
    else if (e.type === 'gesturechange') {
      zoomAt(local(g), g.scale / lastScale)
      lastScale = g.scale
    }
  }

  const block = (e: Event) => e.preventDefault()
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== 'Space' || /INPUT|TEXTAREA|BUTTON/.test((e.target as HTMLElement).tagName)) return
    space = e.type === 'keydown'
    el.classList.toggle('mano', space)
    e.preventDefault()
  }

  const hard = { passive: false } as const
  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointercancel', onCancel)
  el.addEventListener('wheel', onWheel, hard)
  // Con los eventos táctiles anulados, Safari no amplía, ni saca la lupa, ni
  // vuelve atrás al arrastrar desde el borde. Los Pointer Events siguen llegando.
  el.addEventListener('touchstart', block, hard)
  el.addEventListener('touchmove', block, hard)
  el.addEventListener('contextmenu', block)
  const G = ['gesturestart', 'gesturechange', 'gestureend']
  G.forEach((g) => document.addEventListener(g, onGesture, hard))
  window.addEventListener('keydown', onKey)
  window.addEventListener('keyup', onKey)

  return () => {
    stopHold()
    el.removeEventListener('pointerdown', onDown)
    el.removeEventListener('pointermove', onMove)
    el.removeEventListener('pointerup', onUp)
    el.removeEventListener('pointercancel', onCancel)
    el.removeEventListener('wheel', onWheel)
    el.removeEventListener('touchstart', block)
    el.removeEventListener('touchmove', block)
    el.removeEventListener('contextmenu', block)
    G.forEach((g) => document.removeEventListener(g, onGesture))
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('keyup', onKey)
  }
}

