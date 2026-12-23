// Measures a build of this website: how fast it loads on a slow connection, and what drawing costs.
// Usage: npm run build && node scripts/measure.mjs [folder] [folder to compare with]
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { chromium } from '@playwright/test'

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' }
const SLOW_4G = { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 }
const GRAPHICS = ['--use-angle=gl', '--ignore-gpu-blocklist']

/** Compresses text the way GitHub Pages does. */
function serve(folder) {
  const server = createServer((request, response) => {
    let path = join(folder, decodeURIComponent(new URL(request.url, 'http://localhost').pathname))
    if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html')
    if (!existsSync(path)) return response.writeHead(404).end()
    const type = TYPES[extname(path)] ?? 'application/octet-stream'
    const text = /text|svg/.test(type)
    const body = text ? gzipSync(readFileSync(path)) : readFileSync(path)
    response.writeHead(200, { 'content-type': type, 'cache-control': 'max-age=600', ...(text && { 'content-encoding': 'gzip' }) }).end(body)
  })
  return new Promise((resolve) => server.listen(0, () => resolve({ url: `http://localhost:${server.address().port}/`, close: () => server.close() })))
}

/** Counts what each page asks of the graphics card, and every task that blocks it. */
function instrument() {
  window.seen = { calls: 0, triangles: 0, blocked: 0, longest: 0, lcp: 0, shift: 0 }
  const count = (name, vertices, copies) => {
    const original = WebGL2RenderingContext.prototype[name]
    WebGL2RenderingContext.prototype[name] = function (...args) {
      window.seen.calls += 1
      window.seen.triangles += (args[vertices] / 3) * (copies ? args[copies] : 1)
      return original.apply(this, args)
    }
  }
  count('drawElements', 1)
  count('drawArrays', 2)
  count('drawElementsInstanced', 1, 4)
  count('drawArraysInstanced', 2, 3)
  new PerformanceObserver((list) => {
    for (const { duration } of list.getEntries()) {
      window.seen.blocked += Math.max(duration - 50, 0)
      window.seen.longest = Math.max(window.seen.longest, duration)
    }
  }).observe({ type: 'longtask', buffered: true })
  new PerformanceObserver((list) => (window.seen.lcp = list.getEntries().at(-1).startTime)).observe({ type: 'largest-contentful-paint', buffered: true })
  new PerformanceObserver((list) => list.getEntries().forEach((entry) => !entry.hadRecentInput && (window.seen.shift += entry.value))).observe({ type: 'layout-shift', buffered: true })
}

const settled = (page) => page.waitForFunction(() => document.querySelector('.stage').dataset.settled === 'true', undefined, { timeout: 40_000 })
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

async function loadOnce(browser, url) {
  const page = await (await browser.newContext({ viewport: { width: 1382, height: 867 } })).newPage()
  const client = await page.context().newCDPSession(page)
  let bytes = 0
  client.on('Network.loadingFinished', ({ encodedDataLength }) => (bytes += encodedDataLength))
  await client.send('Network.enable')
  await client.send('Network.emulateNetworkConditions', SLOW_4G)
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.addInitScript(instrument)
  await page.goto(url)
  await page.waitForFunction(() => window.seen.calls > 0, undefined, { timeout: 40_000 })
  const live = await page.evaluate(() => performance.now())
  await settled(page)
  const seen = await page.evaluate(() => ({ ...window.seen, fcp: performance.getEntriesByName('first-contentful-paint')[0].startTime }))
  await page.context().close()
  return { 'First text (ms)': seen.fcp, 'Largest text (ms)': seen.lcp, '3D appears (ms)': live, 'Page blocked (ms)': seen.blocked, 'Longest task (ms)': seen.longest, 'Layout shift': seen.shift, 'Downloaded (KB)': bytes / 1024 }
}

/** Runs without the screen's frame limit, so the time is the work and not the waiting. */
async function drawOnce(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1382, height: 867 }, deviceScaleFactor: 2 })
  const page = await context.newPage()
  const client = await context.newCDPSession(page)
  await client.send('Performance.enable')
  await page.addInitScript(instrument)
  await page.goto(url)
  await page.waitForFunction(() => window.seen.calls > 0)
  await settled(page)
  const metric = async (name) => (await client.send('Performance.getMetrics')).metrics.find((entry) => entry.name === name).value * 1000
  const names = ['ScriptDuration', 'RecalcStyleDuration', 'LayoutDuration']
  const before = await Promise.all(names.map(metric))
  const move = await page.evaluate(async () => {
    const pixel = new Uint8Array(4)
    const gl = document.querySelector('.bench').getContext('webgl2')
    const end = document.querySelector('#ranking').offsetTop
    const { calls, triangles } = window.seen
    const FRAMES = 240
    const started = performance.now()
    for (let frame = 1; frame <= FRAMES; frame++) {
      scrollTo({ top: (end * frame) / FRAMES, behavior: 'instant' })
      await new Promise(requestAnimationFrame)
      // Waits for the graphics card, which would otherwise only queue the work.
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    }
    return { frame: (performance.now() - started) / FRAMES, calls: (window.seen.calls - calls) / FRAMES, triangles: (window.seen.triangles - triangles) / FRAMES }
  })
  const after = await Promise.all(names.map(metric))
  const began = Date.now()
  await settled(page)
  await page.evaluate(() => {
    const gl = document.querySelector('.bench').getContext('webgl2')
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  })
  const settle = Date.now() - began
  await context.close()
  const [script, style, layout] = after.map((value, index) => (value - before[index]) / 240)
  return { 'Frame while moving (ms)': move.frame, 'Script per frame (ms)': script, 'Style and layout per frame (ms)': style + layout, 'Draw calls per frame': move.calls, 'Triangles per frame': move.triangles, 'Until the picture is still (ms)': settle }
}

async function repeat(times, run) {
  const results = []
  for (let time = 0; time < times; time++) results.push(await run())
  return Object.fromEntries(Object.keys(results[0]).map((name) => [name, median(results.map((result) => result[name]))]))
}

const folders = process.argv.slice(2).length > 0 ? process.argv.slice(2) : ['dist']
const capped = await chromium.launch({ channel: 'chromium', args: GRAPHICS })
const free = await chromium.launch({ channel: 'chromium', args: [...GRAPHICS, '--disable-gpu-vsync', '--disable-frame-rate-limit'] })
const columns = {}
for (const folder of folders) {
  const site = await serve(folder)
  columns[folder.split('/').at(-1)] = { ...(await repeat(3, () => loadOnce(capped, site.url))), ...(await repeat(3, () => drawOnce(free, site.url))) }
  site.close()
}
await capped.close()
await free.close()
const [first = {}] = Object.values(columns)
console.table(Object.fromEntries(Object.keys(first).map((name) => [name, Object.fromEntries(Object.entries(columns).map(([folder, values]) => [folder, Number(values[name].toFixed(name === 'Layout shift' ? 3 : 1))]))])))
