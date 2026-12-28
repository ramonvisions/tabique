import '@fontsource/barlow-semi-condensed/latin-500.css'
import '@fontsource/barlow-semi-condensed/latin-600.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { isIOS, isStandalone } from './state/files'
import { boot } from './state/projects'
import { get, set } from './state/store'
import './styles.css'

// iOS deja a veces la página desplazada al cerrar el teclado.
document.addEventListener('focusout', () => window.scrollTo(0, 0))

createRoot(document.getElementById('root')!).render(<App />)

void boot().then(() => {
  // En iPhone conviene instalar antes de dibujar: se avisa una sola vez.
  if (!isIOS || isStandalone() || get().doc.length) return
  try {
    if (localStorage.getItem('tabique:aviso')) return
    localStorage.setItem('tabique:aviso', '1')
    set({ panel: 'install' })
  } catch {
    /* sin almacenamiento no se insiste */
  }
})

if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
