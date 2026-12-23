import { expect, test } from '@playwright/test'
import { watch } from './watch'

test('everything works without 3D', async ({ page }) => {
  const problems = watch(page)
  await page.goto('./')
  await expect(page.locator('html')).not.toHaveClass(/has-3d/)
  await expect(page.getByRole('row')).toHaveCount(32)
  await expect(page.getByRole('row', { name: /POST \/chatbot\/message/ })).toContainText('81.3')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.locator('.tip strong')).toHaveText(/^1\.\d\d s$/)
  await page.getByRole('button', { name: 'Give up' }).click()
  await expect(page.getByRole('status')).toContainText('You left at')
  expect(problems).toEqual([])
})

test('the page cannot send data anywhere', async ({ page }) => {
  await page.goto('./')
  const sent = await page.evaluate(() => fetch('./').then(() => 'sent', () => 'blocked'))
  expect(sent).toBe('blocked')
})

for (const width of [360, 768, 1920]) {
  test(`nothing scrolls sideways at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('./')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
}

test('without 3D, the wheel still moves one section at a time, and one use case at a time', async ({ page }) => {
  await page.setViewportSize({ width: 1382, height: 867 })
  await page.goto('./')
  // Looks at every frame, because two use cases at once would show for only a moment.
  await page.evaluate(() => {
    const look = (): void => {
      const shown = [...document.querySelectorAll('.case')].filter((panel) => getComputedStyle(panel).visibility === 'visible').length
      document.body.dataset.most = String(Math.max(Number(document.body.dataset.most ?? 0), shown))
      requestAnimationFrame(look)
    }
    look()
  })
  await page.getByRole('link', { name: 'Use cases' }).click()
  await page.waitForTimeout(1200)
  await page.mouse.move(800, 400)
  const seen: string[] = []
  for (let i = 0; i < 6; i++) {
    seen.push((await page.locator('.tabs [aria-selected=true]').textContent()) ?? '')
    await page.mouse.wheel(0, 120)
    await page.waitForTimeout(900)
  }
  expect(seen).toEqual(['Analyze the network', 'Find what to optimize', 'Compare every phase', 'Debug with your AI', 'Share a recording safely', 'Watch it in your build'])
  await expect(page.locator('body')).toHaveAttribute('data-most', '1')
  await expect(page.getByRole('heading', { name: 'See what each phase changed.' })).toBeInViewport()
})

test('a trackpad swipe with a long tail moves one section', async ({ page }) => {
  await page.setViewportSize({ width: 1382, height: 867 })
  await page.goto('./#ways')
  await page.waitForTimeout(700)
  const start = await page.locator('#ways').evaluate((section) => Math.round(section.getBoundingClientRect().top))
  expect(Math.abs(start)).toBeLessThan(80)
  await page.mouse.move(800, 400)
  for (let size = 60; size > 1; size *= 0.94) await page.mouse.wheel(0, size)
  await page.waitForTimeout(1300)
  expect(await page.locator('#privacy').evaluate((section) => Math.abs(Math.round(section.getBoundingClientRect().top)))).toBe(0)
})

for (const [width, height] of [[1280, 720], [1366, 650], [1920, 1080]] as const) {
  test(`every section fits a ${width} by ${height} window`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('./')
    const tall = await page.locator('[data-stop], .scenic').evaluateAll((sections) => sections.filter((section) => section.scrollHeight > innerHeight + 1).map((section) => section.closest('[id]')?.id))
    expect(tall).toEqual([])
  })
}

for (const [width, height] of [[1000, 700], [1280, 640], [1366, 650], [1382, 867], [1920, 1080]] as const) {
  test(`every use case fits a ${width} by ${height} window`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('./')
    await expect(page.locator('.case:visible')).toHaveCount(1)
    const cut = await page.locator('.case').evaluateAll((cases) => cases.filter((panel) => (panel.lastElementChild?.getBoundingClientRect().bottom ?? 0) > panel.getBoundingClientRect().bottom + 1).map((panel) => panel.id))
    expect(cut).toEqual([])
  })
}

test('use cases open with the keyboard', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('tab', { name: 'Analyze the network' }).focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('tab', { name: 'Find what to optimize' })).toBeFocused()
  await expect(page.getByRole('tabpanel')).toHaveCount(1)
  await expect(page.getByRole('tabpanel')).toContainText('Median Request')
})

test('phases and assistants can be chosen without 3D', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /^Split/ }).click()
  await expect(page.locator('#compare [data-phase-output]:visible')).toContainText('none of them is long')
  await page.getByRole('button', { name: 'Cursor' }).click()
  await expect(page.locator('#ai pre:visible')).toContainText('mcpServers')
  const configs = await page.locator('#ai [data-setup] pre').allTextContents()
  expect(configs.map((config) => Object.keys(JSON.parse(config) as object))).toEqual([['mcpServers'], ['mcp']])
})

for (const [width, height] of [[390, 844], [1280, 640], [1382, 867], [1920, 950]] as const) {
  test(`choosing an assistant moves nothing at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('./#ai')
    await page.waitForTimeout(700)
    const places = (): Promise<number[]> => page.evaluate(() => ['#ai h2', '#ai .choices', '#ai .note', '#ways'].map((part) => Math.round((document.querySelector(part)?.getBoundingClientRect().top ?? 0) + scrollY)))
    const before = await places()
    for (const name of ['Cursor', 'OpenCode', 'Claude Code']) {
      await page.locator('#ai .choices').getByRole('button', { name }).click()
      await expect(page.locator('#ai [data-setup]:visible')).toHaveCount(1)
      expect(await places(), name).toEqual(before)
    }
  })
}

