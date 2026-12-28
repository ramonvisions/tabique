"""Comprobación en WebKit, el motor de Safari (WebKitGTK en Linux).

  sudo apt install webkit2gtk-driver xvfb && pip install selenium
  npm run build && npx vite preview --port 4173 &
  xvfb-run -a -s "-screen 0 1400x1000x24" python3 tests/webkit.py

Los dedos se simulan con Pointer Events. Verifica dibujo, dos dedos, guardado,
exportación y funcionamiento sin conexión con el mismo motor que usa el iPhone,
aunque no sustituye a probar en un iPhone real.
"""
import base64, glob, os, signal, subprocess, sys, time
from selenium import webdriver
from selenium.webdriver.webkitgtk.options import Options
from selenium.webdriver.webkitgtk.service import Service

OUT = os.environ.get('SHOTS', 'test-results')
os.makedirs(OUT, exist_ok=True)
URL = os.environ.get('URL', 'http://localhost:4173/')
opts = Options()
opts.binary_location = glob.glob('/usr/lib/*/webkit2gtk-4.1/MiniBrowser')[0]
opts.add_argument('--automation')
d = webdriver.WebKitGTK(options=opts, service=Service('/usr/bin/WebKitWebDriver'))
d.set_script_timeout(20)
js, ajs = d.execute_script, d.execute_async_script

HELP = '''
window.__err = []; addEventListener('error', e => __err.push(e.message)); addEventListener('unhandledrejection', e => __err.push(String(e.reason)));
const el = document.querySelector('.lienzo');
window.P = (type, id, x, y) => el.dispatchEvent(new PointerEvent(type, {pointerId: id, pointerType: 'touch', clientX: x, clientY: y, button: 0, bubbles: true, cancelable: true, isPrimary: id === 1}));
window.drag = (a, b) => { P('pointerdown', 1, ...a); for (let i = 1; i <= 8; i++) P('pointermove', 1, a[0] + (b[0]-a[0])*i/8, a[1] + (b[1]-a[1])*i/8); P('pointerup', 1, ...b) };
window.tapAt = (x, y) => { P('pointerdown', 1, x, y); P('pointerup', 1, x, y) };
window.btn = (t) => { const b = [...document.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || b.textContent.trim()) === t); if (!b) throw new Error('sin botón ' + t); b.click() };
window.view = () => document.querySelector('.lienzo > g').getAttribute('transform').match(/-?[\\d.]+/g).map(Number);
window.at = (x, y) => { const [a, b, k] = view(); return [x*k + a, y*k + b] };
'''
READ = '''const ok = arguments[0]; const r = indexedDB.open('tabique'); r.onsuccess = () => { const q = r.result.transaction('planos').objectStore('planos').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result[0].els) } }'''
n = 0

def check(name, cond, extra=''):
    global n
    print(('  ok  ' if cond else 'FALLA ') + name, extra if not cond else '')
    if not cond:
        d.save_screenshot(f'{OUT}/webkit-fallo.png')
        d.quit()
        sys.exit(1)
    n += 1

