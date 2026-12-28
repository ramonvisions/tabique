/** Franja contextual: opciones de la herramienta o acciones del elemento elegido. */
import { meters, normDeg, wallLen } from '../model/geometry'
import { find, labelIn } from '../model/ops'
import { symTitle } from '../model/names'
import { roomAt } from '../model/rooms'
import { LABEL_SIZE, WALL_TH } from '../model/types'
import type { Conn, ConnKind, ConnShape, Doc, El } from '../model/types'
import { CONN } from '../render/palette'
import {
  change,
  chooseSymbol,
  connectFrom,
  copySelected,
  duplicateSelected,
  nudge,
  paste,
  removeSelected,
  resizeBy,
  rooms,
  rotateBy,
  saveName,
  setOpeningWidth,
  setTool,
  setWallLength
} from '../state/actions'
import { get, set, useStore } from '../state/store'
import { SYMBOLS } from '../symbols/library'
import { GridTag, ViewButtons } from './Bars'
import { Act, Hold, Segmented, Stepper } from './bits'
import { Icon } from './Icon'
import type { IconName } from './Icon'
import { SymIcon } from './Prims'

const snapToggle = (on: boolean) => set({ settings: { ...get().settings, snap: !on } })

/**
 * En las herramientas de colocar hay dos filas: arriba, las acciones de lo
 * recién colocado; abajo, siempre a mano, qué se va a colocar después.
 */
export function Strip({ wide }: { wide: boolean }) {
  const s = useStore((x) => x)
  const e = s.sel.length === 1 && !s.multi && !s.wire ? find(s.doc, s.sel[0]) : undefined
  const tool = (!e || s.tool !== 'select') && toolRow(s, wide)
  return (
    <div className="franja">
      {!wide && !s.props && <GridTag />}
      {!wide && !s.props && <ViewButtons wide={false} />}
      {!wide && <Props wide={false} />}
      <div data-bar="strip">
        {e && (
          <div className="franja-in">
            <Actions e={e} wide={wide} />
          </div>
        )}
        {tool && <div className="franja-in">{tool}</div>}
      </div>
    </div>
  )
}

const Hint = ({ children }: { children: string }) => <p className="pista">{children}</p>

function toolRow(s: ReturnType<typeof get>, wide: boolean) {
  if (s.multi || s.sel.length > 1) {
    return (
      <>
        <p className="pista fija">{s.sel.length === 1 ? '1 elegido' : `${s.sel.length} elegidos`}</p>
        <Act icon="copy" label="Copiar" onClick={copySelected} disabled={!s.sel.length} />
        <Act icon="duplicate" label="Duplicar" onClick={duplicateSelected} disabled={!s.sel.length} />
        <Act icon="trash" label="Eliminar" onClick={removeSelected} disabled={!s.sel.length} danger />
        <Act icon="check" label="Listo" onClick={() => set({ multi: false, sel: [] })} />
      </>
    )
  }

  if (s.wire) {
    return (
      <>
        <Hint>Toca el símbolo de destino. Si tocas un hueco, la línea gira ahí.</Hint>
        <Act icon="close" label="Cancelar" onClick={() => set({ wire: null, hud: null })} />
      </>
    )
  }

  switch (s.tool) {
    case 'ext':
    case 'int':
      return (
        <>
          <Segmented
            label="Forma de dibujar"
            value={s.wallMode}
            options={[
              { v: 'linea', text: 'Línea', icon: 'line' },
              { v: 'rect', text: 'Rectángulo', icon: 'rect' }
            ]}
            onChange={(wallMode) => set({ wallMode })}
          />
          <Snap on={s.settings.snap} />
        </>
      )
    case 'door':
    case 'window':
      return (
        <>
          {!wide && (
            <Segmented
              label="Hueco"
              value={s.tool}
              options={[
                { v: 'door', text: 'Puerta', icon: 'door' },
                { v: 'window', text: 'Ventana', icon: 'window' }
              ]}
              onChange={setTool}
            />
          )}
          <Hint>Toca una pared</Hint>
        </>
      )
    case 'sym':
      return <Recents />
    case 'conn':
      return <Hint>Toca un símbolo y después el otro, o arrastra de uno a otro</Hint>
    case 'text':
      return <Hint>Toca una habitación o un símbolo</Hint>
    case 'erase':
      return <Hint>Toca lo que quieras borrar o pasa el dedo por encima</Hint>
    default: {
      const r = s.room ? roomAt(rooms(s.doc), s.room) : null
      if (r) return <RoomNames doc={s.doc} />
      return (
        <>
          <Hint>{s.doc.length ? 'Toca un elemento para cambiarlo' : 'Elige Pared para empezar a dibujar'}</Hint>
          {s.clipboard.length > 0 && <Act icon="paste" label="Pegar" onClick={paste} />}
          {s.doc.length > 1 && <Act icon="multi" label="Elegir varios" onClick={() => set({ multi: true, sel: [], room: null })} />}
        </>
      )
    }
  }
}

