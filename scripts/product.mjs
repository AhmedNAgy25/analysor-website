// Takes the product screenshots and runs the commands shown in the use cases.
// Usage: node scripts/product.mjs <path to an analysor checkout that has been built>
import { chromium } from '@playwright/test'
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const app = resolve(process.argv[2] ?? '../analysor')
const program = join(app, 'dist-node/analysor.js')
const work = mkdtempSync(join(tmpdir(), 'analysor-site-'))
const PORT = 5193

/** The sample with obviously fake credentials added, so the scan has something to find. */
function withFakeSecrets(har) {
  const { entries } = har.log
  entries[1].request.headers.push({ name: 'authorization', value: 'Bearer fake-token-for-this-example-0001' })
  entries[14].request.headers.push({ name: 'cookie', value: 'session_id=fake-session-for-this-example' })
  entries[14].request.cookies.push({ name: 'session_id', value: 'fake-session-for-this-example' })
  const url = new URL(entries[23].request.url)
  url.searchParams.set('api_key', 'fake-key-for-this-example-0002')
  entries[23].request.url = url.href
  entries[23].request.queryString.push({ name: 'api_key', value: 'fake-key-for-this-example-0002' })
  return har
}

/** Made-up tokens in the places that Chrome's default export does not clean. */
function withLeftovers(har) {
  const { entries } = har.log
  const url = new URL(entries[1].request.url)
  url.searchParams.set('access_token', 'fake-access-token-for-this-example')
  entries[1].request.url = url.href
  entries[1].request.queryString.push({ name: 'access_token', value: 'fake-access-token-for-this-example' })
  entries[5].request.headers.push({ name: 'x-api-key', value: 'fake-key-for-this-example-0003' })
  entries[2].response.content = { size: 60, mimeType: 'application/json', text: JSON.stringify({ refresh_token: 'fake-refresh-token-for-this-example' }) }
  return har
}

const sample = join(app, 'public/sample.har')
copyFileSync(sample, join(work, 'slow-chat.har'))
copyFileSync('captures/start.har', join(work, 'before.har'))
copyFileSync('captures/early.har', join(work, 'after.har'))
writeFileSync(join(work, 'to-share.har'), JSON.stringify(withFakeSecrets(JSON.parse(readFileSync(sample, 'utf8')))))

const run = (...args) => execFileSync('node', [program, ...args], { cwd: work, encoding: 'utf8' })
writeFileSync('src/outputs/summary.txt', run('summary', 'slow-chat.har'))
writeFileSync('src/outputs/slow.txt', run('roi', 'slow-chat.har', '--top', '3'))
writeFileSync('src/outputs/share.txt', run('scan', 'to-share.har'))
writeFileSync(join(work, 'chrome-export.har'), JSON.stringify(withLeftovers(JSON.parse(readFileSync(sample, 'utf8')))))
writeFileSync('src/outputs/leftovers.txt', run('scan', 'chrome-export.har'))
writeFileSync('src/outputs/compare.txt', run('diff', 'before.har', 'after.har'))
const [worst] = JSON.parse(run('roi', 'slow-chat.har', '--top', '1', '--json')).topRoiTargets
const pick = (...keys) => JSON.stringify(Object.fromEntries(keys.map((key) => [key, worst[key]])), null, 2)
writeFileSync('src/outputs/agent.txt', pick('method', 'url', 'durationMs', 'ttfbMs', 'roiScore', 'category', 'recommendation'))
writeFileSync('src/outputs/build.txt', pick('url', 'durationMs', 'roiScore'))

