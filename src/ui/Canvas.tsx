import { useEffect, useMemo, useRef } from 'react'
import { attachGestures } from '../input/controller'
import { handlesFor } from '../input/handles'
import { pointAt, wallDir } from '../model/geometry'
import { find, symOf, wallOf } from '../model/ops'
import { roomAt } from '../model/rooms'
import { gridStep } from '../model/snap'
import type { Doc, El, Id, Pt } from '../model/types'
import { anchorOf, connPath } from '../render/connection'
import { toPathData } from '../render/prims'
import { labelSize, SceneBuilder, symCorners } from '../render/scene'
import { fitView, rooms } from '../state/actions'
import { get, set, useStore } from '../state/store'
import type { View } from '../state/store'
import { NodeView } from './Prims'

const pts = (p: Pt[]) => p.map((q) => `${q.x},${q.y}`).join(' ')

/** Cuadrícula en píxeles de pantalla: siempre nítida, sea cual sea el zoom. */
function Grid({ view, w, h, chosen }: { view: View; w: number; h: number; chosen: number }) {
  let step = gridStep(view.k, chosen)
  // Líneas fuertes cada medio metro o cada metro cuando el cuadro lo permite.
  let big = step < 20 && 50 % step === 0 ? 50 / step : step < 100 && 100 % step === 0 ? 100 / step : 5
  // De lejos se juntarían demasiado: se dibujan solo algunas, siempre sobre la cuadrícula real.
  while (step * view.k < 6) {
    step *= big
    big = 5
  }
  const s = step * view.k
  let thin = ''
  let bold = ''
  const run = (from: number, to: number, off: number, mk: (v: number) => string) => {
    for (let i = Math.ceil((from - off) / s); i * s + off <= to; i++) {
      const v = Math.round(i * s + off) + 0.5
      if (i % big === 0) bold += mk(v)
      else thin += mk(v)
    }
  }
  run(0, w, view.x, (v) => `M${v} 0V${h}`)
  run(0, h, view.y, (v) => `M0 ${v}H${w}`)
  return (
    <>
      <path d={thin} className="cuad" />
      <path d={bold} className="cuad fuerte" />
    </>
  )
}

/** Contorno de selección de un elemento, en coordenadas del plano. */
function Outline({ doc, e, px }: { doc: Doc; e: El; px: number }) {
  if (e.t === 'wall') {
    const d = wallDir(e)
    const m = e.th / 2 + 4 * px
    const c = [
      { x: e.x1 - d.x * 4 * px, y: e.y1 - d.y * 4 * px },
      { x: e.x2 + d.x * 4 * px, y: e.y2 + d.y * 4 * px }
    ]
    const n = { x: -d.y * m, y: d.x * m }
    return (
      <polygon
        className="sel"
        strokeWidth={1.5 * px}
        points={pts([
          { x: c[0].x + n.x, y: c[0].y + n.y },
          { x: c[1].x + n.x, y: c[1].y + n.y },
          { x: c[1].x - n.x, y: c[1].y - n.y },
          { x: c[0].x - n.x, y: c[0].y - n.y }
        ])}
      />
    )
  }
  if (e.t === 'sym') return <polygon className="sel" strokeWidth={1.5 * px} points={pts(symCorners(e, (4 * px) / e.k))} />
  if (e.t === 'text') {
    const s = labelSize(e)
    const [w, h] = e.rot === 90 ? [s.h, s.w] : [s.w, s.h]
    const m = 5 * px
    return <rect className="sel" strokeWidth={1.5 * px} x={e.x - w / 2 - m} y={e.y - h / 2 - m} width={w + m * 2} height={h + m * 2} />
  }
  if (e.t === 'conn') {
    const a = symOf(doc, e.a)
    const b = symOf(doc, e.b)
    return a && b ? <path className="sel-linea" strokeWidth={9 * px} d={toPathData(connPath(e, a, b).c)} /> : null
  }
  const w = wallOf(doc, e.wall)
  if (!w) return null
  const d = wallDir(w)
  const c = pointAt(w, e.at)
  const m = 4 * px
  const out = e.t === 'door' ? e.w : 0
  const lo = -w.th / 2 - m - (e.side === 1 ? out : 0)
  const hi = w.th / 2 + m + (e.side === 0 ? out : 0)
  return (
    <rect
      className="sel"
      strokeWidth={1.5 * px}
      transform={`translate(${c.x} ${c.y}) rotate(${(Math.atan2(d.y, d.x) * 180) / Math.PI})`}
      x={-e.w / 2 - m}
      y={lo}
      width={e.w + m * 2}
      height={hi - lo}
    />
  )
}

function Glow({ doc, id, px }: { doc: Doc; id: Id; px: number }) {
  const s = symOf(doc, id)
  if (!s) return null
  const a = anchorOf(s)
  return <circle className="halo" cx={a.p.x} cy={a.p.y} r={a.r + 7 * px} strokeWidth={2 * px} />
}

