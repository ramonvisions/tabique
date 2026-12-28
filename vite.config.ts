import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

/** Escribe sw.js con la lista de archivos compilados y una versión derivada de su contenido. */
function offline(): Plugin {
  let out = 'dist'
  return {
    name: 'offline',
    apply: 'build',
    configResolved: (c) => void (out = join(c.root, c.build.outDir)),
    async closeBundle() {
      const all = (await readdir(out, { recursive: true, withFileTypes: true }))
        .filter((f) => f.isFile())
        .map((f) => relative(out, join(f.parentPath, f.name)).split(sep).join('/'))
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map') && !f.startsWith('.') && !f.endsWith('.woff'))
        .sort()
      const hash = createHash('sha256')
      for (const f of all) hash.update(f).update(await readFile(join(out, f)))
      const files = ['./', ...all.filter((f) => f !== 'index.html').map((f) => `./${f}`)]
      const sw = readFileSync(join('src', 'sw.js'), 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(files))
      await writeFile(join(out, 'sw.js'), sw)
    }
  }
}

export default defineConfig({
  // Rutas relativas: la app funciona en la raíz de un dominio o en una subcarpeta.
  base: './',
  plugins: [react(), offline()],
  build: {
    target: ['es2020', 'safari15'],
    // Un solo archivo de código: nada que falte si se pierde la conexión.
    chunkSizeWarningLimit: 700
  }
})
