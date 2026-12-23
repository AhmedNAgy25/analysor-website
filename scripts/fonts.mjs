// Keeps only the letters, weights and widths this site uses. Run again after using a new symbol or weight.
import { readFileSync, writeFileSync } from 'node:fs'
import subsetFont from 'subset-font'

const letters = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('')
const symbols = '“”‘’–—…•×→·'
const fonts = [
  { name: 'archivo', from: '@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2', axes: { wght: { min: 400, max: 760 }, wdth: { min: 100, max: 116 } } },
  { name: 'jetbrains-mono', from: '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', axes: { wght: { min: 400, max: 700 } } },
]
for (const { name, from, axes } of fonts) {
  const full = readFileSync(`node_modules/${from}`)
  const small = await subsetFont(full, letters + symbols, { targetFormat: 'woff2', variationAxes: axes })
  writeFileSync(`src/assets/fonts/${name}.woff2`, small)
  console.log(name, Math.round(full.length / 1024), 'KB to', Math.round(small.length / 1024), 'KB')
}
