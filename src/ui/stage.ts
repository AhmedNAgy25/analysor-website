import type { Bench, Palette } from '../bench/bench'
import { durations, slowLane, slowSeconds } from '../capture'
import { SCENE } from '../story/pose'
import { progressAt, type SceneRange } from '../story/progress'
import { need } from './dom'
import { createLabels } from './labels'
import { createLoop } from './loop'
import { onChange } from './memo'
import { token } from './palette'
import { pause } from './pause'
import { setUpWait } from './wait'

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

const palette = (): Palette => ({ plate: token('--plate'), block: token('--block'), slow: token('--slow'), ink: token('--dim') })

/** A scene holds while its section is taller than the stage, and changes while the next one arrives. */
function measureScenes(sections: readonly HTMLElement[], stageHeight: number): SceneRange[] {
  return sections.map((section) => {
    const start = section.offsetTop
    return { start, end: start + Math.max(section.offsetHeight - stageHeight, 0) }
  })
}

/** Connects scrolling, pointing and the wait to the 3D bench. */
export async function startStage(): Promise<void> {
  const { createBench } = await import('../bench/bench')
  await Promise.all([document.fonts.load('500 74px "JetBrains Mono Variable"'), document.fonts.ready])
  const stage = need('.stage', HTMLElement)
  const canvas = need('.bench', HTMLCanvasElement)
  const sections = [...document.querySelectorAll<HTMLElement>('[data-scene]')]
  const bench: Bench = createBench(canvas, durations, slowLane, palette())
  const labels = createLabels()
  await pause()
  let scenes: SceneRange[] = []
  let progress = 0
  let slowLength = slowSeconds
  bench.resize({ width: stage.clientWidth, height: stage.clientHeight })
  await bench.prepare()
  const { request } = createLoop(stage, bench.step, bench.rest)
  const reveals = sections.map((section) => onChange<string>((shown) => section.style.setProperty('--shown', shown)))
  const refresh = (): void => {
    labels.update(bench, progress, slowLength, stage.clientWidth)
    request()
  }
  const wait = setUpWait((seconds) => {
    slowLength = seconds
    bench.setSlowLength(seconds)
    refresh()
  })
  const scroll = (): void => {
    const exact = progressAt(window.scrollY, scenes)
    const next = reducedMotion.matches ? Math.round(exact) : exact
    reveals.forEach((reveal, index) => reveal(Math.max(1 - Math.abs(exact - index) * 4, 0).toFixed(3)))
    if (next > 0.25) wait.leave()
    if (next === progress) return
    progress = next
    bench.setProgress(progress)
    refresh()
  }
  new ResizeObserver(() => {
    scenes = measureScenes(sections, stage.clientHeight)
    bench.resize({ width: stage.clientWidth, height: stage.clientHeight })
    scroll()
    refresh()
  }).observe(stage)
  addEventListener('scroll', scroll, { passive: true })
  need('.story', HTMLElement).addEventListener('pointermove', (event) => {
    const box = stage.getBoundingClientRect()
    labels.highlight(progress < SCENE.reveal - 0.25 ? null : bench.pick({ x: event.clientX - box.left, y: event.clientY - box.top }))
  })
}
