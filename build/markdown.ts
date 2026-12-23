import { readFileSync } from 'node:fs'
import { guides } from './guides.ts'
import { SITE } from './meta.ts'
import { plainOutput } from './outputs.ts'

/** Puts the real output in place of its name, and makes links work from anywhere. */
const copyOf = (markdown: string, page: string): string =>
  markdown
    .replace(/^```output\n(\S+)(?: (\S+))?\n```$/gm, (_, name: string, ranges?: string) => `\`\`\`\n${plainOutput(name, ranges)}\n\`\`\``)
    .replace(/\]\(((?:\.\.?\/|#)[^)]*)\)/g, (_, link: string) => `](${new URL(link, SITE + page).href})`)

/** The long pages as Markdown, which assistants read with less effort than HTML. */
export const markdownCopies = (): Record<string, string> => ({
  'docs.md': `# Analysor docs\n\n${copyOf(readFileSync('content/docs.md', 'utf8'), 'docs/')}`,
  'changelog.md': `# Analysor changelog\n\n${copyOf(readFileSync('content/changelog.md', 'utf8'), 'changelog/')}`,
  ...Object.fromEntries(guides().map(({ slug, title, markdown }) => [`guides/${slug}.md`, `# ${title}\n\n${copyOf(markdown, `guides/${slug}/`)}`])),
})
