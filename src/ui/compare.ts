import type { CompareScene, Span } from '../bench/compare'
import { loadNames, loads, phases } from '../phases'
import { need, place, wordsEnd } from './dom'
import { createLoop, prefersStill, whenNear } from './loop'
import { onChange } from './memo'
import { token } from './palette'
import { createSteps } from './steps'

const CHANGE_MS = 850
/** Each row starts moving a little after the one above it. */
const STAGGER_MS = 70

/** Between the wall and the number on it, and between the number and the header. */
const NUMBER_GAP = 12

const clamp = (value: number): number => Math.min(Math.max(value, 0), 1)
const ease = (amount: number): number => 1 - (1 - amount) ** 4
/** Goes slightly too far and comes back, like something heavy being set down. */
const settle = (amount: number): number => 1 + 2.1 * (amount - 1) ** 3 + 1.1 * (amount - 1) ** 2
const mix = (from: number, to: number, amount: number): number => from + (to - from) * amount

interface State {
  spans: Span[]
  finish: number
}

interface Picture {
  show: (phase: number) => void
}

const longestOf = (phase: number): number => {
  const files = loads[phase] ?? []
  return files.reduce((worst, file, row) => (file.seconds > (files[worst]?.seconds ?? 0) ? row : worst), 0)
}

const stateOf = (phase: number): State => ({
  spans: (loads[phase] ?? []).map(({ start, seconds }, row) => ({ start, seconds, lift: 0, heat: row === longestOf(phase) ? 1 : 0 })),
  finish: phases[phase]?.loadSeconds ?? 0,
})

function between(from: State, to: State, elapsed: number): State {
  return {
    finish: mix(from.finish, to.finish, settle(clamp(elapsed / (CHANGE_MS * 1.4)))),
    spans: to.spans.map((target, row) => {
      const before = from.spans[row] ?? target
      const amount = clamp((elapsed - row * STAGGER_MS) / CHANGE_MS)
      return {
        start: mix(before.start, target.start, ease(amount)),
        seconds: mix(before.seconds, target.seconds, ease(amount)),
        heat: mix(before.heat, target.heat, ease(amount)),
        lift: mix(before.lift, 0, amount) + Math.sin(amount * Math.PI) * 0.22,
      }
    }),
  }
}

interface Labels {
  /** How much space the number needs above the wall. */
  headroom: () => number
  update: (scene: CompareScene, state: State) => void
  point: (row: number | null) => void
  /** The file to name while nothing is pointed at. */
  follow: (row: number) => void
}

/** Three labels at most: when the page was ready, how much was won, and the block that matters or is pointed at. */
function createLabels(layer: HTMLElement): Labels {
  const add = (className: string): HTMLElement => {
    const label = document.createElement('span')
    label.className = className
    layer.append(label)
    return label
  }
  const finish = add('finish')
  const saved = add('saved')
  const file = add('file')
  const write = (label: HTMLElement): ((text: string) => void) => onChange((text) => (label.textContent = text))
  const writeFinish = write(finish)
  const writeSaved = write(saved)
  const writeFile = write(file)
  const showSaved = onChange<boolean>((shown) => saved.classList.toggle('shown', shown))
  const first = stateOf(0)
  // An empty label has no height, and the scene is fitted to it before the first update.
  writeFinish(`${first.finish.toFixed(2)} s`)
  let longest = longestOf(0)
  let pointed: number | null = null
  return {
    headroom: () => finish.offsetHeight + NUMBER_GAP,
    point: (row) => (pointed = row),
    follow: (row) => (longest = row),
    update(scene, state) {
      const row = pointed ?? longest
      const won = first.finish - state.finish
      writeFinish(`${state.finish.toFixed(2)} s`)
      place(finish, scene.projectFinish(state.finish))
      writeSaved(`${won.toFixed(2)} s faster`)
      showSaved(won > 0.4)
      place(saved, scene.projectSaved(state.finish))
      writeFile(`${loadNames[row] ?? ''} ${(state.spans[row]?.seconds ?? 0).toFixed(2)} s`)
      place(file, scene.projectBlock(row))
    },
  }
}

async function startPicture(stage: HTMLElement): Promise<Picture> {
  const { createCompareScene } = await import('../bench/compare')
  const colours = { plate: token('--plate'), block: token('--block'), slow: token('--slow'), ink: token('--dim'), accent: token('--info') }
  let from = stateOf(0)
  let to = from
  let current = from
  let started = 0
  let moving = false
  const scene = createCompareScene(need('#compare canvas', HTMLCanvasElement), from.spans, from.finish, colours)
  const labels = createLabels(need('#compare .labels', HTMLElement))
  const fit = (): void => {
    const top = parseFloat(token('--header')) + NUMBER_GAP + labels.headroom()
    scene.resize({ width: stage.clientWidth, height: stage.clientHeight }, { left: wordsEnd(stage), top })
  }
  fit()
  await scene.rehearse()
  const length = CHANGE_MS * 1.4 + loadNames.length * STAGGER_MS

  const draw = (): void => {
    scene.show(current.spans, current.finish)
    labels.update(scene, current)
  }
  const loop = createLoop(stage, () => {
    if (moving) {
      const elapsed = prefersStill() ? length : performance.now() - started
      moving = elapsed < length
      current = moving ? between(from, to, elapsed) : to
      draw()
    }
    return scene.step() || moving
  }, scene.rest)
  new ResizeObserver(() => {
    fit()
    draw()
    loop.request()
  }).observe(stage)
  const point = onChange<number | null>((row) => {
    labels.point(row)
    labels.update(scene, current)
  })
  stage.addEventListener('pointermove', (event) => {
    const box = stage.getBoundingClientRect()
    point(scene.pick({ x: event.clientX - box.left, y: event.clientY - box.top }))
  })
  stage.addEventListener('pointerleave', () => point(null))
  return {
    show(phase) {
      from = current
      to = stateOf(phase)
      labels.follow(longestOf(phase))
      started = performance.now()
      moving = true
      loop.request()
    },
  }
}

/** Scrolling, or the buttons, move through the phases. The buttons also work without 3D. */
export function setUpCompare(has3d: boolean): void {
  const stage = need('#compare .scene', HTMLElement)
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('#compare .phases button')]
  const outputs = [...document.querySelectorAll<HTMLElement>('[data-phase-output]')]
  let picture: Picture | null = null
  let current = -1

  const select = (phase: number): void => {
    if (phase === current) return
    current = phase
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === phase)))
    outputs.forEach((output, index) => (output.hidden = index !== phase))
    picture?.show(phase)
  }
  select(0)
  const steps = createSteps(need('#compare .track-steps', HTMLElement), buttons.length, select)
  buttons.forEach((button, index) =>
    button.addEventListener('click', () => {
      if (!steps.open(index)) select(index)
    }),
  )
  if (!has3d) return
  whenNear(
    stage,
    () => {
      startPicture(stage).then(
        (ready) => {
          picture = ready
          stage.classList.add('live')
          ready.show(current)
        },
        (error: unknown) => console.error('The comparison scene could not start.', error),
      )
    },
  )
}
