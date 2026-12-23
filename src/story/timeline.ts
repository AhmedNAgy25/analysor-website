import { requests } from '../capture'

/** Longer silences are drawn this long, in seconds. True to scale, the visit would be mostly empty. */
export const PAUSE_LENGTH = 1.1
const SHORTENED_FROM = 2

export interface Pause {
  /** How long nothing was loading. */
  seconds: number
  /** Where the pause begins on the drawn timeline. */
  x: number
  /** The first request after it. */
  next: number
}

function build(): { starts: number[]; pauses: Pause[]; idle: number; length: number } {
  const pauses: Pause[] = []
  let busyUntil = 0
  let idle = 0
  let removed = 0
  const starts = requests.map(({ start, seconds }, index) => {
    const silence = start - busyUntil
    if (silence > 0) idle += silence
    if (silence > SHORTENED_FROM) {
      pauses.push({ seconds: silence, x: busyUntil - removed, next: index })
      removed += silence - PAUSE_LENGTH
    }
    busyUntil = Math.max(busyUntil, start + seconds)
    return start - removed
  })
  return { starts, pauses, idle, length: busyUntil - removed }
}

export const timeline = build()
export const visitSeconds = Math.max(...requests.map(({ start, seconds }) => start + seconds))
