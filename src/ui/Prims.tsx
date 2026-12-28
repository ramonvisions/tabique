import { memo } from 'react'
import { PAPER } from '../render/palette'
import { BASELINE, isText, toPathData } from '../render/prims'
import type { Node } from '../render/prims'
import { SYMBOLS } from '../symbols/library'
import type { SymKey } from '../model/types'

/** Pinta un nodo de la lista de dibujo como SVG. */
export const NodeView = memo(function NodeView({ n }: { n: Node }) {
  const m = n.m
  const t = m ? `translate(${m[0]} ${m[1]}) rotate(${m[2]}) scale(${m[3]})` : undefined
  return (
    <g transform={t}>
      {n.p?.map((p, i) =>
        isText(p) ? (
          <text
            key={i}
            x={p.x}
            y={p.y + p.size * BASELINE}
            fontSize={p.size}
            fontWeight={p.wt ?? 500}
            fill={p.f}
            textAnchor={p.a ?? 'start'}
            stroke={p.halo ? PAPER : undefined}
            strokeWidth={p.halo}
            strokeLinejoin="round"
            paintOrder="stroke"
            transform={p.rot ? `rotate(${p.rot} ${p.x} ${p.y})` : undefined}
          >
            {p.t}
          </text>
        ) : (
          <path
            key={i}
            d={toPathData(p.c)}
            fill={p.f ?? 'none'}
            stroke={p.s}
            strokeWidth={p.s ? p.w : undefined}
            strokeLinecap={p.cap}
            strokeLinejoin={p.join}
            strokeMiterlimit={6}
            strokeDasharray={p.dash?.join(' ')}
          />
        )
      )}
      {n.g?.map((g, i) => <NodeView key={i} n={g} />)}
    </g>
  )
})

const ICONS = new Map<SymKey, Node>(Object.values(SYMBOLS).map((d) => [d.key, { p: d.prims }]))

/** Símbolo suelto para botones y biblioteca, todos a la misma escala. */
export function SymIcon({ k, size = 44 }: { k: SymKey; size?: number }) {
  const b = SYMBOLS[k].box
  const cx = (b.x0 + b.x1) / 2
  const cy = (b.y0 + b.y1) / 2
  return (
    <svg className="simbolo" width={size} height={size} viewBox={`${cx - 43} ${cy - 43} 86 86`} aria-hidden="true">
      <NodeView n={ICONS.get(k)!} />
    </svg>
  )
}