function Snap({ on }: { on: boolean }) {
  return <Act icon={on ? 'magnet' : 'free'} label={on ? 'Con ajuste' : 'A mano libre'} on={on} onClick={() => snapToggle(on)} />
}

function Recents() {
  const recents = useStore((s) => s.recents)
  const cur = useStore((s) => s.symKey)
  return (
    <div className="recientes">
      {recents.map((k) => (
        <button key={k} type="button" className={k === cur ? 'activo' : ''} aria-pressed={k === cur} aria-label={SYMBOLS[k].name} onClick={() => chooseSymbol(k)}>
          <SymIcon k={k} size={36} />
        </button>
      ))}
      <Act icon="grid" label="Todos" onClick={() => set({ panel: 'library' })} />
      <Act icon="conn" label="Conectar" onClick={() => setTool('conn')} />
    </div>
  )
}

/** Nombres sugeridos; los dormitorios y baños se numeran solos. */
export function suggestions(doc: Doc): string[] {
  const used = new Set(doc.flatMap((e) => (e.t === 'text' ? [e.text.toUpperCase()] : [])))
  const next = (base: string, always: boolean) => {
    if (!always && !used.has(base)) return base
    let n = always ? 1 : 2
    while (used.has(`${base} ${n}`)) n++
    return `${base} ${n}`
  }
  return [
    ...['SALÓN', 'COCINA'].filter((t) => !used.has(t)),
    next('DORMITORIO', true),
    next('BAÑO', false),
    ...['PASILLO', 'ENTRADA', 'COMEDOR', 'DESPACHO', 'TERRAZA', 'LAVADERO', 'GARAJE', 'TRASTERO'].filter((t) => !used.has(t))
  ]
}

function RoomNames({ doc }: { doc: Doc }) {
  const at = useStore((s) => s.room)!
  const r = roomAt(rooms(doc), at)!
  const old = labelIn(doc, r.poly)
  const open = () => set({ naming: { at: old ?? r.center, id: old?.id ?? null, auto: old ? !!old.auto : true } })
  return (
    <div className="nombres">
      <button type="button" className="ficha otro" onClick={open}>
        <Icon n="edit" size={18} />
        {old ? 'Cambiar nombre' : 'Escribir nombre'}
      </button>
      {!old &&
        suggestions(doc).map((t) => (
          <button
            key={t}
            type="button"
            className="ficha"
            onClick={() => {
              open()
              saveName(t)
              set({ sel: [], room: null })
            }}
          >
            {t}
          </button>
        ))}
      <span className="area">{`≈ ${r.area.toFixed(1).replace('.', ',')} m²`}</span>
    </div>
  )
}

