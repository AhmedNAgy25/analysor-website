import { expect, test, type Page } from '@playwright/test'
import { watch } from './watch'

const scrollTo = (page: Page, selector: string): Promise<void> =>
  page.locator(selector).evaluate((section: HTMLElement) => {
    window.scrollTo({ top: section.offsetTop + 10, behavior: 'instant' })
  })

const top = async (page: Page, name: string): Promise<number> =>
  (await page.locator('.name', { hasText: name }).boundingBox())?.y ?? NaN

test('the scenes name every request, then put the slow one on top', async ({ page }) => {
  const problems = watch(page)
  await page.goto('./')
  await expect(page.locator('html')).toHaveClass(/has-3d/)
  await expect(page.locator('.stage .name')).toHaveCount(31)

  await scrollTo(page, '#timeline')
  await expect(page.locator('.pause').first()).toHaveCSS('opacity', '1')

  await scrollTo(page, '#reveal')
  await expect(page.locator('.name').first()).toHaveCSS('opacity', '1')
  expect(await top(page, 'POST /chatbot/message')).toBeGreaterThan(await top(page, 'POST /auth/login'))

  await scrollTo(page, '#ranking')
  await expect(page.locator('.score').first()).toHaveCSS('opacity', '1')
  expect(await top(page, 'POST /chatbot/message')).toBeLessThan(await top(page, 'POST /auth/login'))
  expect(problems).toEqual([])
})

test('a visitor can give up waiting', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('.stage .name')).toHaveCount(31)
  await page.getByRole('button', { name: 'Send' }).click()
  await page.getByRole('button', { name: 'Give up' }).click()
  await expect(page.getByRole('status')).toContainText('The answer came at 19.15 s.')
  await expect(page.locator('.tip strong')).toHaveText('19.15 s', { timeout: 15_000 })
})

test('reduced motion cuts between scenes instead of moving', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await expect(page.locator('.stage .name')).toHaveCount(31)
  const start = await page.locator('.tip').boundingBox()
  const next = await page.locator('#timeline').evaluate((section: HTMLElement) => section.offsetTop)
  await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), next * 0.4)
  await page.waitForTimeout(500)
  expect(await page.locator('.tip').boundingBox()).toEqual(start)
})

test('the slow label never touches the buttons', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('.stage .name')).toHaveCount(31)
  for (const width of [390, 760, 900, 1001, 1024, 1101, 1280, 1920]) {
    await page.setViewportSize({ width, height: 768 })
    const apart = async (): Promise<boolean> => {
      const [label, buttons] = await Promise.all([page.locator('.tip').boundingBox(), page.locator('.actions > :visible').last().boundingBox()])
      if (!label || !buttons) throw new Error('A label or button is missing')
      return label.x > buttons.x + buttons.width || label.y > buttons.y + buttons.height
    }
    await page.waitForTimeout(400)
    await expect.poll(apart, { message: `at ${width} px`, timeout: 15_000 }).toBe(true)
  }
})

test('blocks shrink with each phase', async ({ page }) => {
  const problems = watch(page)
  await page.goto('./')
  await scrollTo(page, '#compare')
  await expect(page.locator('#compare .scene')).toHaveClass(/live/)
  const engine = page.locator('#compare .file')
  await page.getByRole('button', { name: /^Before/ }).click()
  await expect(engine).toHaveText(/^3D engine 3\.\d\d s$/)
  await page.getByRole('button', { name: /^Split/ }).click()
  await expect(engine).toHaveText(/^3D engine 1\.\d\d s$/, { timeout: 20_000 })
  await expect(page.locator('#compare .saved')).toHaveText(/^2\.\d\d s faster$/)
  expect(problems).toEqual([])
})

test('the finish time stays clear of the header and the words on wide screens', async ({ page }) => {
  await page.goto('./')
  await scrollTo(page, '#compare')
  await expect(page.locator('#compare .scene')).toHaveClass(/live/, { timeout: 25_000 })
  const room = (): Promise<{ above: number; beside: number }> =>
    page.evaluate(() => {
      const box = (part: string): DOMRect => document.querySelector(part)?.getBoundingClientRect() ?? new DOMRect()
      return { above: box('#compare .finish').top - box('header').bottom, beside: box('#compare .finish').left - box('#compare .beside-scene').right }
    })
  for (const [width, height] of [[1280, 720], [1536, 730], [1920, 800], [1920, 950], [2560, 1300]] as const) {
    await page.setViewportSize({ width, height })
    await scrollTo(page, '#compare')
    await expect.poll(async () => (await room()).above, { message: `${width} by ${height}`, timeout: 15_000 }).toBeGreaterThan(8)
    expect((await room()).beside).toBeGreaterThan(8)
  }
})

