/** Creación y entrega de archivos (compartir o descargar). */
import type { Doc } from '../model/types'
import { paintNode } from '../render/canvas'
import { makePdf } from '../render/pdf'
import { FONT } from '../render/prims'
import { composeSheet } from '../render/sheet'
import type { Sheet, SheetOpts } from '../render/sheet'

export const isIOS =
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

/** Nombre de archivo válido en cualquier sistema. */
export const fileName = (name: string, ext: string) =>
  `${name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Plano'}.${ext}`

export async function drawSheet(s: Sheet, canvas: HTMLCanvasElement, width: number): Promise<void> {
  // El canvas no espera a la tipografía: hay que tenerla cargada antes.
  await Promise.all([500, 600].map((w) => document.fonts.load(`${w} 20px "${FONT}"`))).catch(() => {})
  const k = width / s.w
  canvas.width = Math.round(s.w * k)
  canvas.height = Math.round(s.h * k)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.scale(k, k)
  s.nodes.forEach((n) => paintNode(ctx, n))
}

/** 300 ppp en A4: 8,7 megapíxeles, por debajo del límite de 16,7 de iOS. */
const DPMM = 300 / 25.4

export async function makeFile(doc: Doc, o: SheetOpts, type: 'pdf' | 'png'): Promise<File> {
  const s = composeSheet(doc, o)
  if (type === 'pdf') return new File([makePdf(s)], fileName(o.name, 'pdf'), { type: 'application/pdf' })
  const canvas = document.createElement('canvas')
  await drawSheet(s, canvas, s.w * DPMM)
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'))
  // Libera la memoria del canvas enseguida; en iOS es escasa.
  canvas.width = canvas.height = 0
  if (!blob) throw new Error('No se ha podido crear la imagen')
  return new File([blob], fileName(o.name, 'png'), { type: 'image/png' })
}

export const canShare = (f: File) => {
  try {
    return !!navigator.canShare?.({ files: [f] })
  } catch {
    return false
  }
}

export function download(f: File): void {
  const url = URL.createObjectURL(f)
  const a = document.createElement('a')
  a.href = url
  a.download = f.name
  document.body.append(a)
  a.click()
  a.remove()
  // Safari necesita que la URL siga viva un rato.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/**
 * Abre el menú de compartir (WhatsApp, Correo, AirDrop, Guardar en Archivos).
 * Debe llamarse directamente desde el toque, con el archivo ya preparado: iOS
 * lo bloquea si entre medias pasa tiempo.
 */
export async function share(f: File): Promise<'ok' | 'cancel' | 'fail'> {
  try {
    await navigator.share({ files: [f] })
    return 'ok'
  } catch (e) {
    return (e as DOMException).name === 'AbortError' ? 'cancel' : 'fail'
  }
}
