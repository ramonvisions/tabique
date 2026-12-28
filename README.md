# Tabique

Aplicación web instalable (PWA) para dibujar planos eléctricos de viviendas con el dedo. Está pensada primero para iPhone y funciona también en Android, Windows y macOS.

No necesita servidor, cuenta ni conexión: los planos se guardan en el propio dispositivo.

- [Publicarla en Internet](#publicarla-en-internet)
- [Instalarla en un iPhone](#instalarla-en-un-iphone)
- [Ejecutarla en tu ordenador](#ejecutarla-en-tu-ordenador)
- [Cómo se usa](#cómo-se-usa)
- [Cómo está hecha](#cómo-está-hecha)
- [Qué se ha probado](#qué-se-ha-probado)
- [Límites de Safari que conviene conocer](#límites-de-safari-que-conviene-conocer)

## Publicarla en Internet

La app son archivos estáticos, así que se aloja gratis. Hace falta HTTPS (lo dan todas estas opciones): sin él, Safari no permite instalarla ni usarla sin conexión.

### Opción A: GitHub Pages (recomendada si ya tienes GitHub)

1. Crea un repositorio, por ejemplo `tabique`, y sube todo el contenido de esta carpeta a la rama `main`, incluida la carpeta oculta `.github`.
2. En el repositorio, entra en **Settings > Pages** y en **Source** elige **GitHub Actions**.
3. En la pestaña **Actions**, espera a que termine «Publicar» (si no ha arrancado, ábrelo y pulsa **Run workflow**).

El enlace será `https://TU-USUARIO.github.io/tabique/` (en tu caso, `https://ramonvisions.github.io/tabique/`). Cada cambio que subas se publica solo. En cuentas gratuitas, el repositorio tiene que ser público.

### Opción B: Cloudflare Pages (sin GitHub, arrastrando una carpeta)

1. Crea una cuenta gratuita en Cloudflare y entra en **Workers & Pages**.
2. Crea un proyecto de Pages subiendo archivos directamente y arrastra la carpeta ya compilada (`dist`, o el contenido de `tabique-para-publicar.zip`).
3. Comparte el enlace que te da, del tipo `https://tabique.pages.dev`.

### Opción C: tu propio alojamiento

Copia el contenido de `dist` en cualquier carpeta de un servidor con HTTPS. Las rutas son relativas, así que sirve también una subcarpeta.

**No cambies la dirección después de repartir el enlace.** Los planos pertenecen a esa dirección: si la app se muda, cada persona tendrá que guardar una copia en la antigua e importarla en la nueva.

### Publicar una versión nueva

Sube los archivos nuevos y ya está. Los iPhone que la tengan instalada la descargan en segundo plano y la usan la siguiente vez que se abre la app. Los planos no se tocan.

## Instalarla en un iPhone

1. Abre el enlace en **Safari**.
2. Toca **Compartir**. En iOS 26 o posterior puede estar dentro del botón **•••** de la barra de direcciones.
3. Elige **Añadir a pantalla de inicio**. Si aparece un interruptor para abrirla como app web, déjalo activado. Toca **Añadir**.
4. Ábrela desde su icono.

**Instálala antes de dibujar.** iOS guarda por separado los datos de Safari y los de la app instalada: un plano hecho en Safari no aparece en la app. Si ya hay alguno, usa *Mis planos > Guardar todos* en Safari y *Importar copia* en la app.

En Android y en ordenador, *Mis planos* muestra un botón para instalarla cuando el navegador lo permite.

## Ejecutarla en tu ordenador

Necesitas [Node.js](https://nodejs.org) 22.12 o posterior.

```bash
npm install
npm run dev        # desarrollo, con recarga automática
npm run build      # compila en dist/
npm run preview    # sirve dist/ para probarla como estará publicada
```

`npm run dev` y `npm run preview` muestran también una dirección de red local para abrirla desde el móvil. Con esa dirección (sin HTTPS) se puede dibujar, pero no instalar ni usar sin conexión.

## Cómo se usa

| Quiero… | Cómo |
| --- | --- |
| Dibujar una pared o un tabique | *Pared* o *Tabique*, y arrastrar. Se endereza y se une sola a las demás |
| Hacer las cuatro paredes de una vez | *Pared > Rectángulo*, y arrastrar de esquina a esquina |
| Dibujar sin ayudas | Tocar el imán para pasar a *A mano libre* |
| Acercar o moverme por el plano | Dos dedos, con cualquier herramienta |
| Poner una puerta o ventana | Tocar la pared. *Bisagra* y *Abre hacia* cambian la orientación |
| Poner un enchufe o interruptor | *Símbolos*, elegirlo y tocar junto a la pared: se pega y se orienta |
| Poner una luz | Tocar la habitación: se alinea con su centro y con las otras luces |
| Unir un interruptor con su luz | *Símbolos > Dibujar conexión*, y arrastrar de uno a otro. Tocar un hueco añade un giro |
| Nombrar una habitación | *Nombre*, tocar dentro y elegir |
| Poner nombre a un símbolo | *Nombre*, tocar el símbolo y elegir o escribir (E1, Nevera…). En *Ajustes* se cambia el lado |
| Cambiar el tamaño de la cuadrícula | Tocar la medida de la esquina inferior izquierda y elegir: automático, 10 cm a 2 m u otra |
| Mover o cambiar algo | *Seleccionar*, tocarlo y arrastrarlo. *Ajustes* abre tamaño, giro y medidas |
| Elegir varios elementos | Mantener pulsado uno y tocar los demás |

El dibujo se ajusta al tamaño de cuadro elegido. En automático, el cuadro cambia con el zoom.

Al mover una pared la siguen las que están unidas a ella, sus puertas y sus mecanismos, para que las habitaciones no se abran.

En ordenador hay además atajos: la letra que aparece junto a cada herramienta, `Ctrl/⌘` + `Z`, `Y`, `C`, `V`, `D`, `A`, `Supr`, `R` para girar, flechas para mover, `0` para centrar, y rueda para el zoom.

## Cómo está hecha

React y TypeScript, compilado con Vite. El plano se dibuja en **SVG**: cada pared, puerta, símbolo o conexión es un elemento independiente. No hay más dependencias en ejecución que React.

```
src/
  model/      Datos y geometría, sin interfaz: elementos, habitaciones, ajuste, operaciones
  symbols/    Los 19 símbolos eléctricos, dibujados como vectores
  render/     Lista de dibujo común y sus salidas: SVG, canvas (PNG) y PDF
  input/      Gestos táctiles, ratón y trackpad
  state/      Estado, historial, IndexedDB, copias JSON y exportación
  ui/         Pantallas, barras, paneles e iconos
  sw.js       Funcionamiento sin conexión
public/       Manifiesto e iconos
scripts/      Generación de iconos y tipografía
tests/        Pruebas
```

Decisiones que conviene conocer antes de tocar el código:

- **Una sola lista de dibujo.** `render/scene.ts` convierte el plano en trazos y textos, y esa misma lista alimenta la pantalla, el PNG y el PDF. Lo que se ve es lo que se exporta.
- **PDF propio y vectorial.** `render/pdf.ts` escribe el archivo directamente, con la tipografía incrustada. Sustituye a una librería de cientos de KB.
- **El plano es inmutable.** Cada cambio crea una lista nueva; deshacer es volver a la anterior.
- **Guardado.** Cada cambio se escribe en IndexedDB a los 350 ms. Si la app se cierra antes, `localStorage` hace de red de seguridad hasta la siguiente apertura.
- **Unidades.** Las coordenadas están en centímetros. El tamaño de la cuadrícula es una preferencia del dispositivo, no del plano.

Para añadir un símbolo basta con su clave en `model/types.ts` y su dibujo en `symbols/library.ts`: aparece solo en la biblioteca, la leyenda y las exportaciones.

### PWA

- `public/manifest.webmanifest`: nombre, iconos y modo a pantalla completa.
- `index.html`: etiquetas propias de iOS y `viewport-fit=cover` para las zonas seguras.
- `src/sw.js`: guarda la app en el dispositivo. `vite.config.ts` le escribe al compilar la lista de archivos y una versión calculada a partir de su contenido.

## Qué se ha probado

```bash
npm test           # geometría, habitaciones, ajuste, PDF y copias
npm run build && npm run e2e
```

`npm run e2e` recorre la app con dedos simulados en una pantalla de iPhone (Chromium; indica su ruta en `CHROME_PATH` si no lo encuentra). `tests/webkit.py` repite lo esencial en WebKit, el motor de Safari.

| Prueba | Cómo se ha hecho |
| --- | --- |
| Paredes, tabiques, habitaciones, símbolos, mover y girar | Táctil simulado en Chromium; lo esencial, también en WebKit |
| Zoom con dos dedos, desplazamiento y conflictos entre gestos | Multitáctil simulado en Chromium y en WebKit |
| Deshacer, rehacer, guardar, cerrar y reabrir | Chromium; guardar y reabrir, también en WebKit |
| PDF y PNG | Chromium y WebKit; el PDF, validado con qpdf |
| Sin conexión | Chromium y WebKit, con el servidor apagado |
| Zonas seguras y tamaño de los botones | Medidas de iPhone simuladas, en vertical y horizontal |
| Menú de compartir de iOS | Solo simulado |
| Añadir a la pantalla de inicio | Solo comprobados el manifiesto y los iconos |

**No se ha probado en un iPhone físico.** Antes de repartir el enlace, comprueba en uno estas cinco cosas:

1. Instalarla y abrirla desde el icono.
2. Dibujar una pared empezando cerca del borde izquierdo: no debe volver atrás.
3. Ampliar con dos dedos: debe ampliarse el plano, no la página.
4. Exportar un PDF y enviarlo por WhatsApp.
5. Poner el modo avión, cerrar la app y volver a abrirla.

## Límites de Safari que conviene conocer

- **Instalación manual.** iOS no permite mostrar un botón de instalar; por eso la app explica los pasos la primera vez.
- **Datos separados.** Lo guardado en Safari no se comparte con la app instalada.
- **Borrado a los siete días.** Safari puede borrar los datos de una web tras siete días de uso del navegador sin visitarla. La app instalada en la pantalla de inicio queda fuera de esa norma.
- **Eliminar la app borra sus planos.** De ahí las copias de seguridad de *Mis planos*.

## Licencias

La tipografía es Barlow Semi Condensed, con licencia SIL Open Font (`src/assets/OFL.txt`). Los iconos y símbolos son propios.
