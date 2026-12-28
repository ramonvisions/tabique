/**
 * Modelo de datos del plano.
 *
 * Todas las coordenadas del plano están en centímetros. Un plano es una lista
 * plana de elementos inmutables: para cambiar algo se crea una lista nueva.
 * Eso hace que deshacer/rehacer y el autoguardado sean triviales y seguros.
 */
export type Id = string

export interface Pt {
  x: number
  y: number
}

export type WallKind = 'ext' | 'int'

/** Pared exterior o tabique interior. Se guarda por su eje. */
export interface Wall {
  id: Id
  t: 'wall'
  kind: WallKind
  x1: number
  y1: number
  x2: number
  y2: number
  /** Grosor en cm. */
  th: number
}

/** Puerta o ventana. Vive dentro de una pared y se mueve con ella. */
export interface Opening {
  id: Id
  t: 'door' | 'window'
  wall: Id
  /** Distancia del centro del hueco al inicio de la pared (x1, y1). */
  at: number
  /** Ancho en cm. */
  w: number
  /** Lado de la bisagra (solo puertas). */
  hinge: 0 | 1
  /** Lado hacia el que abre (solo puertas). */
  side: 0 | 1
}

export type SymKey =
  | 'interruptor'
  | 'interruptor2'
  | 'conmutador'
  | 'cruzamiento'
  | 'pulsador'
  | 'enchufe'
  | 'enchufe2'
  | 'tv'
  | 'telefono'
  | 'datos'
  | 'punto-luz'
  | 'luminaria'
  | 'downlight'
  | 'aplique'
  | 'lampara'
  | 'cuadro'
  | 'timbre'
  | 'detector'
  | 'termostato'

/** Símbolo eléctrico. */
export interface Sym {
  id: Id
  t: 'sym'
  s: SymKey
  x: number
  y: number
  /** Giro en grados, sentido horario. */
  rot: number
  /** Escala (1 = tamaño normal). */
  k: number
  /** Pared a la que está pegado, si lo está. */
  on?: Id
  /** Nombre que se escribe junto al símbolo. */
  name?: string
  /** Lado en el que va el nombre; si falta, se elige solo. */
  nameAt?: Side
}

export type Side = 'left' | 'up' | 'down' | 'right'

/** Nombre de habitación o texto libre. (x, y) es el centro. */
export interface Label {
  id: Id
  t: 'text'
  x: number
  y: number
  text: string
  size: number
  rot: 0 | 90
  /** Se recoloca sola en el centro de su habitación mientras nadie la mueva. */
  auto?: boolean
}

export type ConnKind = 'mando' | 'fuerza' | 'datos'
export type ConnShape = 'recta' | 'esquina' | 'curva'

/** Conexión entre dos símbolos. Sigue a los símbolos cuando se mueven. */
export interface Conn {
  id: Id
  t: 'conn'
  a: Id
  b: Id
  /** Puntos intermedios (cambios de dirección). */
  pts: Pt[]
  kind: ConnKind
  shape: ConnShape
}

export type El = Wall | Opening | Sym | Label | Conn
export type Doc = readonly El[]

export interface Project {
  id: Id
  name: string
  createdAt: number
  updatedAt: number
  els: Doc
}

export const WALL_TH: Record<WallKind, number> = { ext: 20, int: 10 }
export const DOOR_W = 80
export const WINDOW_W = 120
export const LABEL_SIZE = 36

let n = 0
/** Identificador corto y único (sin crypto.randomUUID, que falta en iOS antiguos). */
export function uid(): Id {
  n = (n + 1) % 1296
  return (
    Date.now().toString(36) +
    n.toString(36).padStart(2, '0') +
    Math.floor(Math.random() * 1679616).toString(36).padStart(4, '0')
  )
}
