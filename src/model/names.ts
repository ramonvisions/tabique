/** Nombres de los símbolos: propuestas y numeración automática. */
import { SYMBOLS } from '../symbols/library'
import type { Doc, Sym, SymKey } from './types'

/** Letra con la que se suele identificar cada mecanismo en un plano. */
const CODE: Record<SymKey, string> = {
  interruptor: 'I',
  interruptor2: 'I',
  conmutador: 'C',
  cruzamiento: 'CZ',
  pulsador: 'P',
  enchufe: 'E',
  enchufe2: 'E',
  tv: 'TV',
  telefono: 'TF',
  datos: 'D',
  'punto-luz': 'L',
  luminaria: 'L',
  downlight: 'L',
  aplique: 'L',
  lampara: 'L',
  cuadro: 'CE',
  timbre: 'TB',
  detector: 'DP',
  termostato: 'TM'
}

const LIGHTS: SymKey[] = ['punto-luz', 'luminaria', 'downlight', 'aplique', 'lampara']
const SWITCHES: SymKey[] = ['interruptor', 'interruptor2', 'conmutador', 'cruzamiento', 'pulsador', 'detector']
const COMMON: Partial<Record<SymKey, string[]>> = {
  enchufe: ['Nevera', 'Horno', 'Vitro', 'Lavadora', 'Lavavajillas', 'Microondas', 'Termo'],
  cuadro: ['Cuadro general'],
  timbre: ['Timbre']
}
COMMON.enchufe2 = COMMON.enchufe

const named = (doc: Doc) => doc.filter((e): e is Sym => e.t === 'sym' && !!e.name)

/** "E3" si E1 y E2 están cogidos. Lo que no acaba en número se deja igual. */
export function nextName(used: ReadonlySet<string>, name: string): string {
  const m = /^(.*?)(\d+)$/.exec(name)
  if (!m || !used.has(name)) return name
  let n = 1
  while (used.has(m[1] + n)) n++
  return m[1] + n
}

/** Propuestas para nombrar un símbolo sin escribir. */
export function nameIdeas(doc: Doc, s: Sym): string[] {
  const all = named(doc)
  const used = new Set(all.map((e) => e.name!))
  const code = CODE[s.s]
  let n = 1
  while (used.has(`${code}${n}`)) n++
  const out = [`${code}${n}`]
  // Un interruptor suele llevar el nombre de la luz que enciende.
  if (SWITCHES.includes(s.s)) out.push(...all.filter((e) => LIGHTS.includes(e.s)).map((e) => e.name!))
  if (LIGHTS.includes(s.s)) out.push('Techo', 'Espejo', 'Encimera', 'Mesita')
  out.push(...(COMMON[s.s] ?? []).filter((t) => !used.has(t)))
  return [...new Set(out)].filter((t) => t !== s.name)
}

export const symTitle = (s: Sym) => (s.name ? `${SYMBOLS[s.s].name} ${s.name}` : SYMBOLS[s.s].name)
