/** Almacén mínimo: un objeto de estado inmutable y suscripción por selector. */
import { useSyncExternalStore } from 'react'
import type { ConnShape, Doc, El, Id, Project, Pt, SymKey, WallKind } from '../model/types'
import type { Guide } from '../model/snap'

export type Tool = 'select' | WallKind | 'door' | 'window' | 'sym' | 'conn' | 'text' | 'erase'
export type Panel = null | 'library' | 'projects' | 'export' | 'view' | 'install'
export type SaveState = 'saved' | 'pending' | 'error' | 'volatile'

export interface View {
  /** Desplazamiento en píxeles y píxeles por centímetro. */
  x: number
  y: number
  k: number
}

export interface Settings {
  grid: boolean
  snap: boolean
  measures: boolean
  /** Lado de cada cuadro en cm; 0 = automático según el zoom. */
  step: number
}

/** Ayudas visuales de un gesto en curso (en coordenadas del plano). */
export interface Hud {
  guides?: Guide[]
  marquee?: { a: Pt; b: Pt }
  /** Punto activo bajo el dedo. */
  dot?: { p: Pt; strong: boolean }
  /** Medida flotante. */
  tag?: { p: Pt; text: string }
  /** Extremo suelto de la conexión que se está trazando. */
  wireTo?: Pt
  /** Símbolo sobre el que se va a conectar. */
  glow?: Id
}

/** Pregunta breve al usuario: un texto o una confirmación. */
export interface Dialog {
  kind: 'text' | 'number' | 'confirm'
  title: string
  body?: string
  value?: string
  unit?: string
  ok: string
  danger?: boolean
  done: (value: string) => void
}

export interface State {
  ready: boolean
  project: Omit<Project, 'els'>
  doc: Doc
  past: Doc[]
  future: Doc[]
  /** Plano provisional mientras dura un gesto. */
  draft: Doc | null
  hud: Hud | null
  view: View
  size: { w: number; h: number }

  tool: Tool
  wallMode: 'linea' | 'rect'
  symKey: SymKey
  recents: SymKey[]
  symScale: number
  connShape: ConnShape
  /** Conexión empezada: símbolo de origen y cambios de dirección. */
  wire: { from: Id; pts: Pt[] } | null

  sel: readonly Id[]
  /** Punto dentro de la habitación seleccionada. */
  room: Pt | null
  multi: boolean
  /** Panel de propiedades desplegado. */
  props: boolean
  /** Dónde se está escribiendo un nombre y, si ya existía, cuál. */
  naming: { at: Pt; id: Id | null; auto: boolean } | null

  settings: Settings
  panel: Panel
  save: SaveState
  clipboard: readonly El[]
  toast: { text: string; undo?: boolean; n: number } | null
  dialog: Dialog | null
}

const now = Date.now()

export const initial: State = {
  ready: false,
  project: { id: '', name: 'Mi vivienda', createdAt: now, updatedAt: now },
  doc: [],
  past: [],
  future: [],
  draft: null,
  hud: null,
  view: { x: 0, y: 0, k: 0.4 },
  size: { w: 0, h: 0 },
  tool: 'ext',
  wallMode: 'linea',
  symKey: 'enchufe',
  recents: ['interruptor', 'conmutador', 'enchufe', 'punto-luz'],
  symScale: 1,
  connShape: 'curva',
  wire: null,
  sel: [],
  room: null,
  multi: false,
  props: false,
  naming: null,
  settings: { grid: true, snap: true, measures: false, step: 0 },
  panel: null,
  save: 'saved',
  clipboard: [],
  toast: null,
  dialog: null
}

let state = initial
const subs = new Set<() => void>()

export const get = () => state

export function set(p: Partial<State>): void {
  state = { ...state, ...p }
  for (const f of [...subs]) f()
}

export function subscribe(f: () => void): () => void {
  subs.add(f)
  return () => subs.delete(f)
}

export function useStore<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => pick(state))
}