const SHAPES: { v: ConnShape; text: string; icon: IconName }[] = [
  { v: 'curva', text: 'Curva', icon: 'shapeCurve' },
  { v: 'recta', text: 'Recta', icon: 'shapeLine' },
  { v: 'esquina', text: 'En ángulo', icon: 'shapeCorner' }
]

function ConnActions({ e }: { e: Conn }) {
  const shape = SHAPES.findIndex((x) => x.v === e.shape)
  const cur = SHAPES[shape]
  return (
    <>
      <div className="cables" role="radiogroup" aria-label="Tipo de conexión">
        {(Object.keys(CONN) as ConnKind[]).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={e.kind === k} onClick={() => change(e, { kind: k })}>
            <svg width="34" height="6" aria-hidden="true">
              <line
                x1="2"
                x2="32"
                y1="3"
                y2="3"
                stroke={CONN[k].color}
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeDasharray={CONN[k].dash?.map((v) => v * 0.65).join(' ')}
              />
            </svg>
            <span>{CONN[k].name}</span>
          </button>
        ))}
      </div>
      <Act
        icon={cur.icon}
        label={cur.text}
        onClick={() => {
          const v = SHAPES[(shape + 1) % SHAPES.length].v
          set({ connShape: v })
          change(e, { shape: v })
        }}
      />
      <Act icon="trash" label="Eliminar" onClick={removeSelected} danger />
    </>
  )
}

function Actions({ e, wide }: { e: El; wide: boolean }) {
  const props = useStore((s) => s.props)
  if (e.t === 'conn') return <ConnActions e={e} />
  return (
    <>
      {e.t === 'wall' && (
        <Act
          icon={e.kind === 'ext' ? 'int' : 'ext'}
          label={e.kind === 'ext' ? 'A tabique' : 'A exterior'}
          onClick={() => {
            const kind = e.kind === 'ext' ? 'int' : 'ext'
            change(e, { kind, th: WALL_TH[kind] })
          }}
        />
      )}
      {e.t === 'sym' && (
        <>
          <Act icon="text" label="Nombre" onClick={() => set({ naming: { at: e, id: e.id, auto: false } })} />
          <Act icon="rotate" label="Girar" onClick={() => rotateBy(e, 90)} />
        </>
      )}
      {e.t === 'door' && (
        <>
          <Act icon="flipH" label="Bisagra" onClick={() => change(e, { hinge: e.hinge ? 0 : 1 })} />
          <Act icon="flipV" label="Abre hacia" onClick={() => change(e, { side: e.side ? 0 : 1 })} />
        </>
      )}
      {e.t === 'text' && (
        <>
          <Act icon="edit" label="Escribir" onClick={() => set({ naming: { at: e, id: e.id, auto: !!e.auto } })} />
          <Act icon="rotate" label="Girar" onClick={() => rotateBy(e, 90)} />
        </>
      )}
      <Act icon="duplicate" label="Duplicar" onClick={duplicateSelected} />
      {e.t === 'sym' && <Act icon="conn" label="Conectar" onClick={() => connectFrom(e.id)} />}
      {wide ? <Act icon="copy" label="Copiar" onClick={copySelected} /> : <Act icon="tune" label="Ajustes" on={props} onClick={() => set({ props: !props })} />}
      <Act icon="trash" label="Eliminar" onClick={removeSelected} danger />
    </>
  )
}

const ARROWS = [
  ['left', 'la izquierda', -5, 0],
  ['up', 'arriba', 0, -5],
  ['down', 'abajo', 0, 5],
  ['right', 'la derecha', 5, 0]
] as const

const TITLES = { wall: 'Pared', door: 'Puerta', window: 'Ventana', text: 'Texto', sym: '', conn: 'Conexión' }

