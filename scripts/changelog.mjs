// Copies the product's changelog into the site. Run it for every release.
// Usage: node scripts/changelog.mjs <path to an analysor checkout>
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const text = readFileSync(join(resolve(process.argv[2] ?? '../analysor'), 'CHANGELOG.md'), 'utf8')
// Everything before the first version is written for contributors.
writeFileSync('content/changelog.md', text.slice(text.indexOf('\n## ') + 1))