test('an assistant asks and gets its answer', async ({ page }) => {
  const problems = watch(page)
  await page.goto('./')
  await scrollTo(page, '#ai')
  await expect(page.locator('#ai .scene')).toHaveClass(/live/, { timeout: 25_000 })
  // Every speaker is noted as it comes, because a slow computer can pass one between two looks.
  await page.locator('.bubble').evaluate((bubble: HTMLElement) => {
    const said: string[] = []
    new MutationObserver(() => {
      const kind = [bubble.dataset.ask, bubble.dataset.call, bubble.dataset.answer].findIndex((line) => bubble.textContent !== '' && line?.startsWith(bubble.textContent ?? ''))
      const name = ['question', 'tool', 'answer'][kind]
      if (name && said.at(-1) !== name) said.push(name)
      document.body.dataset.said = said.join(', ')
    }).observe(bubble, { childList: true, characterData: true, subtree: true })
  })
  await page.getByRole('button', { name: 'OpenCode' }).click()
  await expect(page.locator('body')).toHaveAttribute('data-said', /question, tool, answer$/, { timeout: 30_000 })
  await expect(page.locator('.bubble')).toContainText('19.15 s', { timeout: 15_000 })
  expect(problems).toEqual([])
})

test('asking again moves the red bar instead of jumping, and its time stays readable', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('.stage .name')).toHaveCount(31)
  await page.evaluate(() => {
    const time = document.querySelector('.tip strong')
    let last = Number.parseFloat(time?.textContent ?? '')
    let biggest = 0
    new MutationObserver(() => {
      const seconds = Number.parseFloat(time?.textContent ?? '')
      biggest = Math.max(biggest, last - seconds)
      last = seconds
      document.body.dataset.jump = String(biggest)
    }).observe(document.querySelector('.tip') ?? document.body, { childList: true, subtree: true })
  })
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('button', { name: 'Give up' })).toBeEnabled({ timeout: 20_000 })
  // Even when a slow computer drops frames, no single frame covers half of the way.
  expect(Number(await page.locator('body').getAttribute('data-jump'))).toBeLessThan(8)
  for (let look = 0; look < 6; look++) {
    const [time, others] = await Promise.all([page.locator('.tip').boundingBox(), page.locator('.others').boundingBox()])
    if (!time || !others) throw new Error('A label is missing')
    const apart = time.x > others.x + others.width || time.y > others.y + others.height || time.y + time.height < others.y || time.x + time.width < others.x
    expect(apart).toBe(true)
    await page.waitForTimeout(1500)
  }
})

test('moving the scene stays cheap to draw', async ({ page }) => {
  await page.addInitScript(() => {
    let calls = 0
    const gl = WebGL2RenderingContext.prototype
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'] as const) {
      const original: unknown = gl[name]
      Object.defineProperty(gl, name, {
        value(this: WebGL2RenderingContext, ...values: number[]) {
          // The other scenes draw once while the page is idle, and that is not part of moving this one.
          if (this.canvas instanceof HTMLCanvasElement && this.canvas.className === 'bench') calls += 1
          document.documentElement.dataset.calls = String(calls)
          if (typeof original === 'function') Reflect.apply(original, this, values)
        },
      })
    }
  })
  await page.goto('./')
  await expect(page.locator('.stage')).toHaveAttribute('data-settled', 'true', { timeout: 40_000 })
  const calls = async (): Promise<number> => Number(await page.locator('html').getAttribute('data-calls'))
  const before = await calls()
  await page.evaluate(async () => {
    for (let frame = 1; frame <= 10; frame++) {
      window.scrollTo({ top: frame * 60, behavior: 'instant' })
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
  })
  // The 31 blocks go to the graphics card together. One by one, they alone would take over 90 calls a frame.
  expect((await calls()) - before).toBeLessThan(10 * 30)
})

test('labels stay in place while the 3D scene takes over', async ({ page }) => {
  await page.addInitScript(() => {
    const places: string[] = []
    const look = (): void => {
      requestAnimationFrame(look)
      const tip = document.querySelector('.tip')
      const box = tip?.getBoundingClientRect()
      // Before the stylesheet arrives nothing has a place yet, and nothing is drawn.
      if (tip && box && getComputedStyle(tip).position === 'absolute') places.push(`${Math.round(box.right / 30)}`)
      if (places.length > 0) document.documentElement.dataset.places = [...new Set(places)].join(' ')
    }
    look()
  })
  await page.setViewportSize({ width: 1382, height: 867 })
  await page.goto('./')
  await expect(page.locator('.stage .name')).toHaveCount(31, { timeout: 20_000 })
  await page.waitForTimeout(500)
  const places = ((await page.locator('html').getAttribute('data-places')) ?? '').split(' ').map(Number)
  // In steps of 30 pixels. The corner of the window would be 5 or less.
  expect(Math.min(...places)).toBeGreaterThan(40)
})