/** Ventana de propiedades del elemento seleccionado. */
export function Props({ wide }: { wide: boolean }) {
  const s = useStore((x) => x)
  const e = s.sel.length === 1 && !s.multi ? find(s.draft ?? s.doc, s.sel[0]) : undefined
  if (!e || e.t === 'conn' || s.naming || (!wide && !s.props) || (wide && s.draft && !find(s.doc, e.id))) return null
  const title = e.t === 'sym' ? symTitle(e) : e.t === 'wall' && e.kind === 'int' ? 'Tabique' : TITLES[e.t]
  const ask = (t: string, value: number, done: (cm: number) => void) =>
    set({
      dialog: {
        kind: 'number',
        title: t,
        value: (value / 100).toFixed(2).replace('.', ','),
        unit: 'metros',
        ok: 'Aplicar',
        done: (v) => done(parseFloat(v.replace(',', '.')) * 100)
      }
    })
  const len = e.t === 'wall' ? wallLen(e) : 0
  return (
    <section className="propiedades" aria-label={`Propiedades: ${title}`}>
      <header>
        <h3>{title}</h3>
        {!wide && (
          <>
            <button type="button" className="ficha" onClick={copySelected}>
              <Icon n="copy" size={18} />
              Copiar
            </button>
            <button type="button" className="cerrar" aria-label="Cerrar ajustes" onClick={() => set({ props: false })}>
              <Icon n="close" size={20} />
            </button>
          </>
        )}
      </header>
      {e.t === 'wall' && (
        <>
          <Stepper
            label="Longitud"
            value={meters(len)}
            dec={() => stepLength(-10)}
            inc={() => stepLength(10)}
            onEdit={() => ask('Longitud de la pared', len, (cm) => setWallLength(e, cm))}
          />
          <Stepper label="Grosor" value={`${Math.round(e.th)} cm`} dec={() => step(-1)} inc={() => step(1)} />
        </>
      )}
      {(e.t === 'door' || e.t === 'window') && (
        <Stepper
          label="Ancho"
          value={meters(e.w)}
          dec={() => step(-1)}
          inc={() => step(1)}
          onEdit={() => ask('Ancho', e.w, (cm) => setOpeningWidth(e, cm))}
        />
      )}
      {(e.t === 'sym' || e.t === 'text') && (
        <Stepper
          label="Tamaño"
          value={e.t === 'sym' ? `${Math.round(e.k * 100)} %` : `${Math.round((e.size / LABEL_SIZE) * 100)} %`}
          dec={() => step(-1)}
          inc={() => step(1)}
        />
      )}
      {e.t === 'sym' && <Stepper label="Giro" value={`${normDeg(e.rot)}°`} dec={() => turn(-15)} inc={() => turn(15)} />}
      {e.t === 'sym' && e.name && (
        <div className="fila">
          <span className="rotulo">Lado del nombre</span>
          <div className="paso flechas" role="group" aria-label="Lado del nombre">
            {ARROWS.map(([icon, name]) => (
              <button
                key={icon}
                type="button"
                aria-label={`Nombre hacia ${name}`}
                aria-pressed={e.nameAt === icon}
                onClick={() => change(e, { nameAt: e.nameAt === icon ? undefined : icon })}
              >
                <Icon n={icon} size={20} />
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="fila">
        <span className="rotulo">Mover</span>
        <div className="paso flechas">
          {ARROWS.map(([icon, name, x, y]) => (
            <Hold key={icon} label={`Mover hacia ${name}`} onStep={() => nudge(x, y)}>
              <Icon n={icon} size={20} />
            </Hold>
          ))}
        </div>
      </div>
    </section>
  )
}

// Al mantener pulsado, cada paso parte del estado más reciente del elemento.
const live = () => {
  const s = get()
  return find(s.doc, s.sel[0])
}
const step = (d: 1 | -1) => {
  const e = live()
  if (e) resizeBy(e, d)
}
const turn = (deg: number) => {
  const e = live()
  if (e) rotateBy(e, deg)
}
const stepLength = (cm: number) => {
  const e = live()
  if (e?.t === 'wall') setWallLength(e, Math.round((wallLen(e) + cm) / 5) * 5)
}
