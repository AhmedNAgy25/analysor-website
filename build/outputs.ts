import { readFileSync } from 'node:fs'
import { escapeHtml } from './html.ts'

/** The lines named by ranges such as `3-9,23-31`, or all of them. */
function pickLines(text: string, ranges: string | undefined): string {
  if (!ranges) return text
  const lines = text.split('\n')
  return ranges
    .split(',')
    .flatMap((range) => {
      const [first = 1, last = first] = range.split('-').map(Number)
      return lines.slice(first - 1, last)
    })
    .join('\n')
}

/** Turns a command's saved output into HTML, keeping the colours it printed. */
export function terminalOutput(name: string, ranges?: string): string {
  let open = 0
  const text = readFileSync(`src/outputs/${name}.txt`, 'utf8').replace(/^\n+|\s+$/g, '')
  const html = escapeHtml(pickLines(text, ranges)).replace(
    /\u001b\[(\d+)m/g,
    (_, code: string) => {
      if (code !== '0') {
        open += 1
        return `<span class="c${code}">`
      }
      const close = '</span>'.repeat(open)
      open = 0
      return close
    },
  )
  return html + '</span>'.repeat(open)
}

/** The same lines without colours, for the Markdown copies. */
export const plainOutput = (name: string, ranges?: string): string =>
  pickLines(readFileSync(`src/outputs/${name}.txt`, 'utf8').replace(/^\n+|\s+$/g, ''), ranges).replace(/\u001b\[\d+m/g, '')
