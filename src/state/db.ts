/**
 * Almacén local en IndexedDB.
 *
 * Safari puede cerrar la conexión cuando la app pasa a segundo plano
 * ("Connection to Indexed Database server lost"), por eso cada operación se
 * reintenta una vez con una conexión nueva.
 */
import type { Id, Project } from '../model/types'

const NAME = 'tabique'
const VERSION = 1
const PLANS = 'planos'
const PREFS = 'ajustes'

let conn: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  conn ??= new Promise<IDBDatabase>((ok, fail) => {
    const r = indexedDB.open(NAME, VERSION)
    r.onupgradeneeded = () => {
      const db = r.result
      if (!db.objectStoreNames.contains(PLANS)) db.createObjectStore(PLANS, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(PREFS)) db.createObjectStore(PREFS)
    }
    r.onsuccess = () => {
      const db = r.result
      db.onclose = () => (conn = null)
      db.onversionchange = () => {
        db.close()
        conn = null
      }
      ok(db)
    }
    r.onerror = () => fail(r.error)
    r.onblocked = () => fail(new Error('Base de datos bloqueada'))
  }).catch((e) => {
    conn = null
    throw e
  })
  return conn
}

async function run<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const attempt = async () => {
    const db = await open()
    return new Promise<T>((ok, fail) => {
      const tx = db.transaction(store, mode)
      const r = f(tx.objectStore(store))
      // Se da por guardado cuando termina la transacción, no la petición.
      tx.oncomplete = () => ok(r.result)
      tx.onerror = () => fail(tx.error)
      tx.onabort = () => fail(tx.error ?? new Error('Transacción cancelada'))
    })
  }
  try {
    return await attempt()
  } catch {
    conn = null
    return attempt()
  }
}

export const db = {
  all: () => run<Project[]>(PLANS, 'readonly', (s) => s.getAll()),
  get: (id: Id) => run<Project | undefined>(PLANS, 'readonly', (s) => s.get(id)),
  put: (p: Project) => run(PLANS, 'readwrite', (s) => s.put(p)),
  del: (id: Id) => run(PLANS, 'readwrite', (s) => s.delete(id)),
  pref: <T>(k: string) => run<T | undefined>(PREFS, 'readonly', (s) => s.get(k)),
  setPref: (k: string, v: unknown) => run(PREFS, 'readwrite', (s) => s.put(v, k))
}
