import { readFileSync } from 'node:fs'
import { Marked, type Tokens } from 'marked'
import { guides } from './guides.ts'
import { escapeHtml } from './html.ts'
import { terminalOutput } from './outputs.ts'

const idOf = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^\w\s.-]/g, '')
    .trim()
    .replace(/[\s.]+/g, '-')

const marked = new Marked({
  renderer: {
    heading({ depth, text }: Tokens.Heading) {
      return `<h${depth} id="${idOf(text)}">${text}</h${depth}>\n`
    },
    code({ text, lang }: Tokens.Code) {
      // Real output of the product, named by its file and lines. Nobody needs to copy that.
      const [name = '', ranges] = text.split(' ')
      if (lang === 'output') return `<div class="terminal"><pre tabindex="0">${terminalOutput(name, ranges)}</pre></div>\n`
      const copy = escapeHtml(text).replace(/"/g, '&quot;')
      return `<div class="terminal"><pre tabindex="0">${escapeHtml(text)}</pre><button type="button" data-copy="${copy}">Copy</button></div>\n`
    },
  },
})

const read = (name: string): string => readFileSync(`content/${name}.md`, 'utf8')

const toHtml = (markdown: string): string =>
  marked.parse(markdown, { async: false }).replaceAll('<table>', '<div class="wide"><table>').replaceAll('</table>', '</table></div>')

/** Every heading, with the smaller ones under the part they belong to. */
const contentsOf = (markdown: string): string =>
  [...markdown.replace(/^```[\s\S]*?^```/gm, '').matchAll(/^(##|###) (.+)$/gm)].map(([, level, text = '']) => `<a${level === '###' ? ' class="sub"' : ''} href="#${idOf(text)}">${text}</a>`).join('\n')

interface Release {
  version: string
  /** Empty for changes that are not released yet. */
  date: string
  groups: { kind: string; items: string[] }[]
}

/** The index beside a long page. On small screens it opens from a bar. */
const shelf = (markdown: string, content: string): string => `<div class="shelf">
      <nav class="contents" aria-label="On this page">
        <button class="contents-open" type="button" aria-expanded="false">On this page</button>
        <div class="contents-list">
${contentsOf(markdown)}
        </div>
      </nav>
      <main id="content">
${content}
      </main>
    </div>`

export const docs = (): string =>
  shelf(read('docs'), `<h1>Docs</h1>
        <p class="lead">Everything you need to go from a slow page to the request behind it.</p>
        <div class="prose">
${toHtml(read('docs'))}
        </div>`)

/** Links to every guide but the one being read. `folder` is the way to the guides from the page. */
export const guideList = (folder: string, except = ''): string =>
  `<ul class="guides">${guides()
    .filter(({ slug }) => slug !== except)
    .map(({ slug, title, card }) => `<li><a href="${folder}${slug}/">${title}</a><p>${card}</p></li>`)
    .join('\n')}</ul>`

export function guide(slug: string): string {
  const found = guides().find((candidate) => candidate.slug === slug)
  if (!found) throw new Error(`There is no guide called ${slug}`)
  return shelf(found.markdown, `<p class="trail"><a href="../">Guides</a></p>
        <h1>${found.title}</h1>
        <p class="note">Updated <time datetime="${found.updated}">${readableDate(found.updated)}</time></p>
        <div class="prose">
${toHtml(found.markdown)}
        </div>
        <section class="more">
          <h2>More guides</h2>
          ${guideList('../', slug)}
        </section>`)
}

/** Reads a changelog in the Keep a Changelog layout. */
function readReleases(): Release[] {
  return read('changelog')
    .split(/^## /m)
    .slice(1)
    .map((part) => {
      const [, version = '', date = ''] = /^\[(.+?)\](?: - (\d{4}-\d{2}-\d{2}))?/.exec(part) ?? []
      const groups = part.split(/^### /m).slice(1).map((group) => {
        const [kind = '', ...lines] = group.split('\n')
        const items = lines.filter((line) => line.startsWith('- ')).map((line) => marked.parseInline(line.slice(2), { async: false }))
        return { kind: kind.trim(), items }
      })
      return { version, date, groups }
    })
}

const readableDate = (date: string): string => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** One small block for every change, in the colour of its kind. */
const changeBlocks = (groups: Release['groups']): string => groups.flatMap(({ kind, items }) => items.map(() => `<i class="${kind.toLowerCase()}"></i>`)).join('')

function releaseSection({ version, date, groups }: Release, latest: boolean): string {
  const count = groups.reduce((sum, { items }) => sum + items.length, 0)
  const install = `npm install -g analysor@${version}`
  const details = date
    ? `<p><time datetime="${date}">${readableDate(date)}</time>${latest ? ' <span class="latest">Latest</span>' : ''}</p>
          <button type="button" data-copy="${install}">Copy install command</button>`
    : '<p>Finished, and part of the next version.</p>'
  const body = groups
    .map(({ kind, items }) => `<section class="changes" data-kind="${kind.toLowerCase()}"><h3>${kind}</h3><ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul></section>`)
    .join('\n')
  return `<article class="release" id="${date ? `v${idOf(version)}` : 'next'}">
        <div class="release-head">
          <h2>${date ? version : 'Next'}</h2>
          ${details}
          <div class="blocks" role="img" aria-label="${count} ${count === 1 ? 'change' : 'changes'}">${changeBlocks(groups)}</div>
        </div>
        <div class="release-body">${body}</div>
      </article>`
}

export function latestRelease(): { version: string; date: string } {
  const latest = readReleases().find(({ date }) => date !== '')
  if (!latest) throw new Error('The changelog has no released version')
  return latest
}

/** The buttons that show one kind of change, and every version from new to old. */
export function changelog(): string {
  const releases = readReleases().filter(({ groups }) => groups.length > 0)
  const latest = latestRelease().version
  const kinds = [...new Set(releases.flatMap(({ groups }) => groups.map(({ kind }) => kind)))]
  const total = (kind: string): number => releases.flatMap(({ groups }) => groups).reduce((sum, group) => sum + (group.kind === kind ? group.items.length : 0), 0)
  const filters = kinds.map((kind) => `<button type="button" aria-pressed="false" data-filter="${kind.toLowerCase()}"><i class="${kind.toLowerCase()}"></i>${kind} <span>${total(kind)}</span></button>`)
  return `<div class="filters" role="group" aria-label="Kind of change"><button type="button" aria-pressed="true" data-filter="">Everything</button>${filters.join('')}</div>
      ${releases.map((release) => releaseSection(release, release.version === latest)).join('\n')}`
}

/** The same header everywhere. `home` is the way back to the front page. */
export const pageHeader = (home: string, current: string): string => {
  const link = (href: string, text: string, keep = false): string => `<a${keep ? ' class="keep"' : ''} href="${href}"${text.toLowerCase() === current ? ' aria-current="page"' : ''}>${text}</a>`
  return `<header>
      <a class="brand" href="${home}">
        <svg viewBox="0 0 32 32" aria-hidden="true"><rect class="tile" width="32" height="32" rx="7" /><rect x="6" y="8" width="20" height="4" rx="1.5" /><rect x="10" y="14" width="12" height="4" rx="1.5" opacity=".75" /><rect x="14" y="20" width="12" height="4" rx="1.5" opacity=".5" /></svg>
        Analysor
      </a>
      <nav aria-label="Main">
        ${link(`${home === './' ? '' : home}#uses`, 'Use cases')}
        ${link(`${home === './' ? '' : home}#compare`, 'Compare')}
        ${link(`${home === './' ? '' : home}#ai`, 'AI assistants')}
        ${link(`${home === './' ? '' : home}#ways`, 'Install')}
        ${link(`${home}guides/`, 'Guides')}
        ${link(`${home}docs/`, 'Docs', true)}
        ${link(`${home}changelog/`, 'Changelog')}
        ${link('https://github.com/AhmedNAgy25/analysor', 'GitHub', true)}
      </nav>
    </header>`
}
