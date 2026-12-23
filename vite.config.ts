import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import { guides } from './build/guides.ts'
import { markdownCopies } from './build/markdown.ts'
import { headFor, llms, robots, SITE, sitemap } from './build/meta.ts'
import { terminalOutput } from './build/outputs.ts'
import { changelog, docs, guide, guideList, pageHeader } from './build/pages.ts'
import { phaseButtons, phaseResults } from './build/phases.ts'

interface Capture {
  requests: { request: string; start: number; seconds: number; score: number | null }[]
}

/**
 * Lets the browser slide between pages. It decides before a stylesheet is sure to have arrived,
 * so the rule sits in the page itself. The policy allows exactly the styles that were built, and no others.
 */
const PAGE_CHANGE = '@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}'
const hashOf = (style: string): string => `'sha256-${createHash('sha256').update(style).digest('base64')}'`

/** Blocks every connection the page could use to send a file away. Script stays in files, and so does all other style. */
const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  `style-src 'self' ${hashOf(PAGE_CHANGE)}`,
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ')

/** The drawn version of the capture: a real table, readable without 3D, scripts or sight. */
function requestRows(): string {
  const { requests } = JSON.parse(readFileSync('src/capture.json', 'utf8')) as Capture
  const longest = Math.max(...requests.map(({ seconds }) => seconds))
  return requests
    .map(({ request, seconds, score }) => {
      const slow = seconds === longest ? ' class="slow"' : ''
      const bar = `<svg viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect width="${((seconds / longest) * 100).toFixed(2)}" height="4" /></svg>`
      return `<tr${slow}><th scope="row">${request}</th><td class="bar">${bar}</td><td>${seconds.toFixed(2)} s</td><td>${score ?? 'Not ranked'}</td></tr>`
    })
    .join('\n')
}

/** The visit as a drawn timeline, for pages without 3D. */
function drawnTimeline(): string {
  const { requests } = JSON.parse(readFileSync('src/capture.json', 'utf8')) as Capture
  const longest = Math.max(...requests.map(({ seconds }) => seconds))
  const rows = requests.map(({ start, seconds }, row) => `<rect${seconds === longest ? ' class="slow"' : ''} x="${start}" y="${row * 1.4}" width="${Math.max(seconds, 0.3)}" height="1" />`)
  return `<svg viewBox="0 0 121 43" role="img" aria-label="31 requests on a timeline of 121 seconds, with long gaps between them">${rows.join('')}</svg>`
}

/** How long the visit was, and for how much of it nothing was loading. */
function visit(): { idle: number; seconds: number } {
  const { requests } = JSON.parse(readFileSync('src/capture.json', 'utf8')) as Capture
  let idle = 0
  let busyUntil = 0
  for (const { start, seconds } of requests) {
    idle += Math.max(start - busyUntil, 0)
    busyUntil = Math.max(busyUntil, start + seconds)
  }
  return { idle, seconds: busyUntil }
}

const logo = (name: string): string =>
  readFileSync(`src/assets/logos/${name}.svg`, 'utf8').replace('role="img"', `class="${name}" aria-hidden="true"`).replace(/<title>.*?<\/title>/, '')

function staticPage(): Plugin {
  let building = false
  return {
    name: 'static-page',
    configResolved(config) {
      building = config.command === 'build'
    },
    transformIndexHtml(html, { path }) {
      const folder = path.slice(1).replace(/index\.html$/, '')
      const [current = '', slug = ''] = folder.split('/')
      const page = html
        .replace('<!-- head -->', () => headFor(folder))
        .replace('<!-- header -->', pageHeader('../'.repeat(folder.split('/').length - 1) || './', current))
        .replace('<!-- docs -->', () => docs())
        .replace('<!-- guide -->', () => guide(slug))
        .replace(/<!-- guides:(\S+) -->/, (_, to: string) => guideList(to))
        .replace('<!-- changelog -->', () => changelog())
        .replace('<!-- timeline -->', drawnTimeline())
        .replace('<!-- idle -->', String(Math.round(visit().idle)))
        .replace('<!-- visit -->', String(Math.round(visit().seconds)))
        .replace('<!-- requests -->', requestRows())
        .replace('<!-- phases -->', phaseButtons())
        .replace('<!-- phase-results -->', phaseResults())
        .replace(/<!-- logo:(\w+) -->/g, (_, name: string) => logo(name))
        .replace(/<!-- output:(\w+)(?: ([\d,-]+))? -->/g, (_, name: string, ranges?: string) => terminalOutput(name, ranges))
      // The dev server injects inline styles and a socket, so only the built page carries the policy.
      const policy = building ? `\n    <meta http-equiv="Content-Security-Policy" content="${POLICY}" />` : ''
      const charset = '<meta charset="utf-8" />'
      return page.replace(charset, `${charset}${policy}\n    <style>${PAGE_CHANGE}</style>`)
    },
  }
}