const server = spawn('node', [program, 'view', '--port', String(PORT)], { cwd: work, stdio: 'ignore' })
const browser = await chromium.launch()
try {
  for (let i = 0; i < 50 && !(await fetch(`http://localhost:${PORT}/api/health`).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 100))

  const DESKTOP = { width: 1280, height: 760 }
  const PHONE = { width: 560, height: 520 }
  const open = async (viewport, ...files) => {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2, colorScheme: 'dark' })
    const page = await context.newPage()
    await page.goto(`http://localhost:${PORT}/`)
    await page.getByRole('button', { name: /get started/i }).click()
    for (const file of files) {
      await page.setInputFiles('input[type=file]', join(work, file))
      await page.waitForTimeout(700)
    }
    await page.waitForTimeout(5000) // The "Loaded" message has to fade first.
    return page
  }
  /** Desktop pictures are also saved at half the size, for screens that would only shrink the large one. */
  const save = async (page, name, clip) => {
    const png = await page.screenshot(clip ? { clip } : {})
    const sizes = name.startsWith('app-') ? { '': 1, '-half': 0.5 } : { '': 1 }
    for (const [suffix, scale] of Object.entries(sizes)) {
      const webp = await page.evaluate(async ([bytes, scale]) => {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]))
        const canvas = new OffscreenCanvas(image.width * scale, image.height * scale)
        const context = canvas.getContext('2d')
        context.imageSmoothingQuality = 'high'
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        return [...new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.8 })).arrayBuffer())]
      }, [[...png], scale])
      writeFileSync(`src/assets/${name}${suffix}.webp`, new Uint8Array(webp))
      console.log(name + suffix, Math.round(webp.length / 1024), 'KB')
    }
  }

  await Promise.all([
    (async () => {
      const page = await open(DESKTOP, 'slow-chat.har')
      await page.click('nav >> text=Requests')
      await page.getByRole('button', { name: /High ROI/ }).first().click()
      await page.waitForTimeout(400)
      await save(page, 'app-ranking')
      await page.locator('[data-index="0"]').click()
      await page.waitForTimeout(500)
      await save(page, 'app-request', { x: 0, y: 252, width: 1280, height: 440 })
      // Taller, so the slow request near the end of the timeline is in the picture.
      await page.setViewportSize({ width: 1280, height: 925 })
      await page.click('nav >> text=Waterfall')
      await page.waitForTimeout(400)
      await save(page, 'app-waterfall')
    })(),
    (async () => {
      const page = await open(PHONE, 'slow-chat.har')
      await page.click('nav >> text=Requests')
      await page.getByRole('button', { name: /High ROI/ }).first().click()
      await page.waitForTimeout(400)
      const list = await page.locator('[data-index="0"]').boundingBox()
      await page.setViewportSize({ width: PHONE.width, height: Math.round(list.y) + 420 })
      await page.waitForTimeout(400)
      const clip = { x: 0, y: list.y, width: PHONE.width, height: 390 }
      await save(page, 'phone-ranking', clip)
      await page.locator('[data-index="0"]').click()
      await page.waitForTimeout(500)
      await save(page, 'phone-request', clip)
      await page.setViewportSize({ width: PHONE.width, height: 960 })
      await page.click('nav >> text=Waterfall')
      await page.waitForTimeout(400)
      await save(page, 'phone-waterfall')
    })(),
    (async () => {
      const page = await open(PHONE, 'before.har', 'after.har')
      await page.click('nav >> text=Diff')
      await page.waitForTimeout(500)
      await save(page, 'phone-compare')
    })(),
    (async () => {
      const page = await open(DESKTOP, 'before.har', 'after.har')
      await page.click('nav >> text=Diff')
      await page.waitForTimeout(500)
      await save(page, 'app-compare', { x: 0, y: 76, width: 1280, height: 340 })
    })(),
    (async () => {
      const page = await open(DESKTOP, 'to-share.har')
      await page.getByRole('button', { name: /^Redact/ }).first().click()
      await page.waitForTimeout(600)
      const { x, y, width, height } = await page.getByRole('dialog').locator('> div').first().boundingBox()
      await save(page, 'app-secrets', { x, y, width, height })
    })(),
  ])
} finally {
  await browser.close()
  server.kill()
  rmSync(work, { recursive: true, force: true })
}
