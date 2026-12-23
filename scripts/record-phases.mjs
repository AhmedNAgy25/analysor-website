// Records this website over a slow connection after each step of making it lighter, for the comparison scene.
// Usage: npm run build && node scripts/record-phases.mjs
import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { gzipSync } from 'node:zlib'

const PORT = 5191
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webp': 'image/webp', '.svg': 'image/svg+xml' }
const COMPRESSED = ['.html', '.js', '.css', '.svg']
const FULL_FONTS = {
  archivo: 'node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2',
  'jetbrains-mono': 'node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',
}
const PHASES = [
  { file: 'start', from: 'captures/linked', compress: false, smallFonts: false },
  { file: 'one-bundle', from: 'captures/one-bundle', compress: false, smallFonts: false },
  { file: 'compressed', from: 'captures/one-bundle', compress: true, smallFonts: false },
  { file: 'split', from: 'captures/linked', compress: true, smallFonts: true },
  { file: 'early', from: 'dist', compress: true, smallFonts: true, early: true },
]

/** Without these the browser finds each file only once the one before it has arrived, as it did before the last phase. */
const withoutHints = (html) => html.toString().replace(/\s*<link rel="(?:modulepreload|preload)"[^>]*>/g, '')

function serve({ from, compress, smallFonts, early = false }) {
  const server = createServer((request, response) => {
    const path = `${from}${request.url === '/' ? '/index.html' : request.url}`
    if (path.includes('..') || !existsSync(path)) return response.writeHead(404).end()
    const extension = extname(path)
    const fullFont = Object.entries(FULL_FONTS).find(([name]) => path.startsWith(`${from}/assets/${name}-`))?.[1]
    const content = readFileSync(!smallFonts && fullFont ? fullFont : path)
    const file = extension === '.html' && !early ? Buffer.from(withoutHints(content)) : content
    const gzip = compress && COMPRESSED.includes(extension)
    const body = gzip ? gzipSync(file) : file
    response.writeHead(200, { 'content-type': TYPES[extension], 'content-length': body.length, ...(gzip ? { 'content-encoding': 'gzip' } : {}) })
    response.end(body)
  })
  return new Promise((done) => server.listen(PORT, '127.0.0.1', () => done(server)))
}

async function record(phase) {
  const server = await serve(phase)
  const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=gl', '--ignore-gpu-blocklist', `--host-resolver-rules=MAP www.example.com 127.0.0.1:${PORT}`] })
  // A window this low does not prepare the later scenes while it is idle, so only the first screen is recorded.
  const context = await browser.newContext({ viewport: { width: 1280, height: 620 }, recordHar: { path: `captures/${phase.file}.har`, content: 'omit' } })
  const page = await context.newPage()
  const session = await context.newCDPSession(page)
  await session.send('Network.enable')
  await session.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 })
  await page.goto('http://www.example.com/', { waitUntil: 'networkidle' })
  await context.close()
  await browser.close()
  server.close()
}

const build = (folder, settings) => execFileSync('npx', ['vite', 'build', '--outDir', folder, '--logLevel', 'error'], { env: { ...process.env, SITE_STYLES: 'linked', ...settings } })
build('captures/linked', {})
build('captures/one-bundle', { SITE_BUNDLE: 'one' })
for (const phase of PHASES) await record(phase)
for (const folder of ['captures/linked', 'captures/one-bundle']) rmSync(folder, { recursive: true })

/** What each file is, in words a visitor knows. */
const NAMES = {
  '': 'Page',
  'index.js': 'Script',
  'overflow.css': 'Styles',
  'index.css': 'Styles',
  'overflow.js': 'Helpers',
  'opening-desktop.webp': 'Picture',
  'archivo.woff2': 'Text font',
  'jetbrains-mono.woff2': 'Code font',
  'favicon.svg': 'Icon',
}
/** The scenes are split into several files. The largest is the 3D engine, and the rest are small. */
const ENGINE_BYTES = 100_000
const label = ({ request, response }) => {
  const file = new URL(request.url).pathname.split('/').at(-1).replace(/-[\w-]{8}(?=\.\w+$)/, '')
  if (file in NAMES) return NAMES[file]
  if (!file.endsWith('.js')) throw new Error(`Give ${file} a name in NAMES`)
  return response._transferSize > ENGINE_BYTES ? '3D engine' : 'Scene'
}
/** The page is ready when everything but the tab icon has arrived. */
const isIcon = (entry) => entry.request.url.endsWith('.svg')
const phases = PHASES.map(({ file }) => {
  const { entries } = JSON.parse(readFileSync(`captures/${file}.har`, 'utf8')).log
  const starts = entries.map((entry) => Date.parse(entry.startedDateTime))
  return {
    file,
    bytes: entries.reduce((sum, entry) => sum + entry.response._transferSize, 0),
    loadSeconds: Number(((Math.max(...entries.map((entry, i) => (isIcon(entry) ? 0 : starts[i] + entry.time))) - Math.min(...starts)) / 1000).toFixed(2)),
    requests: entries.map((entry, i) => ({ name: label(entry), start: Number(((starts[i] - Math.min(...starts)) / 1000).toFixed(3)), seconds: Number((entry.time / 1000).toFixed(3)) })),
  }
})
writeFileSync('src/phases.json', `${JSON.stringify(phases, null, 2)}\n`)
for (const { file, bytes, loadSeconds, requests } of phases) console.log(file, bytes, loadSeconds, requests.length)
