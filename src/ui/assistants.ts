import type { AssistantScene, KeyColours } from '../bench/assistants'
import { EXCHANGE_SECONDS } from '../story/exchange'
import { need, place, wordsEnd } from './dom'
import { createLoop, prefersStill, whenNear, whenSeen } from './loop'
import { token } from './palette'

interface Picture {
  ask: (assistant: number) => void
}

const colours = (): KeyColours => ({
  plate: token('--plate'),
  key: token('--graphite'),
  bar: token('--block'),
  claude: token('--claude'),
  slow: token('--slow'),
  accent: token('--accent'),
  onDark: token('--on-accent'),
  line: token('--groove'),
  light: token('--info'),
})

/** A frame that takes longer than this delays the talk. Otherwise a busy computer could skip a whole line. */
const LONGEST_STEP = 0.25

/** Pointing at a key and clicking it chooses that assistant, like its button does. */
function listenToKeys(stage: HTMLElement, scene: AssistantScene, choose: (assistant: number) => void): void {
  const under = (event: MouseEvent): number | null => {
    const box = stage.getBoundingClientRect()
    return scene.pick({ x: event.clientX - box.left, y: event.clientY - box.top })
  }
  stage.addEventListener('pointermove', (event) => stage.classList.toggle('pointing', under(event) !== null))
  stage.addEventListener('click', (event) => {
    const assistant = under(event)
    if (assistant !== null) choose(assistant)
  })
}

async function startPicture(stage: HTMLElement, finished: () => void, choose: (assistant: number) => void): Promise<Picture> {
  const { createAssistantScene } = await import('../bench/assistants')
  const scene = await createAssistantScene(need('#ai canvas', HTMLCanvasElement), colours())
  scene.resize({ width: stage.clientWidth, height: stage.clientHeight }, wordsEnd(stage))
  await scene.rehearse()
  const bubble = need('#ai .bubble', HTMLElement)
  let assistant = 0
  let time = 0
  let last = 0
  let playing = false

  const show = (at: number): void => {
    const { speaker, line, typed } = scene.show(assistant, at)
    const words = bubble.dataset[line] ?? ''
    bubble.dataset.speaker = speaker
    bubble.textContent = words.slice(0, Math.ceil(words.length * typed))
    bubble.classList.toggle('typing', typed < 1)
    place(bubble, scene.bubble(speaker))
  }
  const loop = createLoop(stage, () => {
    if (playing) {
      const now = performance.now()
      time = Math.min(time + Math.min((now - last) / 1000, LONGEST_STEP), EXCHANGE_SECONDS)
      last = now
      show(time)
      playing = time < EXCHANGE_SECONDS
      if (!playing) finished()
    }
    return scene.step() || playing
  }, scene.rest)
  new ResizeObserver(() => {
    scene.resize({ width: stage.clientWidth, height: stage.clientHeight }, wordsEnd(stage))
    if (!playing) show(EXCHANGE_SECONDS)
    loop.request()
  }).observe(stage)
  listenToKeys(stage, scene, choose)
  return {
    ask(next) {
      assistant = next
      playing = !prefersStill()
      time = 0
      last = performance.now()
      if (!playing) show(EXCHANGE_SECONDS)
      loop.request()
    },
  }
}

/** Choosing an assistant shows how to connect it. With 3D, it also asks its question. */
export function setUpAssistants(has3d: boolean): void {
  const stage = need('#ai .scene', HTMLElement)
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('#ai .choices button')]
  const setups = [...document.querySelectorAll<HTMLElement>('#ai [data-setup]')]
  let picture: Picture | null = null
  let touched = false
  let current = 0

  const select = (index: number): void => {
    current = index
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)))
    setups.forEach((setup, i) => (setup.hidden = i !== index))
    picture?.ask(index)
  }
  const choose = (index: number): void => {
    touched = true
    select(index)
  }
  buttons.forEach((button, index) =>
    button.addEventListener('click', () => choose(index)),
  )
  select(0)
  if (!has3d) return
  // Each assistant asks once, then the scene rests.
  const next = (): void => {
    if (!touched && current < buttons.length - 1) select(current + 1)
  }
  whenNear(
    stage,
    () => {
      startPicture(stage, next, choose).then(
        (ready) => {
          picture = ready
          stage.classList.add('live')
          whenSeen(stage, () => !touched && select(0), { share: 0.5 })
        },
        (error: unknown) => console.error('The assistant scene could not start.', error),
      )
    },
  )
}
