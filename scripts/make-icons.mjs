// Genera los iconos de la app a partir de un único dibujo vectorial.
// Uso: node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'

// Planta de una vivienda con su tabique, el hueco de la puerta y un punto de luz.
const art = `
  <g fill="none" stroke="#fff" stroke-linejoin="miter">
    <path d="M226 398H116V114H396V398H330" stroke-width="40"/>
    <path d="M278 114V262" stroke-width="22"/>
    <path d="M226 388V292A104 104 0 0 1 330 388" stroke-width="13"/>
    <g stroke-width="15">
      <circle cx="198" cy="196" r="35"/>
      <path d="M173 171l50 50M223 171l-50 50"/>
    </g>
  </g>`
const svg = (scale, r = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${r}" fill="#1450C8"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${art}</g>
</svg>`

const png = (s, size, file) => writeFileSync(`public/icons/${file}`, new Resvg(s, { fitTo: { mode: 'width', value: size } }).render().asPng())

writeFileSync('public/icons/icon.svg', svg(1, 96))
png(svg(1.04), 180, 'apple-touch-icon.png')
png(svg(1, 96), 192, 'icon-192.png')
png(svg(1, 96), 512, 'icon-512.png')
png(svg(0.84), 512, 'icon-maskable-512.png')
