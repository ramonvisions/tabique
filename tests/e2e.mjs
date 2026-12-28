/**
 * Prueba completa con dedos simulados sobre una pantalla de iPhone.
 *
 *   npm run build && npm run e2e
 *
 * Usa Chromium con emulación táctil real (varios dedos a la vez). No sustituye
 * a probar en un iPhone, pero recorre todo el flujo de la app.
 */
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const OUT = process.env.SHOTS ?? 'test-results'
mkdirSync(OUT, { recursive: true })
const server = await preview({ preview: { port: 4199, strictPort: true }, logLevel: 'error' })
const URL_ = 'http://localhost:4199/'

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH })
const IPHONE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  acceptDownloads: true
}
const ctx = await browser.newContext(IPHONE)
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const cdp = await ctx.newCDPSession(page)
const wait = (ms) => page.waitForTimeout(ms)
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` })

// ------------------------------------------------------------------- Dedos
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
async function drag(a, b, { steps = 10, hold = 0, via = [] } = {}) {
  await touch('touchStart', [a])
  if (hold) await wait(hold)
  let from = a
  for (const to of [...via, b]) {
    for (let i = 1; i <= steps; i++) {
      await touch('touchMove', [[from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]])
      await wait(6)
    }
    from = to
  }
  await touch('touchEnd', [])
  await wait(40)
}
async function tap(x, y) {
  await touch('touchStart', [[x, y]])
  await wait(30)
  await touch('touchEnd', [])
  await wait(50)
}
async function pinch(a0, b0, a1, b1, steps = 10) {
  await touch('touchStart', [a0])
  await touch('touchStart', [a0, b0])
  const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
  for (let i = 1; i <= steps; i++) {
    await touch('touchMove', [mix(a0, a1, i / steps), mix(b0, b1, i / steps)])
    await wait(8)
  }
  await touch('touchEnd', [])
  await wait(40)
}
const button = (name, exact = true) => page.getByRole('button', { name, exact })
const press = async (name, exact) => {
  await button(name, exact).first().tap()
  await wait(60)
}

// ------------------------------------------------------- Lectura del plano
const plans = () =>
  page.evaluate(
    () =>
      new Promise((ok, no) => {
        const r = indexedDB.open('tabique')
        r.onerror = () => no(r.error)
        r.onsuccess = () => {
          const q = r.result.transaction('planos').objectStore('planos').getAll()
          q.onsuccess = () => {
            r.result.close()
            ok(q.result)
          }
        }
      })
  )
const doc = async () => {
  await page.getByText('Guardado', { exact: true }).waitFor({ timeout: 4000 })
  return (await plans()).sort((a, b) => b.updatedAt - a.updatedAt)[0].els
}
const of = (els, t) => els.filter((e) => e.t === t)
/** Transformación actual del plano: cm a píxeles. */
const view = () =>
  page.evaluate(() => {
    const m = document.querySelector('.lienzo > g').getAttribute('transform')
    const [x, y, k] = m.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number)
    return { x, y, k }
  })
const px = async (x, y) => {
  const v = await view()
  return [x * v.k + v.x, y * v.k + v.y]
}

let n = 0
async function test(name, f) {
  try {
    await f()
    console.log(`  ok  ${name}`)
    n++
  } catch (e) {
    await shot('fallo')
    console.log(`FALLA ${name}\n      ${e.message.split('\n').slice(0, 6).join('\n      ')}`)
    process.exitCode = 1
    throw e
  }
}

try {
  await page.goto(URL_)
  await page.getByText('Guardado', { exact: true }).waitFor()

  await test('avisa de instalar antes de dibujar (solo la primera vez)', async () => {
    await page.getByRole('dialog', { name: 'Instalar en el iPhone' }).waitFor()
    await shot('01-instalar')
    await press('Entendido')
    await shot('02-hoja-en-blanco')
  })

  await test('dibuja cuatro paredes exteriores con el dedo', async () => {
    // Trazos algo torcidos a propósito: el ajuste debe enderezarlos.
    await drag([42, 182], [349, 190])
    await drag([349, 186], [343, 540])
    await drag([346, 540], [47, 533])
    await drag([45, 537], [40, 186])
    const w = of(await doc(), 'wall')
    assert.equal(w.length, 4)
    
    for (const e of w) assert.ok(e.x1 === e.x2 || e.y1 === e.y2, 'pared torcida')
    const ends = w.flatMap((e) => [`${e.x1},${e.y1}`, `${e.x2},${e.y2}`])
    assert.equal(new Set(ends).size, 4, 'las esquinas no cierran')
  })

  await test('muestra la medida mientras se dibuja y cancela al apoyar el segundo dedo', async () => {
    const before = (await doc()).length
    await touch('touchStart', [[120, 250]])
    for (let i = 1; i < 12; i++) await touch('touchMove', [[120 + i * 10, 250]])
    await wait(50)
    assert.match(await page.locator('.etiqueta').textContent(), /^\d+,\d\d m$/)
    await shot('03-dibujando')
    await touch('touchStart', [[230, 250], [300, 400]])
    await touch('touchMove', [[232, 250], [302, 402]])
    await touch('touchEnd', [])
    await wait(60)
    assert.equal((await doc()).length, before)
  })

  await test('dos dedos: zoom y desplazamiento sin tocar el plano', async () => {
    const before = await doc()
    const v0 = await view()
    await pinch([150, 350], [240, 350], [90, 380], [300, 380])
    const v1 = await view()
    assert.ok(Math.abs(v1.k / v0.k - 210 / 90) < 0.1, `zoom ${v1.k / v0.k}`)
    await pinch([90, 350], [300, 350], [150, 350], [240, 350])
    assert.deepEqual(await doc(), before)
    const s = await page.evaluate(() => visualViewport.scale)
    assert.equal(s, 1, 'la página no debe ampliarse')
    await press('Centrar el plano')
  })

  await test('dibuja tabiques interiores que se unen a la fachada', async () => {
    await press('Tabique')
    const w = of(await doc(), 'wall')
    const xs = w.flatMap((e) => [e.x1, e.x2])
    const ys = w.flatMap((e) => [e.y1, e.y2])
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const mid = x0 + Math.round((x1 - x0) * 0.55 / 50) * 50
    const my = y0 + Math.round((y1 - y0) / 2 / 50) * 50
    const [a, b] = [await px(mid, y0), await px(mid, y1)]
    await drag([a[0] + 3, a[1] + 5], [b[0] - 5, b[1] - 4])
    const [c, d] = [await px(mid, my), await px(x1, my)]
    await drag([c[0] + 4, c[1]], [d[0] - 6, d[1] + 5])
    const e = await px(x0, my)
    await drag([c[0] - 4, c[1] + 2], [e[0] + 6, e[1] - 3])
    const t = of(await doc(), 'wall').filter((q) => q.kind === 'int')
    assert.equal(t.length, 3)
    assert.deepEqual([t[0].y1, t[0].y2].sort((p, q) => p - q), [y0, y1])
    assert.equal(t[1].x2, x1)
    assert.equal(t[2].x2, x0)
  })

  const box = async () => {
    const w = of(await doc(), 'wall').filter((e) => e.kind === 'ext')
    const xs = w.flatMap((e) => [e.x1, e.x2])
    const ys = w.flatMap((e) => [e.y1, e.y2])
    const t = of(await doc(), 'wall').filter((e) => e.kind === 'int')
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), mx: t[0].x1, my: t[1].y1 }
  }
  const B = await box()
  const at = async (fx, fy) => px(B.x0 + (B.x1 - B.x0) * fx, B.y0 + (B.y1 - B.y0) * fy)

  await test('nombra habitaciones con un toque y sin teclado', async () => {
    await press('Nombre')
    for (const [name, fx, fy] of [
      ['SALÓN', 0.27, 0.25],
      ['COCINA', 0.8, 0.25],
      ['DORMITORIO 1', 0.27, 0.75],
      ['BAÑO', 0.8, 0.8]
    ]) {
      await tap(...(await at(fx, fy)))
      if (name === 'COCINA') await shot('04-nombrar')
      await press(name)
    }
    const t = of(await doc(), 'text')
    assert.deepEqual(t.map((e) => e.text), ['SALÓN', 'COCINA', 'DORMITORIO 1', 'BAÑO'])
    assert.ok(t.every((e) => e.auto))
    assert.equal(t[0].x, (B.x0 + B.mx) / 2)
  })

  await test('coloca puertas y ventanas sobre las paredes', async () => {
    await press('Puerta')
    await tap(...(await px(B.mx - 8, B.y0 + (B.my - B.y0) * 0.75)))
    await press('Bisagra')
    await tap(...(await px(B.x0 + (B.mx - B.x0) * 0.75, B.my + 8)))
    await tap(...(await px(B.mx + (B.x1 - B.mx) * 0.3, B.my + 8)))
    await tap(...(await px(B.x0 + 90, B.y1)))
    await page.getByRole('radio', { name: 'Ventana' }).count().then(async (c) => {
      if (!c) await tap(200, 130)
    })
    await wait(50)
    const els = await doc()
    assert.equal(of(els, 'door').length, 4)
    assert.equal(of(els, 'door')[0].hinge, 1)
  })

  await test('la ventana se puede estirar y mover por la pared', async () => {
    await press('Seleccionar')
    await tap(...(await at(0.5, 1.12)))
    await press('Puerta')
    await page.getByRole('radio', { name: 'Ventana' }).tap()
    await tap(...(await at(0.27, 0)))
    let w = of(await doc(), 'window')[0]
    const wall = (await doc()).find((e) => e.id === w.wall)
    const where = async (d) => px(wall.x1 + Math.sign(wall.x2 - wall.x1) * d, wall.y1)
    await drag(await where(w.at + w.w / 2), await where(w.at + w.w / 2 + 40))
    let w2 = of(await doc(), 'window')[0]
    assert.ok(w2.w > w.w + 20, `ancho ${w.w} -> ${w2.w}`)
    await drag(await where(w2.at), await where(w2.at - 60))
    const w3 = of(await doc(), 'window')[0]
    assert.ok(w3.at < w2.at - 30 && w3.w === w2.w)
    await tap(...(await at(1, 0.25)))
    await tap(...(await at(1, 0.75)))
    await tap(...(await at(0, 0.75)))
    assert.equal(of(await doc(), 'window').length, 4)
  })

  await test('coloca símbolos: los de pared se pegan y se orientan solos', async () => {
    await press('Símbolos')
    await wait(250)
    await shot('05-biblioteca')
    await press('Enchufe')
    // Tocando cerca de cada pared, dentro de la habitación.
    const [sx, sy] = [B.mx - B.x0, B.my - B.y0]
    await tap(...(await px(B.x0 + 25, B.y0 + sy * 0.35)))
    await tap(...(await px(B.x0 + 25, B.y0 + sy * 0.7)))
    await tap(...(await px(B.x1 - 25, B.y0 + sy * 0.7)))
    await tap(...(await px(B.x0 + sx * 0.25, B.my + 22)))
    const s = of(await doc(), 'sym')
    assert.equal(s.length, 4)
    assert.deepEqual(s.map((e) => e.rot), [90, 90, 270, 180])
    assert.ok(s.every((e) => e.on))
    assert.equal(s[0].x, B.x0 + 10)
  })

  await test('los puntos de luz se centran en la habitación', async () => {
    await press('Punto de luz')
    const c = [(B.x0 + B.mx) / 2, (B.y0 + B.my) / 2]
    // El nombre ocupa el centro: la luz se deja un poco más arriba, alineada.
    await tap(...(await px(c[0] + 12, c[1] - 90)))
    await tap(...(await px((B.mx + B.x1) / 2 - 10, c[1] - 90)))
    await tap(...(await px(c[0] - 8, B.my + (B.y1 - B.my) / 2 - 80)))
    await tap(...(await px((B.mx + B.x1) / 2, B.my + (B.y1 - B.my) / 2 - 80)))
    const l = of(await doc(), 'sym').filter((e) => e.s === 'punto-luz')
    assert.equal(l.length, 4)
    assert.equal(l[0].x, c[0])
    assert.equal(l[1].y, l[0].y, 'alineadas entre sí')
  })

  await test('mueve, gira, duplica y cambia de tamaño un símbolo', async () => {
    await press('Interruptor simple')
    await tap(...(await px(B.mx - 22, B.y0 + 60)))
    let s = of(await doc(), 'sym').at(-1)
    assert.equal(s.rot, 270)
    const v = await view()
    const c = await px(s.x - 20, s.y)
    await drag(c, [c[0], c[1] + 40 * v.k])
    let s2 = of(await doc(), 'sym').at(-1)
    assert.ok(s2.y > s.y + 20 && s2.id === s.id && s2.on === s.on, 'movido por la pared')
    await press('Girar')
    assert.equal(of(await doc(), 'sym').at(-1).rot, 0)
    await press('Deshacer')
    await press('Ajustes')
    await press('Tamaño: más')
    await press('Tamaño: más')
    await shot('06-propiedades')
    assert.equal(of(await doc(), 'sym').at(-1).k, 1.2)
    await press('Deshacer')
    assert.equal(of(await doc(), 'sym').at(-1).k, 1, 'dos pulsaciones seguidas son un solo paso')
    await press('Cerrar ajustes')
    await press('Duplicar')
    const d = of(await doc(), 'sym')
    assert.equal(d.at(-1).on, s.on)
    await press('Eliminar')
    assert.equal(of(await doc(), 'sym').length, d.length - 1)
  })

  await test('pone nombre a los símbolos y elige en qué lado va', async () => {
    await press('Seleccionar')
    const plug = of(await doc(), 'sym').filter((e) => e.s === 'enchufe')
    const pick = async (s) => tap(...(await px(s.x + Math.sin((s.rot * Math.PI) / 180) * 20, s.y - Math.cos((s.rot * Math.PI) / 180) * 20)))
    await pick(plug[0])
    await press('Nombre')
    // Hay dos "Nombre": la herramienta y la acción del símbolo; esta va primero.
    await shot('06b-nombrar-simbolo')
    await press('E1')
    await pick(plug[1])
    await press('Nombre')
    await press('E2')
    await press('Nombre')
    await page.getByRole('textbox').fill('Nevera')
    await press('Cambiar')
    let s = of(await doc(), 'sym').filter((e) => e.s === 'enchufe')
    assert.deepEqual(s.slice(0, 2).map((e) => e.name), ['E1', 'Nevera'])
    assert.ok(await page.locator('.lienzo text', { hasText: 'Nevera' }).count())
    await press('Ajustes')
    await press('Nombre hacia abajo')
    s = of(await doc(), 'sym').filter((e) => e.s === 'enchufe')
    assert.equal(s[1].nameAt, 'down')
    await shot('06c-lado-del-nombre')
    await press('Cerrar ajustes')
    await press('Nombre')
    await press('Quitar nombre')
    s = of(await doc(), 'sym').filter((e) => e.s === 'enchufe')
    assert.ok(!s[1].name)
    await press('Deshacer')
    // Con la herramienta Nombre se va de símbolo en símbolo.
    await press('Nombre')
    await page.getByRole('navigation').getByRole('button', { name: 'Nombre' }).tap()
    const light = of(await doc(), 'sym').find((e) => e.s === 'punto-luz')
    await tap(...(await px(light.x, light.y)))
    await press('L1')
    assert.equal(of(await doc(), 'sym').find((e) => e.id === light.id).name, 'L1')
    await press('Seleccionar')
    // Tocar el propio nombre también lo elige.
    await tap(20, 100)
    const b = await page.locator('.lienzo text', { hasText: 'E1' }).boundingBox()
    await tap(b.x + b.width / 2, b.y + b.height / 2)
    await page.getByRole('button', { name: 'Conectar' }).waitFor()
  })

  await test('cambia el tamaño de la cuadrícula y las paredes lo siguen', async () => {
    await page.getByRole('button', { name: /^Cada cuadro mide/ }).tap()
    await shot('06d-cuadricula')
    await page.getByRole('radio', { name: '25 cm' }).tap()
    const lines = () => page.locator('.cuad').evaluateAll((l) => l.reduce((n, e) => n + (e.getAttribute('d').match(/M/g) ?? []).length, 0))
    const n25 = await lines()
    await page.getByRole('radio', { name: '1 m' }).tap()
    assert.ok((await lines()) < n25 / 2.5, 'menos líneas con cuadros mayores')
    await page.getByRole('radio', { name: 'Otro…' }).tap()
    await page.getByRole('dialog').getByRole('textbox').fill('35')
    await press('Aplicar')
    await page.getByRole('radio', { name: '35 cm' }).waitFor()
    await press('Tabique')
    const y = 35 * Math.ceil((B.y1 + 60) / 35)
    await drag(await px(35 * 2 + 5, y - 4), await px(35 * 9 - 6, y + 5))
    const w = of(await doc(), 'wall').at(-1)
    assert.deepEqual([w.x1, w.y1, w.x2, w.y2].map((v) => v % 35 === 0 || v % 35 === -0), [true, true, true, true], JSON.stringify(w))
    await press('Deshacer')
    await page.reload()
    await page.getByRole('button', { name: 'Cada cuadro mide 35 cm. Cambiar' }).waitFor()
    await page.getByRole('button', { name: /^Cada cuadro mide/ }).tap()
    await page.getByRole('radio', { name: 'Auto' }).tap()
    await press('Cuadrícula, ajuste y medidas')
  })

  await test('gira un símbolo con su tirador', async () => {
    await press('Seleccionar')
    const l = of(await doc(), 'sym').find((e) => e.s === 'punto-luz')
    await tap(...(await px(l.x, l.y)))
    const h = await page.locator('.tirador.rot').evaluate((e) => [+e.getAttribute('cx'), +e.getAttribute('cy')])
    const c = await px(l.x, l.y)
    await drag(h, [c[0] + (c[1] - h[1]), c[1]])
    assert.equal(of(await doc(), 'sym').find((e) => e.id === l.id).rot, 90)
    await press('Deshacer')
  })

  await test('conexiones: arrastrando, tocando y con cambio de dirección', async () => {
    const S = of(await doc(), 'sym')
    const sw = S.find((e) => e.s === 'interruptor')
    const lights = S.filter((e) => e.s === 'punto-luz')
    const plug = S.filter((e) => e.s === 'enchufe')
    await press('Símbolos')
    await press('Dibujar conexión')
    await drag(await px(sw.x - 9, sw.y), await px(lights[0].x, lights[0].y))
    let c = of(await doc(), 'conn')
    assert.equal(c.length, 1)
    assert.equal(c[0].kind, 'mando')
    await shot('07-conexion')
    await tap(...(await px(plug[0].x + 20, plug[0].y)))
    await tap(...(await px(plug[0].x + 90, (plug[0].y + plug[1].y) / 2)))
    await tap(...(await px(plug[1].x + 20, plug[1].y)))
    c = of(await doc(), 'conn')
    assert.equal(c.length, 2)
    assert.equal(c[1].kind, 'fuerza')
    assert.equal(c[1].pts.length, 1)
    await page.getByRole('radio', { name: 'Datos y TV' }).tap()
    assert.equal(of(await doc(), 'conn')[1].kind, 'datos')
    await press('Curva')
    assert.equal(of(await doc(), 'conn')[1].shape, 'recta')
    await press('Eliminar')
    assert.equal(of(await doc(), 'conn').length, 1)
  })

  await test('en Seleccionar, arrastrar desplaza el lienzo y no mueve nada', async () => {
    await press('Seleccionar')
    const before = await doc()
    const v0 = await view()
    const l = of(before, 'sym').find((e) => e.s === 'punto-luz')
    const p = await px(l.x, l.y)
    await drag(p, [p[0] + 60, p[1] + 40])
    const v1 = await view()
    assert.ok(Math.abs(v1.x - v0.x - 60) < 1 && Math.abs(v1.y - v0.y - 40) < 1)
    assert.deepEqual(await doc(), before)
    await press('Centrar el plano')
  })

  await test('mover una pared arrastra las que están unidas, sus puertas y mecanismos', async () => {
    const before = await doc()
    const w = of(before, 'wall').find((e) => e.kind === 'int')
    const p = await px(w.x1, B.y0 + (B.my - B.y0) * 0.5)
    await tap(...p)
    await shot('08-pared-seleccionada')
    const v = await view()
    await drag(p, [p[0] + 50 * v.k + 3, p[1] + 30])
    const after = await doc()
    const w2 = after.find((e) => e.id === w.id)
    assert.equal(w2.x1, w.x1 + 50)
    assert.equal(w2.y1, w.y1)
    const side = of(after, 'wall').filter((e) => e.kind === 'int').slice(1)
    assert.ok(side.every((e) => e.x1 === w2.x1), 'los tabiques unidos siguen tocando')
    const sw = (d) => of(d, 'sym').find((e) => e.s === 'interruptor').x
    assert.equal(sw(after), sw(before) + 50)
    await press('Deshacer')
    assert.deepEqual(await doc(), before)
    await press('Rehacer')
    assert.deepEqual(await doc(), after)
    await press('Deshacer')
  })

  await test('cambia la longitud de una pared por su extremo y escribiendo', async () => {
    await press('Tabique')
    const y = B.y1 + 100
    await drag(await px(B.x0 + 100, y), await px(B.x0 + 400, y))
    await press('Seleccionar')
    await tap(...(await px(B.x0 + 250, y)))
    await drag(await px(B.x0 + 400, y), await px(B.x0 + 500, y + 6))
    let w = of(await doc(), 'wall').at(-1)
    assert.equal(w.x2 - w.x1, 400)
    assert.equal(w.y1, w.y2)
    await press('Ajustes')
    await page.getByRole('button', { name: /^Longitud: 4,00 m/ }).tap()
    await page.getByRole('dialog').getByRole('textbox').fill('2,35')
    await press('Aplicar')
    w = of(await doc(), 'wall').at(-1)
    assert.ok(Math.abs(w.x2 - w.x1 - 235) < 0.01)
    await press('Eliminar')
  })

  await test('selección múltiple con pulsación larga, copiar y pegar', async () => {
    await press('Seleccionar')
    const S = of(await doc(), 'sym').filter((e) => e.s === 'punto-luz')
    const p = await px(S[0].x, S[0].y)
    await touch('touchStart', [p])
    await wait(600)
    await touch('touchEnd', [])
    await tap(...(await px(S[1].x, S[1].y)))
    await page.getByText('2 elegidos').waitFor()
    await press('Copiar')
    await press('Listo')
    await press('Pegar')
    assert.equal(of(await doc(), 'sym').filter((e) => e.s === 'punto-luz').length, 6)
    await press('Eliminar')
    assert.equal(of(await doc(), 'sym').filter((e) => e.s === 'punto-luz').length, 4)
  })

  await test('renombra una habitación tocando dentro de ella', async () => {
    await press('Listo').catch(() => {})
    await press('Seleccionar')
    await tap(...(await at(0.68, 0.62)))
    const btn = button('Cambiar nombre')
    if (!(await btn.count())) await tap(...(await at(0.9, 0.92)))
    await shot('09-habitacion')
    await press('Cambiar nombre')
    await page.getByRole('textbox').fill('ASEO')
    await press('Cambiar')
    assert.ok(of(await doc(), 'text').some((e) => e.text === 'ASEO'))
  })

  await test('la goma borra con una pasada solo el tipo de elemento tocado', async () => {
    const before = await doc()
    await press('Borrar')
    const s = of(before, 'sym').filter((e) => e.s === 'enchufe')
    const a = await px(s[0].x + 15, s[0].y)
    const b = await px(s[1].x + 15, s[1].y)
    await drag([a[0], a[1]], [b[0], b[1]])
    const after = await doc()
    assert.equal(of(after, 'sym').length, of(before, 'sym').length - 2)
    assert.equal(of(after, 'wall').length, of(before, 'wall').length)
    await press('Deshacer')
  })

  await test('al reabrir la app el plano sigue igual', async () => {
    const before = await doc()
    await page.reload()
    await page.getByText('Guardado', { exact: true }).waitFor()
    await wait(300)
    assert.deepEqual(await doc(), before)
    assert.equal(await page.getByRole('dialog').count(), 0, 'el aviso de instalar no se repite')
    await shot('10-plano')
  })

  await test('no pierde el último cambio aunque se cierre al instante', async () => {
    await press('Pared')
    await drag(await px(B.x0, B.y1 + 120), await px(B.x0 + 300, B.y1 + 120))
    await page.evaluate(() => dispatchEvent(new Event('pagehide')))
    await page.reload()
    await page.getByText('Guardado', { exact: true }).waitFor()
    assert.equal(of(await doc(), 'wall').length, 8)
    await tap(...(await px(B.x0 + 150, B.y1 + 120)))
    await press('Eliminar')
  })

  await test('exporta PDF y PNG y ofrece el menú de compartir', async () => {
    await page.evaluate(() => {
      window.__shared = []
      navigator.canShare = (d) => !!d?.files?.length
      navigator.share = async (d) => {
        // Safari solo lo permite si el toque es reciente.
        if (!navigator.userActivation.isActive) throw new DOMException('sin gesto', 'NotAllowedError')
        const f = d.files[0]
        window.__shared.push({ name: f.name, type: f.type, data: Array.from(new Uint8Array(await f.arrayBuffer())) })
      }
    })
    await press('Exportar plano')
    await wait(500)
    await shot('11-exportar')
    await press('Compartir PDF')
    await page.getByRole('radio', { name: 'Imagen PNG' }).tap()
    await button('Compartir PNG').and(page.locator(':enabled')).waitFor()
    await press('Compartir PNG')
    await wait(200)
    const files = await page.evaluate(() => window.__shared)
    assert.deepEqual(files.map((f) => [f.name, f.type]), [
      ['Mi vivienda.pdf', 'application/pdf'],
      ['Mi vivienda.png', 'image/png']
    ])
    for (const f of files) writeFileSync(`${OUT}/${f.name}`, Buffer.from(f.data))
    const png = readFileSync(`${OUT}/Mi vivienda.png`)
    assert.ok(Math.max(png.readUInt32BE(16), png.readUInt32BE(20)) >= 3500, 'resolución de impresión')
    await press('Cerrar')
  })

  await test('proyectos: crear, renombrar, duplicar, abrir y eliminar', async () => {
    const first = await doc()
    await press('Mis planos')
    await press('Plano nuevo')
    await page.getByText('Mi vivienda 2').waitFor()
    await press('Mi vivienda 2', false)
    await page.getByRole('dialog').getByRole('textbox').fill('Casa de la abuela')
    await press('Cambiar nombre')
    await press('Mis planos')
    await press('Opciones de Mi vivienda')
    await press('Duplicar')
    await page.getByText('Mi vivienda (copia)').waitFor()
    await wait(100)
    await shot('12-planos')
    assert.equal((await plans()).length, 3)
    await press('Opciones de Casa de la abuela')
    await press('Eliminar')
    await page.getByRole('alertdialog').waitFor()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).tap()
    await wait(200)
    assert.equal((await plans()).length, 2)
    await press('Abrir Mi vivienda')
    await wait(200)
    assert.deepEqual((await plans()).find((p) => p.name === 'Mi vivienda').els, first)
  })

  await test('copia de seguridad: guardar e importar', async () => {
    await press('Mis planos')
    await page.evaluate(() => (navigator.canShare = () => false))
    const [dl] = await Promise.all([page.waitForEvent('download'), press('Guardar todos', false)])
    assert.equal(dl.suggestedFilename(), 'Copia de Tabique.json')
    const file = `${OUT}/copia.json`
    await dl.saveAs(file)
    await page.locator('input[type=file]').setInputFiles(file)
    await page.getByText('2 planos importados').waitFor()
    assert.equal((await plans()).length, 4)
    await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
    await page.getByText('El archivo no es una copia de Tabique').waitFor()
    await press('Cerrar')
  })

  await test('las zonas seguras del iPhone no tapan ningún botón', async () => {
    for (const [name, w, h, insets] of [
      ['vertical', 393, 852, { top: 59, bottom: 34 }],
      ['horizontal', 852, 393, { left: 59, right: 59, bottom: 21 }]
    ]) {
      await page.setViewportSize({ width: w, height: h })
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets })
      await wait(300)
      const out = await page.evaluate(
        ([w, h, i]) =>
          [...document.querySelectorAll('button')]
            .map((b) => [b.getAttribute('aria-label') ?? b.textContent, b.getBoundingClientRect()])
            .filter(([, r]) => r.width && (r.top < (i.top ?? 0) - 1 || r.bottom > h - (i.bottom ?? 0) + 1 || r.left < (i.left ?? 0) - 1 || r.right > w - (i.right ?? 0) + 1))
            .map(([n]) => n),
        [w, h, insets]
      )
      await shot(`13-zonas-${name}`)
      assert.deepEqual(out, [], name)
      const small = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.offsetWidth < 44 || b.offsetHeight < 40).map((b) => b.textContent))
      assert.deepEqual(small, [], 'botones pequeños')
    }
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: {} })
    await page.setViewportSize(IPHONE.viewport)
    await wait(300)
  })

  await test('en ordenador: ratón, rueda, marco de selección y teclado', async () => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const p = await c.newPage()
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(URL_)
    await p.getByText('Guardado', { exact: true }).waitFor()
    const read = async () => {
      await p.getByText('Guardado', { exact: true }).waitFor()
      return p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('tabique'); r.onsuccess = () => { const q = r.result.transaction('planos').objectStore('planos').getAll(); q.onsuccess = () => ok(q.result[0].els) } }))
    }
    const mouse = async (a, b) => {
      await p.mouse.move(...a)
      await p.mouse.down()
      await p.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 })
      await p.mouse.move(...b, { steps: 4 })
      await p.mouse.up()
      await p.waitForTimeout(40)
    }
    await p.getByRole('radio', { name: 'Rectángulo' }).click()
    await mouse([500, 200], [1000, 600])
    assert.equal((await read()).length, 4)
    await p.getByRole('button', { name: 'Enchufe', exact: true }).click()
    await p.mouse.click(700, 212)
    await p.keyboard.press('Control+d')
    assert.equal((await read()).filter((e) => e.t === 'sym').length, 2)
    await p.keyboard.press('v')
    await mouse([440, 150], [1060, 660])
    await p.getByText('6 elegidos').waitFor()
    await p.keyboard.press('Control+c')
    await p.keyboard.press('Control+v')
    assert.equal((await read()).length, 12)
    await p.keyboard.press('Delete')
    assert.equal((await read()).length, 6)
    await p.keyboard.press('Control+z')
    await p.keyboard.press('Control+z')
    assert.equal((await read()).length, 6)
    await p.keyboard.press('Control+Shift+z')
    assert.equal((await read()).length, 12)
    await p.keyboard.press('Control+z')
    const k = () => p.evaluate(() => Number(/scale\(([\d.]+)/.exec(document.querySelector('.lienzo > g').getAttribute('transform'))[1]))
    const k0 = await k()
    await p.mouse.move(750, 400)
    await p.mouse.wheel(0, -300)
    assert.ok((await k()) > k0 * 1.3)
    await p.keyboard.press('0')
    await c.close()
  })

  await test('funciona sin conexión después de la primera carga', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready)
    await wait(300)
    await ctx.setOffline(true)
    await server.close()
    await page.reload()
    await page.getByText('Guardado', { exact: true }).waitFor()
    await wait(300)
    assert.ok(await page.evaluate(() => document.fonts.check('600 16px "Barlow Semi Condensed"')))
    await press('Exportar plano')
    await wait(400)
    assert.ok(await button('Descargar PDF').isEnabled())
    await press('Cerrar')
    await press('Pared')
    await drag(await px(B.x0, B.y1 + 120), await px(B.x0 + 300, B.y1 + 120))
    assert.equal(of(await doc(), 'wall').length, 8)
  })

  await test('manifiesto e iconos correctos para instalar', async () => {
    const { errors: bad, manifest } = await cdp.send('Page.getAppManifest').then((r) => ({ errors: r.errors, manifest: JSON.parse(r.data) }))
    assert.deepEqual(bad, [])
    assert.equal(manifest.display, 'standalone')
  })

  assert.deepEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e)), [], 'errores en consola')
  console.log(`\n${n} pruebas correctas`)
} finally {
  await browser.close()
  await server.close().catch(() => {})
  process.exit()
}
