import { readdirSync, readFileSync } from 'node:fs'
import { phaseTable } from './phases.ts'

export interface Guide {
  slug: string
  title: string
  description: string
  /** One line for lists of guides. */
  card: string
  /** The day the text last changed, as `2026-12-31`. */
  updated: string
  markdown: string
}

function readGuide(slug: string): Guide {
  const file = readFileSync(`content/guides/${slug}.md`, 'utf8')
  const [, fields = '', markdown = ''] = /^---\n([\s\S]+?)\n---\n([\s\S]+)$/.exec(file) ?? []
  const values = new Map(fields.split('\n').map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1).trim()]))
  const field = (name: string): string => {
    const value = values.get(name)
    if (!value) throw new Error(`content/guides/${slug}.md needs a ${name}`)
    return value
  }
  return {
    slug,
    title: field('title'),
    description: field('description'),
    card: field('card'),
    updated: field('updated'),
    markdown: markdown.replace('```phases\n```', phaseTable()),
  }
}

/** In the order a visitor would need them. A new file that is not listed here goes to the end. */
const ORDER = ['find-slow-requests', 'compare-har-files', 'share-har-file-safely', 'har-files-with-ai']
const place = (slug: string): number => (ORDER.includes(slug) ? ORDER.indexOf(slug) : ORDER.length)

export const guides = (): Guide[] =>
  readdirSync('content/guides')
    .map((file) => file.replace(/\.md$/, ''))
    .sort((a, b) => place(a) - place(b))
    .map(readGuide)