/** Shown for addresses that do not exist, at any depth, so it brings its own style and uses full links. */
const missingPage = (): string => {
  const style = 'body{margin:12vh auto;padding:0 20px;max-width:34em;background:rgb(13 17 23);color:rgb(238 242 246);font:18px/1.5 system-ui,sans-serif}a{color:inherit}'
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${hashOf(style)}" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>Page not found | Analysor</title>
    <style>${style}</style>
  </head>
  <body>
    <h1>This page does not exist.</h1>
    <p>Go to the <a href="${SITE}">front page</a>, the <a href="${SITE}guides/">guides</a> or the <a href="${SITE}docs/">docs</a>.</p>
  </body>
</html>
`
}

/** Files that no page links to: for search engines, assistants and wrong addresses. */
function extraFiles(): Plugin {
  return {
    name: 'extra-files',
    apply: 'build',
    generateBundle() {
      const files = {
        'sitemap.xml': sitemap(),
        'robots.txt': robots(),
        'llms.txt': llms(),
        '404.html': missingPage(),
        ...markdownCopies(),
      }
      for (const [fileName, source] of Object.entries(files)) this.emitFile({ type: 'asset', fileName, source })
    },
  }
}

/** The 3D code is asked for with the page itself. Otherwise the browser only learns about it once the first script has run. */
function earlyScene(): Plugin {
  return {
    name: 'early-scene',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle, path }) {
        if (!bundle || path !== '/index.html') return []
        const chunks = Object.values(bundle).filter((file) => file.type === 'chunk')
        const scene = chunks.find(({ facadeModuleId }) => facadeModuleId?.endsWith('/src/bench/bench.ts'))
        return [scene?.fileName, ...(scene?.imports ?? [])]
          .filter((file) => file !== undefined && !html.includes(file))
          .map((file) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, fetchpriority: 'low', href: `./${file}` }, injectTo: 'head' as const }))
      },
    },
  }
}

/** Only for `scripts/record-phases.mjs`, which also records the site as it was with its styles in a file. */
const LINKED_STYLES = process.env.SITE_STYLES === 'linked'

/** Puts the styles in the page. Fetching them separately would keep every first visitor waiting for one more trip to the server. */
function stylesInPage(): Plugin {
  return {
    name: 'styles-in-page',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        const link = /\s*<link rel="stylesheet"[^>]*href="((?:\.+\/)+)(assets\/[^"]+\.css)">/.exec(html)
        const [tag, root = '', file = ''] = link ?? []
        const sheet = bundle?.[file]
        if (LINKED_STYLES || !tag || sheet?.type !== 'asset') return html
        // Paths in the file were relative to its own folder.
        const styles = String(sheet.source).replace(/url\((["']?)\.\//g, `url($1${root}assets/`)
        return html.replace(tag, () => `\n    <style>${styles}</style>`).replace("style-src 'self'", () => `style-src 'self' ${hashOf(styles)}`)
      },
    },
  }
}

/** Only for `scripts/record-phases.mjs`, which records what putting all code in one file does to loading. */
const ONE_BUNDLE = process.env.SITE_BUNDLE === 'one'

export default defineConfig({
  // Relative, so the same build works under /analysor-website/ and on a custom domain.
  base: './',
  plugins: [staticPage(), earlyScene(), stylesInPage(), extraFiles()],
  build: {
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
    rolldownOptions: ONE_BUNDLE
      ? { input: { index: 'index.html' }, output: { codeSplitting: false } }
      : { input: ['', 'docs/', 'changelog/', 'guides/', ...guides().map(({ slug }) => `guides/${slug}/`)].map((folder) => `${folder}index.html`) },
  },
})
