import { expect, test } from '@playwright/test'
import { globSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { byImpact, requests, slowLane } from '../src/capture'
import { progressAt } from '../src/story/progress'
import { timeline } from '../src/story/timeline'

const kilobytes = (pattern: string): number =>
  globSync(pattern).reduce((sum, file) => sum + gzipSync(readFileSync(file)).length, 0) / 1024

test('scripts stay within the speed budget', () => {
  // Only the first one is needed to read the page. The others bring the 3D scenes.
  expect(kilobytes('dist/assets/index-*.js')).toBeLessThan(20)
  expect(kilobytes('dist/assets/*.js')).toBeLessThan(210)
})

test('raw colours live only in the stylesheet', () => {
  const files = [...globSync('src/**/*.ts'), 'index.html']
  expect(files.filter((file) => /["'`:]#[0-9a-f]{3,8}\b|0x(?!ffffff)[0-9a-f]{6}\b/i.test(readFileSync(file, 'utf8')))).toEqual([])
})

test('the slow request ranks first', () => {
  expect(byImpact[0]).toBe(slowLane)
  expect(requests[slowLane]).toMatchObject({ request: 'POST /chatbot/message', seconds: 19.154, score: 81.3 })
})

test('the timeline keeps every length and shortens only the silences', () => {
  expect(timeline.idle).toBeCloseTo(89.4, 1)
  expect(timeline.pauses).toHaveLength(11)
  requests.forEach(({ start, seconds }, index) => {
    const next = requests[index + 1]
    const overlaps = next !== undefined && next.start < start + seconds
    const drawnOverlap = (timeline.starts[index + 1] ?? Infinity) < (timeline.starts[index] ?? 0) + seconds
    expect(drawnOverlap).toBe(overlaps)
  })
})

test('scrolling maps to whole numbers while a scene holds', () => {
  const scenes = [{ start: 0, end: 0 }, { start: 100, end: 200 }, { start: 300, end: 400 }]
  expect([0, 50, 100, 150, 250, 300, 999].map((y) => progressAt(y, scenes))).toEqual([0, 0.5, 1, 1, 1.5, 2, 2])
})
