import data from '../assets/font-metrics.json'

type Weight = 500 | 600
const EXTRA: Record<number, number> = {
  0x20ac: 128, 0x201a: 130, 0x0192: 131, 0x201e: 132, 0x2026: 133, 0x2020: 134, 0x2021: 135, 0x02c6: 136,
  0x2030: 137, 0x0160: 138, 0x2039: 139, 0x0152: 140, 0x017d: 142, 0x2018: 145, 0x2019: 146, 0x201c: 147,
  0x201d: 148, 0x2022: 149, 0x2013: 150, 0x2014: 151, 0x02dc: 152, 0x2122: 153, 0x0161: 154, 0x203a: 155,
  0x0153: 156, 0x017e: 158, 0x0178: 159
}

/** Código WinAnsi de un carácter, o null si la tipografía del PDF no lo tiene. */
export function winAnsi(ch: string): number | null {
  const c = ch.codePointAt(0)!
  if ((c >= 32 && c < 127) || (c >= 160 && c < 256)) return c
  return EXTRA[c] ?? null
}

/** Ancho de un texto en las mismas unidades que `size`. */
export function textWidth(t: string, size: number, wt: Weight = 500): number {
  const row = data[wt].widths
  let w = 0
  for (const ch of t.normalize('NFC')) w += row[(winAnsi(ch) ?? 77) - 32] ?? 600
  return (w * size) / 1000
}

export const fontMetrics = data
