import { latestRelease } from './pages.ts'
import { guides, type Guide } from './guides.ts'

/** The full address of the published site, with a slash at the end. The publishing workflow passes the real one. */
export const SITE = `${(process.env.SITE_URL || 'https://ahmednagy25.github.io/analysor-website').replace(/\/+$/, '')}/`
const PRODUCT = 'https://github.com/AhmedNAgy25/analysor'
const PACKAGE = 'https://www.npmjs.com/package/analysor'
const SUMMARY = 'Analysor is a free, open source HAR file analyzer. It ranks the requests in a recording by what to fix first, compares recordings, and finds exposed credentials. It runs on your machine as a web UI, a command line tool and an MCP server for AI assistants.'

export interface Page {
  /** Relative to the site, such as `docs/`. The front page is empty. */
  path: string
  /** What a search result and a browser tab show. */
  title: string
  description: string
  /** Where the same text is available as Markdown. */
  markdown?: string
  updated?: string
  guide?: Guide
}

export function pages(): Page[] {
  return [
    { path: '', title: 'HAR file analyzer for web, CLI and AI | Analysor', description: 'Open a HAR file and see which requests to fix first. Compare recordings, find exposed tokens and connect your AI assistant. Free, open source, runs on your machine.' },
    { path: 'guides/', title: 'HAR file guides | Analysor', description: 'Find slow requests, compare two HAR files, remove tokens before sharing, and connect an AI assistant. Each guide uses real recordings.' },
    ...guides().map((guide): Page => ({ path: `guides/${guide.slug}/`, title: `${guide.title} | Analysor`, description: guide.description, markdown: `guides/${guide.slug}.md`, updated: guide.updated, guide })),
    { path: 'docs/', title: 'Docs: commands, web UI and MCP tools | Analysor', description: 'How to install Analysor, read a HAR file in the web UI or terminal, and connect Claude Code, Cursor or OpenCode over MCP.', markdown: 'docs.md' },
    { path: 'changelog/', title: 'Changelog | Analysor', description: 'What was added, changed and fixed in each version of Analysor, the open source HAR file analyzer.', markdown: 'changelog.md', updated: latestRelease().date },
  ]
}

const attribute = (text: string): string => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

const website = { '@type': 'WebSite', '@id': `${SITE}#website`, name: 'Analysor', url: SITE, inLanguage: 'en' }

const software = () => ({
  '@type': 'SoftwareApplication',
  '@id': `${SITE}#software`,
  name: 'Analysor',
  alternateName: 'Analysor HAR file analyzer',
  description: SUMMARY,
  url: SITE,
  image: `${SITE}share.png`,
  applicationCategory: 'DeveloperApplication',
  softwareRequirements: 'Node.js 20 or newer',
  softwareVersion: latestRelease().version,
  license: 'https://opensource.org/license/mit',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
  downloadUrl: PACKAGE,
  sameAs: [PRODUCT, PACKAGE],
})

const crumbs = (steps: readonly (readonly [string, string])[]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: steps.map(([name, path], index) => ({ '@type': 'ListItem', position: index + 1, name, item: SITE + path })),
})

/** Says in a machine's words what the page already says in ours. Nothing here is missing from the page itself. */
function graph({ path, title, description, updated, guide }: Page): object[] {
  if (path === '') return [website, software()]
  const name = guide?.title ?? title.split(/[:|]/)[0]?.trim() ?? title
  const trail = crumbs([['Analysor', ''], ...(guide ? [['Guides', 'guides/'] as const] : []), [name, path]])
  if (!guide) return [trail]
  return [
    { '@type': 'TechArticle', headline: guide.title, description, url: SITE + path, image: `${SITE}share.png`, dateModified: updated, inLanguage: 'en', about: { '@id': `${SITE}#software` }, isPartOf: website, author: { '@type': 'Organization', name: 'Analysor', url: SITE } },
    trail,
  ]
}

/** Everything a search engine, a chat app or an assistant reads before the page itself. */
export function headFor(path: string): string {
  const page = pages().find((candidate) => candidate.path === path)
  if (!page) throw new Error(`Describe ${path} in build/meta.ts`)
  const { title, description, markdown, guide } = page
  const property = (name: string, content: string): string => `<meta property="${name}" content="${attribute(content)}" />`
  return [
    `<title>${attribute(title)}</title>`,
    `<meta name="description" content="${attribute(description)}" />`,
    `<link rel="canonical" href="${SITE}${path}" />`,
    markdown && `<link rel="alternate" type="text/markdown" href="${SITE}${markdown}" />`,
    property('og:type', guide ? 'article' : 'website'),
    property('og:site_name', 'Analysor'),
    property('og:title', title.replace(' | Analysor', '')),
    property('og:description', description),
    property('og:url', SITE + path),
    property('og:image', `${SITE}share.png`),
    property('og:image:width', '1200'),
    property('og:image:height', '630'),
    property('og:image:alt', 'Thirty-one requests drawn as blocks. One red block is far longer than the rest.'),
    '<meta name="twitter:card" content="summary_large_image" />',
    '<meta name="robots" content="max-image-preview:large" />',
    `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph(page) }).replace(/</g, '\\u003c')}</script>`,
  ]
    .filter(Boolean)
    .join('\n    ')
}

export function sitemap(): string {
  const entries = pages().map(({ path, updated }) => `  <url><loc>${SITE}${path}</loc>${updated ? `<lastmod>${updated}</lastmod>` : ''}</url>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`
}

/** Search engines read this only at the top of a domain, so on github.io it waits for a domain of our own. */
export const robots = (): string => `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`

/** A short index for coding assistants. Google does not use it. */
export function llms(): string {
  const link = (name: string, path: string, about: string): string => `- [${name}](${SITE}${path}): ${about}`
  return `# Analysor

> ${SUMMARY}

Run it with \`npx analysor view --open\`. It needs Node.js 20 or newer. The source is at ${PRODUCT} and the package at ${PACKAGE}.

## Guides

${guides().map(({ title, slug, description }) => link(title, `guides/${slug}.md`, description)).join('\n')}

## Reference

${link('Docs', 'docs.md', 'Commands, web UI, MCP setup and the 11 tools')}
${link('Changelog', 'changelog.md', 'What changed in each version')}
`
}
