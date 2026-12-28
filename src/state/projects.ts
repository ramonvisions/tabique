/** Proyectos: autoguardado, apertura, copia y borrado. */
import type { Doc, Id, Project } from '../model/types'
import { uid } from '../model/types'
import { fitView } from './actions'
import { db } from './db'
import { get, set, subscribe } from './store'
import type { Settings } from './store'

const RESCUE = 'tabique:rescate'
const WAIT = 350

let timer = 0
let savedDoc: Doc | null = null
let savedName = ''
/** Falso cuando el navegador no deja guardar (por ejemplo, un marco aislado). */
let storage = true

const current = (): Project => {
  const s = get()
  return { ...s.project, els: s.doc }
}
const dirty = () => {
  const s = get()
  return s.ready && (s.doc !== savedDoc || s.project.name !== savedName)
}

/** Guarda ahora mismo lo que haya pendiente. */
export async function flush(): Promise<void> {
  clearTimeout(timer)
  timer = 0
  if (!dirty()) return
  const p = { ...current(), updatedAt: Date.now() }
  if (!storage) return void set({ save: 'volatile' })
  try {
    await db.put(p)
    if (get().project.id === p.id) {
      savedDoc = p.els
      savedName = p.name
      if (dirty()) schedule()
      else set({ save: 'saved' })
    }
    try {
      localStorage.removeItem(RESCUE)
    } catch {
      /* sin localStorage no hay rescate, pero el plano ya está guardado */
    }
  } catch {
    set({ save: 'error' })
    timer = window.setTimeout(flush, 3000)
  }
}

function schedule() {
  clearTimeout(timer)
  timer = window.setTimeout(flush, WAIT)
}

/**
 * Al salir de la app, iOS puede congelarla antes de que IndexedDB termine.
 * localStorage escribe al instante: sirve de red de seguridad hasta la
 * siguiente apertura.
 */
function rescue() {
  if (!dirty() || !storage) return
  try {
    localStorage.setItem(RESCUE, JSON.stringify({ ...current(), updatedAt: Date.now() }))
  } catch {
    /* lleno o no disponible */
  }
  void flush()
}

function readRescue(): Project | null {
  try {
    const t = localStorage.getItem(RESCUE)
    return t ? (JSON.parse(t) as Project) : null
  } catch {
    return null
  }
}

function show(p: Project) {
  const { els, ...meta } = p
  savedDoc = els
  savedName = p.name
  set({
    ready: true,
    project: meta,
    doc: els,
    past: [],
    future: [],
    draft: null,
    hud: null,
    sel: [],
    room: null,
    multi: false,
    props: false,
    naming: null,
    wire: null,
    panel: null,
    tool: els.length ? 'select' : 'ext',
    save: storage ? 'saved' : 'volatile'
  })
  if (storage) void db.setPref('ultimo', p.id).catch(() => {})
  requestAnimationFrame(fitView)
}

export async function listProjects(): Promise<Project[]> {
  if (!storage) return [current()]
  await flush()
  return (await db.all()).sort((a, b) => b.updatedAt - a.updatedAt)
}

/** "Mi vivienda", "Mi vivienda 2"... */
function freeName(base: string, used: string[]): string {
  if (!used.includes(base)) return base
  const root = base.replace(/ \d+$/, '')
  let n = 2
  while (used.includes(`${root} ${n}`)) n++
  return `${root} ${n}`
}

export async function newProject(): Promise<void> {
  await flush()
  const used = storage ? (await db.all()).map((p) => p.name) : []
  const t = Date.now()
  const p: Project = { id: uid(), name: freeName('Mi vivienda', used), createdAt: t, updatedAt: t, els: [] }
  if (storage) await db.put(p)
  show(p)
}

export async function openProject(id: Id): Promise<void> {
  await flush()
  if (id === get().project.id) return set({ panel: null })
  const p = await db.get(id)
  if (p) show(p)
}

export async function renameProject(id: Id, name: string): Promise<void> {
  const n = name.trim().slice(0, 60)
  if (!n) return
  if (id === get().project.id) {
    set({ project: { ...get().project, name: n } })
    return flush()
  }
  const p = await db.get(id)
  if (p) await db.put({ ...p, name: n })
}

export async function duplicateProject(id: Id): Promise<void> {
  await flush()
  const p = await db.get(id)
  if (!p) return
  const used = (await db.all()).map((q) => q.name)
  const t = Date.now()
  await db.put({ ...p, id: uid(), name: freeName(`${p.name} (copia)`, used), createdAt: t, updatedAt: t })
}

export async function deleteProject(id: Id): Promise<void> {
  if (id !== get().project.id) return void (await db.del(id))
  // Si se borra el plano abierto, se pasa al siguiente o a uno en blanco.
  savedDoc = get().doc
  savedName = get().project.name
  await db.del(id)
  const [next] = (await db.all()).sort((a, b) => b.updatedAt - a.updatedAt)
  const panel = get().panel
  if (next) show(next)
  else await newProject()
  set({ panel })
}

export async function addProjects(list: Project[]): Promise<void> {
  await flush()
  if (!storage) {
    if (list[0]) show(list[0])
    return
  }
  const used = (await db.all()).map((p) => p.name)
  for (const p of list) {
    const name = freeName(p.name, used)
    used.push(name)
    await db.put({ ...p, id: uid(), name })
  }
}

export async function boot(): Promise<void> {
  let plans: Project[] = []
  let last: Id | undefined
  let prefs: Partial<Settings> | undefined
  try {
    plans = await db.all()
    last = await db.pref<Id>('ultimo')
    prefs = await db.pref<Partial<Settings>>('vista')
  } catch {
    storage = false
  }
  if (prefs) set({ settings: { ...get().settings, ...prefs } })

  const r = storage ? readRescue() : null
  if (r?.id && Array.isArray(r.els)) {
    const stored = plans.find((p) => p.id === r.id)
    if (stored && r.updatedAt > stored.updatedAt) {
      await db.put(r).catch(() => {})
      plans = plans.map((p) => (p.id === r.id ? r : p))
    }
    try {
      localStorage.removeItem(RESCUE)
    } catch {
      /* da igual */
    }
  }

  const p = plans.find((q) => q.id === last) ?? plans.sort((a, b) => b.updatedAt - a.updatedAt)[0]
  if (p) show(p)
  else await newProject()

  let doc = get().doc
  let name = get().project.name
  let settings = get().settings
  subscribe(() => {
    const s = get()
    if (s.settings !== settings) {
      settings = s.settings
      if (storage) void db.setPref('vista', settings).catch(() => {})
    }
    if (s.doc === doc && s.project.name === name) return
    doc = s.doc
    name = s.project.name
    if (!dirty()) return
    if (storage) {
      if (s.save !== 'pending') set({ save: 'pending' })
      schedule()
    }
  })

  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && rescue())
  window.addEventListener('pagehide', rescue)

  // Pide al navegador que no borre los planos si falta espacio.
  void navigator.storage?.persist?.().catch(() => false)
}
