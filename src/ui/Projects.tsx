import { useEffect, useMemo, useRef, useState } from 'react'
import { isEmpty } from '../model/geometry'
import type { Doc, Id, Project } from '../model/types'
import { docBox, SceneBuilder } from '../render/scene'
import { toast } from '../state/actions'
import { canShare, download, fileName, isIOS, isStandalone, share } from '../state/files'
import { addProjects, deleteProject, duplicateProject, listProjects, newProject, openProject, renameProject } from '../state/projects'
import { get, set, useStore } from '../state/store'
import { fromBackup, toBackup } from '../state/transfer'
import { Icon } from './Icon'
import { canInstall, install, onInstallChange } from './install'
import { NodeView } from './Prims'
import { Page } from './bits'

/** Miniatura vectorial del plano. */
function Thumb({ els }: { els: Doc }) {
  const { items, vb } = useMemo(() => {
    const b = docBox(els)
    if (isEmpty(b)) return { items: [], vb: '0 0 100 70' }
    const m = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.07 + 10
    return {
      items: new SceneBuilder().build(els, false),
      vb: `${b.x0 - m} ${b.y0 - m} ${b.x1 - b.x0 + m * 2} ${b.y1 - b.y0 + m * 2}`
    }
  }, [els])
  return (
    <svg className="mini" viewBox={vb} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {items.map((i) => (
        <NodeView key={i.id} n={i.node} />
      ))}
    </svg>
  )
}

const when = (t: number) => {
  const d = new Date(t)
  const hoy = new Date()
  const h = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === hoy.toDateString()) return `Hoy, ${h}`
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
}

async function sendBackup(list: Project[], name: string) {
  const f = new File([toBackup(list)], fileName(name, 'json'), { type: 'application/json' })
  if (isIOS && canShare(f)) {
    const r = await share(f)
    if (r !== 'fail') return
  }
  download(f)
}

export function Projects() {
  const [list, setList] = useState<Project[] | null>(null)
  const [open, setOpen] = useState<Id | null>(null)
  const [can, setCan] = useState(canInstall())
  const current = useStore((s) => s.project.id)
  const file = useRef<HTMLInputElement>(null)
  const reload = () =>
    listProjects()
      .then(setList)
      .catch(() => toast('No se han podido leer los planos'))
  useEffect(() => {
    void reload()
    return onInstallChange(() => setCan(canInstall()))
  }, [])

  const run = (f: () => Promise<unknown>) => async () => {
    setOpen(null)
    try {
      await f()
    } catch {
      toast('No se ha podido completar la acción')
    }
    if (get().panel === 'projects') await reload()
  }

  const importFile = async (f: File | undefined) => {
    if (!f) return
    try {
      const plans = fromBackup(await f.text())
      await addProjects(plans)
      toast(plans.length === 1 ? 'Plano importado' : `${plans.length} planos importados`)
      await reload()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'No se ha podido importar')
    }
  }

  return (
    <Page title="Mis planos" onClose={() => set({ panel: null })} className="planos">
      <div className="cuerpo">
        <button type="button" className="principal ancho" onClick={run(newProject)}>
          <Icon n="plus" size={20} />
          Plano nuevo
        </button>

        {isIOS && !isStandalone() && (
          <button type="button" className="nota" onClick={() => set({ panel: 'install' })}>
            <Icon n="phone" />
            <span>
              <strong>Instala la app en el iPhone</strong>
              Los planos hechos en Safari no pasan solos a la app instalada.
            </span>
          </button>
        )}
        {can && (
          <button type="button" className="nota" onClick={() => void install()}>
            <Icon n="phone" />
            <span>
              <strong>Instalar en este dispositivo</strong>
              Se abre a pantalla completa y funciona sin conexión.
            </span>
          </button>
        )}

        <ul className="laminas">
          {list?.map((p) => (
            <li key={p.id} className={p.id === current ? 'actual' : ''}>
              <button type="button" className="lamina" onClick={run(() => openProject(p.id))} aria-label={`Abrir ${p.name}`}>
                <Thumb els={p.els} />
              </button>
              <div className="cajetin">
                <button type="button" className="titulo" onClick={run(() => openProject(p.id))} tabIndex={-1}>
                  <strong>{p.name}</strong>
                  <small>{p.id === current ? 'Abierto' : when(p.updatedAt)}</small>
                </button>
                <button type="button" className="mas" aria-label={`Opciones de ${p.name}`} aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>
                  <Icon n="more" />
                </button>
              </div>
              {open === p.id && (
                <div className="opciones">
                  <button
                    type="button"
                    onClick={() =>
                      set({
                        dialog: {
                          kind: 'text',
                          title: 'Nombre del plano',
                          value: p.name,
                          ok: 'Cambiar nombre',
                          done: (v) => void run(() => renameProject(p.id, v))()
                        }
                      })
                    }
                  >
                    Cambiar nombre
                  </button>
                  <button type="button" onClick={run(() => duplicateProject(p.id))}>
                    Duplicar
                  </button>
                  <button type="button" onClick={() => void sendBackup([p], p.name)}>
                    Guardar copia
                  </button>
                  <button
                    type="button"
                    className="peligro"
                    onClick={() =>
                      set({
                        dialog: {
                          kind: 'confirm',
                          title: `¿Eliminar «${p.name}»?`,
                          body: 'El plano se borra de este dispositivo y no se puede recuperar.',
                          ok: 'Eliminar',
                          danger: true,
                          done: () => void run(() => deleteProject(p.id))()
                        }
                      })
                    }
                  >
                    Eliminar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>

        <div className="copias">
          <h3>Copias de seguridad</h3>
          <p>Los planos solo están en este dispositivo. Guarda una copia para no perderlos o para llevarlos a otro.</p>
          <div className="botones">
            <button type="button" onClick={() => list?.length && void sendBackup(list, 'Copia de Tabique')}>
              <Icon n="share" size={20} />
              Guardar todos
            </button>
            <button type="button" onClick={() => file.current?.click()}>
              <Icon n="import" size={20} />
              Importar copia
            </button>
          </div>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              void importFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>
      </div>
    </Page>
  )
}