test('phones list every use case', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await expect(page.locator('.case:visible')).toHaveCount(6)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test('every picture loads and every link on the page has a target', async ({ page }) => {
  await page.goto('./')
  for (const picture of await page.locator('img').all()) {
    await picture.evaluate((image: HTMLImageElement) => (image.loading = 'eager'))
    await expect(picture).not.toHaveJSProperty('naturalWidth', 0)
    await expect(picture).toHaveAttribute('alt', /.{20,}/)
  }
  const missing = await page.locator('a[href^="#"]').evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? '').filter((href) => !document.querySelector(href)))
  expect(missing).toEqual([])
})

for (const { path, title, words } of [
  { path: './docs/', title: 'Docs', words: 'claude mcp add analysor' },
  { path: './changelog/', title: 'Changelog', words: 'First npm release' },
]) {
  test(`the ${title} page works on its own`, async ({ page }) => {
    const problems = watch(page)
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
    await expect(page.locator('main')).toContainText(words)
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: title })).toHaveAttribute('aria-current', 'page')
    const missing = await page.locator('a[href^="#"]').evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? '').filter((href) => !document.getElementById(href.slice(1))))
    expect(missing).toEqual([])
    for (const width of [360, 1382]) {
      await page.setViewportSize({ width, height: 800 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    }
    await page.getByRole('link', { name: 'Analysor', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Find the request')
    expect(problems).toEqual([])
  })
}

test('links from the front page into the docs land on a real part', async ({ page }) => {
  await page.goto('./')
  const targets = await page.locator('a[href*="docs/#"]').evaluateAll((links) => links.map((link) => new URL((link as HTMLAnchorElement).href).hash.slice(1)))
  expect(targets.length).toBeGreaterThan(1)
  await page.goto('./docs/')
  for (const id of targets) await expect(page.locator(`[id="${id}"]`)).toHaveCount(1)
})

test('wide text fades at its edge and never shows a scrollbar', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 })
  for (const path of ['./', './docs/']) {
    await page.goto(path)
    await page.waitForTimeout(200)
    const wrong = await page.locator('pre, code, .wide').evaluateAll((elements) =>
      elements
        .filter((element) => element.scrollWidth > element.clientWidth + 1 && element.clientWidth > 0)
        .filter((element) => getComputedStyle(element).maskImage === 'none' || getComputedStyle(element).scrollbarWidth !== 'none')
        .map((element) => element.textContent?.slice(0, 40)),
    )
    expect(wrong).toEqual([])
  }
})

