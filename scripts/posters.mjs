// Renders the pictures shown before the 3D scene loads, and instead of it where 3D is unavailable.
// Usage: npm run build && node scripts/posters.mjs && npm run build
import { chromium } from '@playwright/test'
import { preview } from 'vite'

const views = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } }
const server = await preview({ preview: { port: 5181, strictPort: true } })
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=gl', '--ignore-gpu-blocklist'] })
try {
  for (const [name, viewport] of Object.entries(views)) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 2 })
    await page.goto('http://localhost:5181/')
    await page.waitForSelector('.stage[data-settled]', { timeout: 60_000 })
    await page.evaluate(() => {
      const hidden = new CSSStyleSheet()
      hidden.replaceSync('.labels, header, section { visibility: hidden } .stage::after { display: none }')
      document.adoptedStyleSheets.push(hidden)
    })
    const png = await page.locator('.stage').screenshot()
    const webp = await page.evaluate(async (bytes) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]))
      const canvas = new OffscreenCanvas(image.width, image.height)
      canvas.getContext('2d').drawImage(image, 0, 0)
      return [...new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 })).arrayBuffer())]
    }, [...png])
    const { writeFileSync } = await import('node:fs')
    writeFileSync(`src/assets/opening-${name}.webp`, new Uint8Array(webp))
    console.log(name, Math.round(webp.length / 1024), 'KB')
    await page.close()
  }
} finally {
  await browser.close()
  server.httpServer.close()
}
