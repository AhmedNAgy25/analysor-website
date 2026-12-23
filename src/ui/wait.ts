import { slowSeconds } from '../capture'
import { need } from './dom'
import { ease, glide } from './glide'
import { prefersStill } from './loop'

export interface Wait {
  /** Counts as giving up. Does nothing when no wait is running. */
  leave: () => void
}

const RESET_MS = 750
const FINISH_MS = 900

/** Replays the slow request in real time. `onLength` receives how long the answer has taken so far. */
export function setUpWait(onLength: (seconds: number) => void): Wait {
  const chat = need('.chat', HTMLElement)
  const send = need('.send', HTMLButtonElement)
  const answer = need('.answer', HTMLElement)
  let started: number | null = null
  let shown = slowSeconds
  let stop = (): void => undefined

  const show = (seconds: number): void => {
    shown = seconds
    onLength(seconds)
  }
  /** Moves the bar to a length instead of jumping there. */
  const moveTo = (to: number, duration: number, then?: () => void): void => {
    stop()
    if (prefersStill() || document.hidden) {
      show(to)
      then?.()
      return
    }
    const from = shown
    stop = glide(duration, (amount) => show(from + (to - from) * ease(amount)), then)
  }
  const finish = (text: string): void => {
    started = null
    chat.dataset.state = 'done'
    answer.textContent = text
    send.textContent = 'Ask again'
    moveTo(slowSeconds, FINISH_MS)
  }
  const leave = (): void => {
    if (started === null) return
    const seconds = Math.min((performance.now() - started) / 1000, slowSeconds)
    finish(`You left at ${seconds.toFixed(1)} s. The answer came at ${slowSeconds.toFixed(2)} s.`)
  }
  const tick = (): void => {
    if (started === null) return
    const seconds = (performance.now() - started) / 1000
    if (seconds >= slowSeconds) return finish('You waited it out. This user had to.')
    show(seconds)
    const frame = requestAnimationFrame(tick)
    stop = () => cancelAnimationFrame(frame)
  }
  const begin = (): void => {
    started = performance.now()
    send.disabled = false
    send.textContent = 'Give up'
    tick()
  }
  send.addEventListener('click', () => {
    if (started !== null) return leave()
    chat.dataset.state = 'waiting'
    answer.textContent = 'Waiting for the answer'
    // Nothing to give up on until the bar is back at zero.
    send.disabled = true
    moveTo(0, RESET_MS, begin)
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) leave()
  })
  return { leave }
}
