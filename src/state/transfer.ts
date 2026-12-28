/** Copias de seguridad en JSON: exportar, validar e importar. */
import type { Conn, Doc, El, Label, Opening, Project, Sym, Wall } from '../model/types'
import { uid } from '../model/types'
import { SYMBOLS } from '../symbols/library'

const FORMAT = 'tabique'

export function toBackup(list: Project[]): string {
  return JSON.stringify({ formato: FORMAT, version: 1, exportado: new Date().toISOString(), planos: list }, null, 1)
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const num = (v: unknown, lo = -1e6, hi = 1e6): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null
const str = (v: unknown, max = 200): string | null => (typeof v === 'string' && v ? v.slice(0, max) : null)
const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T => (list.includes(v as T) ? (v as T) : def)

/** Reconstruye un elemento campo a campo; devuelve null si no es válido. */
function readEl(v: unknown): El | null {
  if (!isObj(v)) return null
  const id = str(v.id, 60)
  if (!id) return null
  const all = <T extends (number | null)[]>(...n: T) => n.every((x) => x !== null)
  switch (v.t) {
    case 'wall': {
      const [x1, y1, x2, y2] = [num(v.x1), num(v.y1), num(v.x2), num(v.y2)]
      if (!all(x1, y1, x2, y2)) return null
      const kind = oneOf(v.kind, ['ext', 'int'] as const, 'int')
      return { id, t: 'wall', kind, x1, y1, x2, y2, th: num(v.th, 2, 100) ?? (kind === 'ext' ? 20 : 10) } as Wall
    }
    case 'door':
    case 'window': {
      const wall = str(v.wall, 60)
      const [at, w] = [num(v.at, 0), num(v.w, 5, 2000)]
      if (!wall || !all(at, w)) return null
      return { id, t: v.t, wall, at, w, hinge: v.hinge === 1 ? 1 : 0, side: v.side === 1 ? 1 : 0 } as Opening
    }
    case 'sym': {
      const [x, y] = [num(v.x), num(v.y)]
      if (typeof v.s !== 'string' || !Object.prototype.hasOwnProperty.call(SYMBOLS, v.s) || !all(x, y)) return null
      const s = { id, t: 'sym', s: v.s, x, y, rot: num(v.rot, -360, 360) ?? 0, k: num(v.k, 0.2, 5) ?? 1 } as Sym
      const on = str(v.on, 60)
      if (on) s.on = on
      const name = str(v.name, 40)
      if (name) s.name = name
      if (['left', 'up', 'down', 'right'].includes(v.nameAt as string)) s.nameAt = v.nameAt as Sym['nameAt']
      return s
    }
    case 'text': {
      const [x, y] = [num(v.x), num(v.y)]
      const text = str(v.text)
      if (!text || !all(x, y)) return null
      const l = { id, t: 'text', x, y, text, size: num(v.size, 6, 300) ?? 28, rot: v.rot === 90 ? 90 : 0 } as Label
      if (v.auto === true) l.auto = true
      return l
    }
    case 'conn': {
      const [a, b] = [str(v.a, 60), str(v.b, 60)]
      if (!a || !b || a === b) return null
      const pts = (Array.isArray(v.pts) ? v.pts : []).slice(0, 200).flatMap((p) => {
        const [x, y] = isObj(p) ? [num(p.x), num(p.y)] : [null, null]
        return x !== null && y !== null ? [{ x, y }] : []
      })
      return {
        id,
        t: 'conn',
        a,
        b,
        pts,
        kind: oneOf(v.kind, ['mando', 'fuerza', 'datos'] as const, 'mando'),
        shape: oneOf(v.shape, ['recta', 'esquina', 'curva'] as const, 'recta')
      } as Conn
    }
    default:
      return null
  }
}

function readDoc(v: unknown): Doc {
  if (!Array.isArray(v)) return []
  const seen = new Set<string>()
  const els = v.slice(0, 20000).flatMap((e) => {
    const r = readEl(e)
    if (!r || seen.has(r.id)) return []
    seen.add(r.id)
    return [r]
  })
  // Fuera lo que apunte a paredes o símbolos que no existen.
  const has = (id: string, t: El['t']) => els.some((e) => e.id === id && e.t === t)
  return els
    .filter((e) => {
      if (e.t === 'door' || e.t === 'window') return has(e.wall, 'wall')
      if (e.t === 'conn') return has(e.a, 'sym') && has(e.b, 'sym')
      return true
    })
    .map((e) => {
      if (e.t !== 'sym' || !e.on || has(e.on, 'wall')) return e
      const { on: _on, ...rest } = e
      return rest
    })
}

/** Lee una copia. Lanza un error con un mensaje para mostrar tal cual. */
export function fromBackup(text: string): Project[] {
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch {
    throw new Error('El archivo no es una copia de Tabique o está dañado')
  }
  if (!isObj(v) || v.formato !== FORMAT || !Array.isArray(v.planos)) throw new Error('El archivo no es una copia de Tabique')
  const t = Date.now()
  const list = v.planos.flatMap((p): Project[] =>
    isObj(p)
      ? [
          {
            id: uid(),
            name: str(p.name, 60) ?? 'Plano importado',
            createdAt: num(p.createdAt, 0, 1e14) ?? t,
            updatedAt: num(p.updatedAt, 0, 1e14) ?? t,
            els: readDoc(p.els)
          }
        ]
      : []
  )
  if (!list.length) throw new Error('La copia no contiene ningún plano')
  return list
}
