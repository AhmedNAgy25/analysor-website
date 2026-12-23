// Draws the picture that chat apps and social sites show for a link, and the icon for a phone's home screen.
// Usage: node scripts/share.mjs, after scripts/posters.mjs if the opening scene changed
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'

const data = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`
const logo = readFileSync('public/favicon.svg', 'utf8')
const share = `<style>
  @font-face { font-family: Archivo; font-weight: 400 760; font-stretch: 100% 116%; src: url(${data('src/assets/fonts/archivo.woff2', 'font/woff2')}) }
  body { margin: 0; width: 1200px; height: 630px; overflow: hidden; color: #eef2f6; font-family: Archivo; background: url(${data('src/assets/opening-desktop.webp', 'image/webp')}) 0 100% / 1260px }
  .brand { position: absolute; top: 52px; left: 384px; display: flex; align-items: center; gap: 18px; font-size: 36px; font-weight: 700 }
  .brand svg { width: 52px; height: 52px }
  h1 { position: absolute; top: 128px; left: 384px; width: 780px; margin: 0; font-size: 58px; line-height: 1.06; font-weight: 760; font-stretch: 116%; letter-spacing: -0.02em }
  p { position: absolute; right: 48px; bottom: 34px; margin: 0; font-size: 29px; color: #b3bfcc }
</style><div class="brand">${logo}Analysor</div><h1>Find the request that's slowing you down.</h1><p>Free HAR file analyzer for web, CLI and AI</p>`

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.setContent(share)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'public/share.png' })
  await page.setViewportSize({ width: 180, height: 180 })
  // Phones round the corners themselves, so the icon fills its square.
  await page.setContent(`<style>body { margin: 0; background: #1f6feb } svg { display: block; width: 180px; height: 180px }</style>${logo}`)
  await page.screenshot({ path: 'public/touch-icon.png' })
} finally {
  await browser.close()
}
