import type { ConnKind } from '../model/types'

/** Tinta del plano. Lo eléctrico va en color; la obra, en grafito. */
export const INK = '#20262E'
export const INK_SOFT = '#5A6472'
export const ELEC = '#1450C8'
export const PAPER = '#FFFFFF'

/** Colores tomados de los conductores reales: fase, neutro y tierra. */
export const CONN: Record<ConnKind, { name: string; hint: string; color: string; dash?: number[] }> = {
  mando: { name: 'Mando de luz', hint: 'Interruptor a punto de luz', color: '#A8480F', dash: [11, 7] },
  fuerza: { name: 'Fuerza', hint: 'Enchufes y cuadro', color: '#1450C8' },
  datos: { name: 'Datos y TV', hint: 'Red, teléfono, televisión', color: '#1E8A4C', dash: [2.5, 6] }
}