export function Canvas() {
  const ref = useRef<SVGSVGElement>(null)
  const builder = useRef(new SceneBuilder())
  const doc = useStore((s) => s.draft ?? s.doc)
  const view = useStore((s) => s.view)
  const size = useStore((s) => s.size)
  const settings = useStore((s) => s.settings)
  const sel = useStore((s) => s.sel)
  const hud = useStore((s) => s.hud)
  const wire = useStore((s) => s.wire)
  const room = useStore((s) => s.room)
  const tool = useStore((s) => s.tool)
  const multi = useStore((s) => s.multi)

  const items = useMemo(() => builder.current.build(doc, settings.measures), [doc, settings.measures])
  const px = 1 / view.k

  useEffect(() => {
    const el = ref.current!
    const off = attachGestures(el)
    let first = true
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth
      const h = el.clientHeight
      const old = get().size
      if (!w || !h || (w === old.w && h === old.h)) return
      const v = get().view
      // Al girar el móvil o cambiar el tamaño, el plano sigue centrado.
      set({ size: { w, h }, view: first ? v : { ...v, x: v.x + (w - old.w) / 2, y: v.y + (h - old.h) / 2 } })
      if (first || Math.abs(w - old.w) > 80) requestAnimationFrame(fitView)
      first = false
    })
    ro.observe(el)
    return () => {
      off()
      ro.disconnect()
    }
  }, [])

  const toS = (p: Pt): Pt => ({ x: p.x * view.k + view.x, y: p.y * view.k + view.y })
  const picked = sel.flatMap((id) => find(doc, id) ?? [])
  const handles = multi || wire ? [] : handlesFor(doc, sel, view.k)
  const lit = room ? roomAt(rooms(doc), room) : null

  let wirePts: Pt[] = []
  if (wire) {
    const a = symOf(doc, wire.from)
    if (a) wirePts = [anchorOf(a).p, ...wire.pts]
    if (hud?.wireTo) wirePts.push(hud.wireTo)
  }

  return (
    <svg ref={ref} className={`lienzo ${tool === 'select' ? '' : 'dibujo'}`} role="application" aria-label="Plano de la vivienda">
      {settings.grid && size.w > 0 && <Grid view={view} w={size.w} h={size.h} chosen={settings.step} />}
      <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
        {lit && <polygon className="habitacion" points={pts(lit.poly)} />}
        {items.map((i) => (
          <NodeView key={i.id} n={i.node} />
        ))}
        {picked.map((e) => (
          <Outline key={e.id} doc={doc} e={e} px={px} />
        ))}
        {wire && <Glow doc={doc} id={wire.from} px={px} />}
        {hud?.glow && <Glow doc={doc} id={hud.glow} px={px} />}
      </g>
      <g className="ayudas">
        {hud?.guides?.map((g, i) => {
          const a = toS(g.a)
          const b = toS(g.b)
          return <line key={i} className="guia" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
        })}
        {wirePts.length > 0 && (
          <>
            <polyline className="hilo" points={pts(wirePts.map(toS))} />
            {wire!.pts.map((p, i) => {
              const q = toS(p)
              return <circle key={i} className="tirador" cx={q.x} cy={q.y} r={5} />
            })}
          </>
        )}
        {hud?.marquee && (
          <rect
            className="marco"
            x={Math.min(toS(hud.marquee.a).x, toS(hud.marquee.b).x)}
            y={Math.min(toS(hud.marquee.a).y, toS(hud.marquee.b).y)}
            width={Math.abs(hud.marquee.a.x - hud.marquee.b.x) * view.k}
            height={Math.abs(hud.marquee.a.y - hud.marquee.b.y) * view.k}
          />
        )}
        {handles.map((h) => {
          const p = toS(h.p)
          const f = h.from && toS(h.from)
          return (
            <g key={h.key}>
              {f && <line className="brazo" x1={f.x} y1={f.y} x2={p.x} y2={p.y} />}
              <circle className={`tirador ${h.kind}`} cx={p.x} cy={p.y} r={h.kind === 'add' ? 6 : 8.5} />
            </g>
          )
        })}
        {hud?.dot && <Dot p={toS(hud.dot.p)} strong={hud.dot.strong} />}
        {hud?.tag && <Tag p={toS(hud.tag.p)} text={hud.tag.text} w={size.w} />}
      </g>
    </svg>
  )
}

/** Marca del punto activo, mayor que la yema del dedo para que se vea alrededor. */
function Dot({ p, strong }: { p: Pt; strong: boolean }) {
  return (
    <g className={strong ? 'punto unido' : 'punto'}>
      <circle cx={p.x} cy={p.y} r={26} className="aro" />
      <circle cx={p.x} cy={p.y} r={4} />
    </g>
  )
}

function Tag({ p, text, w }: { p: Pt; text: string; w: number }) {
  const wide = text.length * 8 + 22
  const x = Math.min(Math.max(p.x, wide / 2 + 8), w - wide / 2 - 8)
  // Por encima del dedo; si no cabe, por debajo.
  const y = p.y > 150 ? p.y - 62 : p.y + 62
  return (
    <g className="etiqueta" transform={`translate(${x} ${y})`}>
      <rect x={-wide / 2} y={-15} width={wide} height={30} />
      <text textAnchor="middle" y={5.5}>
        {text}
      </text>
    </g>
  )
}
