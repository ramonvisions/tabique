/** Instalación en Android y ordenador, donde el navegador ofrece un botón. */
interface PromptEvent extends Event {
  prompt(): Promise<unknown>
}

let ev: PromptEvent | null = null
const subs = new Set<() => void>()
const tell = () => subs.forEach((f) => f())

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  ev = e as PromptEvent
  tell()
})
window.addEventListener('appinstalled', () => {
  ev = null
  tell()
})

export const canInstall = () => ev !== null
export async function install(): Promise<void> {
  const e = ev
  ev = null
  tell()
  await e?.prompt()
}
export function onInstallChange(f: () => void): () => void {
  subs.add(f)
  return () => subs.delete(f)
}