try:
    d.set_window_size(430, 960)
    d.get(URL)
    time.sleep(1.5)
    js(HELP)
    print(js('return navigator.userAgent'))
    js("drag([50,190],[352,196]); drag([350,193],[347,560]); drag([348,560],[56,556]); drag([52,559],[49,196])")
    time.sleep(.8)
    els = ajs(READ)
    check('dibuja y guarda cuatro paredes a escuadra', len(els) == 4 and all(e['x1'] == e['x2'] or e['y1'] == e['y2'] for e in els), els)
    xs = [e[k] for e in els for k in ('x1', 'x2')]
    ys = [e[k] for e in els for k in ('y1', 'y2')]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    js("btn('Tabique')")
    time.sleep(.1)
    js('drag(at(%f,%f), at(%f,%f))' % (x0 + 450, y0 + 10, x0 + 450, y1 - 12))
    js("btn('Puerta')")
    time.sleep(.1)
    js('tapAt(...at(%f,%f))' % (x0 + 440, y0 + 700))
    js("btn('Símbolos')")
    time.sleep(.2)
    js("btn('Enchufe')")
    time.sleep(.1)
    js('tapAt(...at(%f,%f)); tapAt(...at(%f,%f))' % (x0 + 25, y0 + 300, x1 - 25, y0 + 300))
    js("btn('Punto de luz')")
    time.sleep(.1)
    js('tapAt(...at(%f,%f))' % (x0 + 225, y0 + 300))
    # Primero, el nombre del punto de luz recién puesto; después, la herramienta Nombre.
    js("btn('Nombre')")
    time.sleep(.2)
    js("btn('L1')")
    time.sleep(.1)
    js("[...document.querySelectorAll('nav button')].find(b => b.textContent === 'Nombre').click()")
    time.sleep(.1)
    js('tapAt(...at(%f,%f))' % (x0 + 225, y0 + 500))
    time.sleep(.2)
    js("btn('SALÓN')")
    time.sleep(.8)
    els = ajs(READ)
    kinds = [e['t'] for e in els]
    check('tabique, puerta, símbolos y nombre', kinds.count('wall') == 5 and kinds.count('door') == 1 and kinds.count('sym') == 3 and kinds.count('text') == 1, kinds)
    check('nombre del símbolo', [e.get('name') for e in els if e['t'] == 'sym'] == [None, None, 'L1'], els)
    js("[...document.querySelectorAll('button')].find(b => /^Cada cuadro/.test(b.getAttribute('aria-label'))).click()")
    time.sleep(.2)
    js("[...document.querySelectorAll('[role=radio]')].find(b => b.textContent === '20 cm').click()")
    time.sleep(.2)
    check('tamaño de cuadrícula', js("return !!document.querySelector('[role=radio][aria-checked=true]') && [...document.querySelectorAll('.cuad')].map(e => e.getAttribute('d').split('M').length).reduce((a, b) => a + b) > 60"))
    js("[...document.querySelectorAll('[role=radio]')].find(b => b.textContent === 'Auto').click()")
    v0 = js('return view()')
    js("P('pointerdown',1,150,400); P('pointerdown',2,250,400); P('pointermove',1,100,400); P('pointermove',2,300,400); P('pointerup',1,100,400); P('pointerup',2,300,400)")
    v1 = js('return view()')
    check('zoom con dos dedos sin alterar el plano', abs(v1[2] / v0[2] - 2) < .01 and len(ajs(READ)) == len(els), (v0, v1))
    js("btn('Centrar el plano')")
    d.save_screenshot(f'{OUT}/webkit-plano.png')
    d.get(URL)
    time.sleep(1.2)
    js(HELP)
    check('al reabrir conserva el plano', ajs(READ) == els)
    js("window.__f = []; navigator.canShare = () => true; navigator.share = async (x) => { __f.push(x.files[0]) }; btn('Exportar plano')")
    time.sleep(1.2)
    d.save_screenshot(f'{OUT}/webkit-exportar.png')
    js("btn('Compartir PDF'); [...document.querySelectorAll('[role=radio]')].find(b => b.textContent === 'Imagen PNG').click()")
    time.sleep(2.5)
    js("btn('Compartir PNG')")
    time.sleep(.3)
    files = ajs('''const ok = arguments[0]; Promise.all(__f.map(f => new Promise(r => { const q = new FileReader(); q.onload = () => r([f.name, f.type, q.result.split(',')[1]]); q.readAsDataURL(f) }))).then(ok)''')
    check('exporta PDF y PNG', [f[1] for f in files] == ['application/pdf', 'image/png'], [f[:2] for f in files])
    for name, _, data in files:
        open(f'{OUT}/webkit-{name}', 'wb').write(base64.b64decode(data))
    js("btn('Cerrar')")
    ajs('const ok = arguments[0]; navigator.serviceWorker.ready.then(() => setTimeout(ok, 800))')
    pid = os.environ.get('SERVER_PID')
    if pid:
        os.kill(int(pid), signal.SIGKILL)
        time.sleep(.5)
        d.get(URL)
        time.sleep(1.5)
        check('abre sin servidor, desde el dispositivo', ajs(READ) == els and js("return document.querySelectorAll('.lienzo path').length > 10"))
    check('sin errores de ejecución', js('return window.__err ?? []') == [], js('return window.__err'))
    print(f'\n{n} comprobaciones correctas en WebKit')
finally:
    d.quit()
