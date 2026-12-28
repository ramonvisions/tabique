/**
 * Generador de PDF mínimo: una página vectorial con la tipografía incrustada.
 *
 * El plano solo necesita trazos, rellenos y texto, así que un escritor propio
 * de unas líneas sustituye a una librería de cientos de KB y mantiene el PDF
 * vectorial (nítido a cualquier zoom y con el texto seleccionable).
 */
import f500 from '../assets/barlow-500.ttf?inline'
import f600 from '../assets/barlow-600.ttf?inline'
import { fontMetrics, textWidth, winAnsi } from './metrics'
import { PAPER } from './palette'
import { BASELINE, isText } from './prims'
import type { Node, PathPrim, TextPrim } from './prims'

const MM = 72 / 25.4
const num = (n: number) => {
  const s = n.toFixed(3).replace(/\.?0+$/, '')
  return s === '-0' ? '0' : s
}

function rgb(hex: string): string {
  const v = parseInt(hex.slice(1), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => num(c / 255)).join(' ')
}

const CAP = { butt: 0, round: 1, square: 2 }
const JOIN = { miter: 0, round: 1, bevel: 2 }

function pathOps(p: PathPrim, out: string[]) {
  if (p.f) out.push(`${rgb(p.f)} rg`)
  if (p.s)
    out.push(
      `${rgb(p.s)} RG ${num(p.w ?? 1)} w ${CAP[p.cap ?? 'butt']} J ${JOIN[p.join ?? 'miter']} j [${(p.dash ?? [])
        .map(num)
        .join(' ')}] 0 d`
    )
  for (const c of p.c) {
    if (c[0] === 'M') out.push(`${num(c[1])} ${num(c[2])} m`)
    else if (c[0] === 'L') out.push(`${num(c[1])} ${num(c[2])} l`)
    else if (c[0] === 'C') out.push(`${c.slice(1).map((v) => num(v as number)).join(' ')} c`)
    else out.push('h')
  }
  out.push(p.f && p.s ? 'B' : p.f ? 'f' : 'S')
}

function encode(t: string): string {
  let s = ''
  for (const ch of t.normalize('NFC')) {
    const c = winAnsi(ch) ?? 63
    s += c === 40 || c === 41 || c === 92 ? '\\' + String.fromCharCode(c) : c < 127 ? String.fromCharCode(c) : '\\' + c.toString(8)
  }
  return s
}

function textOps(p: TextPrim, out: string[]) {
  const wt = p.wt ?? 500
  const w = textWidth(p.t, p.size, wt)
  const dx = p.a === 'middle' ? -w / 2 : p.a === 'end' ? -w : 0
  const a = ((p.rot ?? 0) * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  const by = p.size * BASELINE
  const x = p.x + dx * c - by * s
  const y = p.y + dx * s + by * c
  // El eje Y de la página va invertido; el texto se vuelve a enderezar aquí.
  const place = `/${wt === 600 ? 'F2' : 'F1'} ${num(p.size)} Tf ${num(c)} ${num(s)} ${num(s)} ${num(-c)} ${num(x)} ${num(y)} Tm (${encode(p.t)}) Tj`
  if (p.halo) out.push(`${rgb(PAPER)} RG ${num(p.halo)} w 1 j [] 0 d BT 1 Tr ${place} 0 Tr ET`)
  out.push(`${rgb(p.f)} rg BT ${place} ET`)
}

function nodeOps(n: Node, out: string[]) {
  out.push('q')
  if (n.m) {
    const [x, y, deg, k] = n.m
    const a = (deg * Math.PI) / 180
    const c = Math.cos(a) * k
    const s = Math.sin(a) * k
    out.push(`${c.toFixed(6)} ${s.toFixed(6)} ${(-s).toFixed(6)} ${c.toFixed(6)} ${num(x)} ${num(y)} cm`)
  }
  n.p?.forEach((p) => (isText(p) ? textOps(p, out) : pathOps(p, out)))
  n.g?.forEach((g) => nodeOps(g, out))
  out.push('Q')
}

function decode64(url: string): string {
  return atob(url.slice(url.indexOf(',') + 1))
}

/** Texto PDF en UTF-16BE, para que el título admita cualquier carácter. */
function hexText(t: string): string {
  let s = 'FEFF'
  for (let i = 0; i < t.length; i++) s += t.charCodeAt(i).toString(16).padStart(4, '0')
  return `<${s.toUpperCase()}>`
}

function pdfDate(d: Date): string {
  const z = (n: number) => String(n).padStart(2, '0')
  return `(D:${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())})`
}

export interface PdfPage {
  /** Medidas en milímetros. */
  w: number
  h: number
  nodes: Node[]
  title: string
}

export function makePdf(page: PdfPage, now = new Date()): Uint8Array<ArrayBuffer> {
  const W = page.w * MM
  const H = page.h * MM
  const ops: string[] = [`${num(MM)} 0 0 ${num(-MM)} 0 ${num(H)} cm`]
  page.nodes.forEach((n) => nodeOps(n, ops))
  const content = ops.join('\n')

  const objs: string[] = []
  const add = (s: string) => objs.push(s)
  const stream = (dict: string, data: string) => `<<${dict}/Length ${data.length}>>\nstream\n${data}\nendstream`

  add('<</Type/Catalog/Pages 2 0 R/Lang(es-ES)>>')
  add('<</Type/Pages/Kids[3 0 R]/Count 1>>')
  add(
    `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${num(W)} ${num(H)}]/Contents 4 0 R/Resources<</Font<</F1 5 0 R/F2 8 0 R>>>>>>`
  )
  add(stream('', content))
  ;([500, 600] as const).forEach((wt, i) => {
    const m = fontMetrics[wt]
    const id = 5 + i * 3
    const name = `TABIQU+BarlowSemiCondensed-${wt === 600 ? 'SemiBold' : 'Medium'}`
    const file = decode64(wt === 600 ? f600 : f500)
    add(
      `<</Type/Font/Subtype/TrueType/BaseFont/${name}/Encoding/WinAnsiEncoding/FirstChar 32/LastChar 255/Widths[${m.widths.join(' ')}]/FontDescriptor ${id + 1} 0 R>>`
    )
    add(
      `<</Type/FontDescriptor/FontName/${name}/Flags 32/FontBBox[${m.bbox.join(' ')}]/ItalicAngle 0/Ascent ${m.ascent}/Descent ${m.descent}/CapHeight ${m.cap}/StemV ${wt === 600 ? 110 : 90}/FontFile2 ${id + 2} 0 R>>`
    )
    add(stream(`/Length1 ${file.length}`, file))
  })
  add(`<</Title${hexText(page.title)}/Creator(Tabique)/Producer(Tabique)/CreationDate${pdfDate(now)}>>`)

  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'
  const pos: number[] = []
  objs.forEach((o, i) => {
    pos.push(out.length)
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`
  out += pos.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')
  out += `trailer\n<</Size ${objs.length + 1}/Root 1 0 R/Info ${objs.length} 0 R>>\nstartxref\n${xref}\n%%EOF\n`

  const bytes = new Uint8Array(out.length)
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255
  return bytes
}
