import { expect, test } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { watch } from './watch'

const read = (file: string): string => readFileSync(`dist/${file}`, 'utf8')
const all = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].map((match) => match[1] ?? '')
const addresses = all(read('sitemap.xml'), /<loc>([^<]+)<\/loc>/g)
const site = addresses[0] ?? ''
const paths = addresses.map((address) => address.slice(site.length))
const fileOf = (path: string): string => (path === '' || path.endsWith('/') ? `${path}index.html` : path)

test('every page describes itself to search engines and link previews', () => {
  const titles = new Set<string>()
  const descriptions = new Set<string>()
  for (const path of paths) {
    const html = read(fileOf(path))
    const one = (pattern: RegExp): string => {
      const found = all(html, pattern)
      expect(found, `${path} ${pattern}`).toHaveLength(1)
      return found[0] ?? ''
    }
    const title = one(/<title>([^<]+)<\/title>/g)
    const description = one(/<meta name="description" content="([^"]+)"/g)
    expect(title.length, title).toBeLessThanOrEqual(70)
    expect(description.length, description).toBeGreaterThan(70)
    expect(description.length, description).toBeLessThanOrEqual(170)
    expect(one(/<link rel="canonical" href="([^"]+)"/g)).toBe(site + path)
    expect(existsSync(`dist/${one(/property="og:image" content="([^"]+)"/g).slice(site.length)}`)).toBe(true)
    one(/<h1[^>]*>([\s\S]+?)<\/h1>/g)
    expect(html, `${path} loads its styles separately`).not.toContain('rel="stylesheet"')
    titles.add(title)
    descriptions.add(description)
  }
  expect([titles.size, descriptions.size]).toEqual([paths.length, paths.length])
})

test('structured data says only what the page says', () => {
  for (const path of paths) {
    const html = read(fileOf(path))
    const [json = ''] = all(html, /<script type="application\/ld\+json">([\s\S]+?)<\/script>/g)
    const data: unknown = JSON.parse(json)
    expect(data).toHaveProperty('@graph')
    expect(json).not.toMatch(/rating|review/i)
    for (const headline of all(json, /"headline":"([^"]+)"/g)) expect(html).toContain(`<h1>${headline}</h1>`)
  }
})

test('every link between pages leads somewhere', () => {
  const missing: string[] = []
  const check = (from: string, link: string): void => {
    const target = new URL(link, site + from)
    if (!target.href.startsWith(site)) return
    const file = fileOf(target.href.slice(site.length).replace(/#.*/, ''))
    const found = existsSync(`dist/${file}`) && (!target.hash || read(file).includes(`id="${target.hash.slice(1)}"`))
    if (!found) missing.push(`${from} to ${link}`)
  }
  for (const path of [...paths, '404.html']) for (const link of all(read(fileOf(path)), /<a [^>]*href="([^"]+)"/g)) check(path, link)
  const copies = all(read('llms.txt'), /\]\(([^)]+\.md)\)/g).map((address) => address.slice(site.length))
  expect(copies.length).toBeGreaterThan(5)
  for (const file of ['llms.txt', ...copies]) for (const link of all(read(file), /\]\((\S+?)\)/g)) check(file, link)
  expect(missing).toEqual([])
})

for (const path of paths.filter((candidate) => candidate.startsWith('guides/'))) {
  test(`${path} works on its own`, async ({ page }) => {
    const problems = watch(page)
    await page.goto(`./${path}`)
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Guides' })).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('main')).not.toContainText('```')
    for (const width of [360, 1382]) {
      await page.setViewportSize({ width, height: 800 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    }
    expect(problems).toEqual([])
  })
}