for (const width of [390, 820, 1382]) {
  test(`the docs index stays with the reader at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 })
    await page.goto('./docs/')
    const height = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
    const seen = new Set<string>()
    for (const share of [0, 0.25, 0.5, 0.75, 1]) {
      await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), height * share)
      await page.waitForTimeout(500)
      const place = width < 1000 ? page.locator('.contents-open') : page.locator('.contents a[aria-current]')
      await expect(place).toBeInViewport({ ratio: 1 })
      seen.add((await place.textContent()) ?? '')
    }
    expect(seen.size).toBe(5)
  })
}

test('the changelog can show one kind of change', async ({ page }) => {
  await page.goto('./changelog/')
  await page.getByRole('button', { name: /^Fixed/ }).click()
  await expect(page.locator('.changes[data-kind=added]:visible')).toHaveCount(0)
  await expect(page.locator('.changes[data-kind=fixed]:visible').first()).toBeVisible()
  await page.getByRole('button', { name: 'Everything' }).click()
  await expect(page.locator('.changes[data-kind=added]:visible').first()).toBeVisible()
})

test('a far link changes the view without racing past the sections between', async ({ page }) => {
  await page.setViewportSize({ width: 1382, height: 867 })
  await page.goto('./')
  await page.evaluate(() => {
    const places: number[] = []
    const look = (): void => {
      if (places.at(-1) !== scrollY) places.push(scrollY)
      document.body.dataset.places = String(places.length)
      requestAnimationFrame(look)
    }
    look()
  })
  await page.getByRole('link', { name: 'Install', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'One engine, four ways to run it.' })).toBeInViewport()
  await page.waitForTimeout(900)
  expect(Number(await page.locator('body').getAttribute('data-places'))).toBeLessThanOrEqual(2)
})

for (const [width, height] of [[390, 844], [1280, 640], [1382, 867]] as const) {
  test(`one question opens at a time and pushes nothing at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('./#start')
    const list = page.locator('.questions')
    await list.scrollIntoViewIfNeeded()
    await page.waitForTimeout(700)
    const places = (): Promise<number[]> => page.evaluate(() => ['.steps', '.questions', 'footer'].map((part) => Math.round((document.querySelector(part)?.getBoundingClientRect().top ?? 0) + scrollY)))
    const before = await places()
    for (const question of ['Does it upload my recording?', 'Which files can it open?']) {
      await page.getByText(question).click()
      await page.waitForTimeout(150)
      expect(await places()).toEqual(before)
      await expect(list.locator('details[open]')).toHaveCount(1)
      await expect(list.locator('details[open] summary')).toHaveText(question)
      expect(await places()).toEqual(before)
    }
    await page.getByText('Which files can it open?').click()
    await expect(list.locator('details[open]')).toHaveCount(0)
    expect(await places()).toEqual(before)
  })
}

test('every move to another page slides instead of flashing', async ({ page }) => {
  await page.addInitScript(() => {
    addEventListener('pagereveal', (event) => (sessionStorage.slides = `${sessionStorage.slides ?? ''}${event.viewTransition ? 'yes ' : 'no '}`))
  })
  await page.goto('./docs/')
  await page.waitForTimeout(500)
  await page.evaluate(() => sessionStorage.removeItem('slides'))
  for (const link of ['Changelog', 'Docs', 'Analysor', 'Docs', 'Compare', 'Changelog']) {
    await page.getByRole('link', { name: link, exact: true }).first().click()
    await page.waitForTimeout(900)
  }
  expect(await page.evaluate(() => String(sessionStorage.slides))).toBe('yes '.repeat(6))
})

for (const [width, height] of [[390, 844], [1382, 867]] as const) {
  test(`nothing jumps while the page loads at ${width} by ${height}`, async ({ page }) => {
    await page.addInitScript(() => {
      let shift = 0
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) shift += (entry as PerformanceEntry & { value: number }).value
        document.documentElement.dataset.shift = String(shift)
      }).observe({ type: 'layout-shift', buffered: true })
    })
    await page.setViewportSize({ width, height })
    await page.goto('./')
    await page.waitForTimeout(1500)
    expect(Number((await page.locator('html').getAttribute('data-shift')) ?? 0)).toBeLessThan(0.02)
  })
}

test('the page asks for its fonts and 3D code right away', async ({ page }) => {
  await page.goto('./')
  const early = await page.locator('link[rel=preload], link[rel=modulepreload]').evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href.split('/').at(-1)?.split('-')[0]))
  expect(early).toEqual(expect.arrayContaining(['archivo', 'jetbrains', 'bench', 'studio']))
})
