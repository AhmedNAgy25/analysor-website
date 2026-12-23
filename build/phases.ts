import { readFileSync } from 'node:fs'

interface Phase {
  requests: { seconds: number }[]
  bytes: number
  loadSeconds: number
}

const PHASES = [
  { name: 'Before', verdict: 'The red file waits for the script before it, then holds everything up.' },
  { name: 'All code in one file', verdict: 'Fewer requests, but the longest one grew. The page barely gains.' },
  { name: 'Compression', verdict: 'Just as many requests, each carrying far less.' },
  { name: 'Split, with smaller fonts', verdict: 'More requests again, but none of them is long.' },
  { name: 'Asked for early', verdict: 'The longest file got slower, because they all load together. But nothing waits, so the page wins.' },
]

const readPhases = (): Phase[] => JSON.parse(readFileSync('src/phases.json', 'utf8')) as Phase[]

export const phaseButtons = (): string =>
  readPhases()
    .map(({ loadSeconds }, index) => `<button type="button"><span>${PHASES[index]?.name ?? ''}</span><strong>${loadSeconds.toFixed(2)} s</strong></button>`)
    .join('\n')

/** One figure, and how it moved since the phase before. `lowerIsBetter` decides its colour. */
function figure(label: string, now: number, before: number | undefined, unit: string, lowerIsBetter: boolean): string {
  const digits = unit === ' s' ? 2 : 0
  const change = before === undefined ? 0 : now - before
  const shown = Math.abs(change).toFixed(digits)
  const tone = !lowerIsBetter ? '' : change > 0 ? ' class="worse"' : ' class="better"'
  const moved = before === undefined || Number(shown) === 0 ? '<span>&nbsp;</span>' : `<span${tone}>${change > 0 ? '+' : '−'}${shown}${unit}</span>`
  return `<div><dt>${label}</dt><dd>${now.toFixed(digits)}${unit}${moved}</dd></div>`
}

/** What each phase changed, for better and for worse. */
export function phaseResults(): string {
  const longest = ({ requests }: Phase): number => Math.max(...requests.map(({ seconds }) => seconds))
  const kilobytes = ({ bytes }: Phase): number => Math.round(bytes / 1024)
  const phases = readPhases()
  return phases
    .map((phase, index) => {
      const last = phases[index - 1]
      const figures = [
        figure('Requests', phase.requests.length, last?.requests.length, '', false),
        figure('Longest one', longest(phase), last && longest(last), ' s', true),
        figure('Downloaded', kilobytes(phase), last && kilobytes(last), ' KB', true),
      ]
      return `<div data-phase-output><dl class="figures">${figures.join('')}</dl><p class="lead">${PHASES[index]?.verdict ?? ''}</p></div>`
    })
    .join('\n')
}

/** The same phases as a Markdown table, for the guide about comparing. */
export function phaseTable(): string {
  const rows = readPhases().map(({ requests, bytes, loadSeconds }, index) => {
    const longest = Math.max(...requests.map(({ seconds }) => seconds))
    return `| ${PHASES[index]?.name ?? ''} | ${requests.length} | ${longest.toFixed(2)} s | ${Math.round(bytes / 1024)} KB | ${loadSeconds.toFixed(2)} s |`
  })
  return ['| Phase | Requests | Longest one | Downloaded | Everything arrived |', '| --- | --- | --- | --- | --- |', ...rows].join('\n')
}
