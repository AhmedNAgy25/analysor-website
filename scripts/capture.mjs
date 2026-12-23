// Writes src/capture.json from Analysor's own engine, so every number on the site is the product's.
// Usage: node scripts/capture.mjs <path to an analysor checkout that has been built>
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const app = resolve(process.argv[2] ?? '../analysor')
const har = join(app, 'public/sample.har')
const cli = (...args) => JSON.parse(execFileSync('node', [join(app, 'dist-node/analysor.js'), ...args, '--json'], { encoding: 'utf8' }))

const { entries } = JSON.parse(readFileSync(har, 'utf8')).log
const roi = cli('roi', har, '--top', '50')
const scores = new Map(roi.topRoiTargets.map((target) => [target.entryIndex, target.roiScore]))

const ID = /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g
const first = Math.min(...entries.map((entry) => Date.parse(entry.startedDateTime)))
const requests = entries.map((entry, index) => ({
  request: `${entry.request.method} ${new URL(entry.request.url).pathname.replace('/api/v1', '').replace(ID, ':id')}`,
  start: Number(((Date.parse(entry.startedDateTime) - first) / 1000).toFixed(3)),
  seconds: Number((entry.time / 1000).toFixed(3)),
  score: scores.get(index) ?? null,
}))
if (!requests.every(({ request }) => request.length < 40)) throw new Error('A request name is too long to show')
const rows = requests.map((request) => `    ${JSON.stringify(request)}`).join(',\n')
writeFileSync('src/capture.json', `{\n  "medianSeconds": ${roi.medianDurationMs / 1000},\n  "requests": [\n${rows}\n  ]\n}\n`)
