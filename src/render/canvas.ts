import { PAPER } from './palette'
import { BASELINE, FONT, isText } from './prims'
import type { Node, Prim } from './prims'

/** Pinta la lista de dibujo en un canvas 2D. */
export function paintNode(ctx: CanvasRenderingContext2D, n: Node): void {
  ctx.save()
  if (n.m) {
    ctx.translate(n.m[0], n.m[1])
    ctx.rotate((n.m[2] * Math.PI) / 180)
    ctx.scale(n.m[3], n.m[3])
  }
  n.p?.forEach((p) => paintPrim(ctx, p))
  n.g?.forEach((g) => paintNode(ctx, g))
  ctx.restore()
}

function paintPrim(ctx: CanvasRenderingContext2D, p: Prim) {
  if (isText(p)) {
    ctx.save()
    ctx.translate(p.x, p.y)
    if (p.rot) ctx.rotate((p.rot * Math.PI) / 180)
    // Se dibuja a tamaño fijo y se escala: algunos navegadores fallan con
    // cuerpos de letra menores que un píxel.
    const k = p.size / 100
    ctx.scale(k, k)
    ctx.font = `${p.wt ?? 500} 100px "${FONT}", "Helvetica Neue", Arial, sans-serif`
    ctx.textAlign = p.a === 'middle' ? 'center' : p.a === 'end' ? 'right' : 'left'
    ctx.textBaseline = 'alphabetic'
    if (p.halo) {
      ctx.strokeStyle = PAPER
      ctx.lineWidth = p.halo / k
      ctx.lineJoin = 'round'
      ctx.setLineDash([])
      ctx.strokeText(p.t, 0, 100 * BASELINE)
    }
    ctx.fillStyle = p.f
    ctx.fillText(p.t, 0, 100 * BASELINE)
    ctx.restore()
    return
  }
  ctx.beginPath()
  for (const c of p.c) {
    if (c[0] === 'M') ctx.moveTo(c[1], c[2])
    else if (c[0] === 'L') ctx.lineTo(c[1], c[2])
    else if (c[0] === 'C') ctx.bezierCurveTo(c[1], c[2], c[3], c[4], c[5], c[6])
    else ctx.closePath()
  }
  if (p.f) {
    ctx.fillStyle = p.f
    ctx.fill()
  }
  if (p.s) {
    ctx.strokeStyle = p.s
    ctx.lineWidth = p.w ?? 1
    ctx.lineCap = p.cap ?? 'butt'
    ctx.lineJoin = p.join ?? 'miter'
    ctx.miterLimit = 6
    ctx.setLineDash(p.dash ?? [])
    ctx.stroke()
  }
}
