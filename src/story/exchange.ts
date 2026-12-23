import { byImpact, requests, slowLane } from '../capture'

/** One question and its answer, in seconds from the moment the assistant asks. */
export const EXCHANGE_SECONDS = 8.6

export interface BarPose {
  /** Position in the row, counted in bars. */
  slot: number
  /** How much of its full height shows. Can pass 1 for a moment. */
  height: number
  lift: number
}

export interface Exchange {
  /** How far the assistant's key is pressed down (below 0) or jumping (above 0). */
  assistant: number
  analysor: number
  question: { at: number; size: number }
  /** How much of the groove is lit, from the assistant to Analysor. */
  trail: number
  /** Where the scanning light is along the row, from 0 to 1, or null when it is off. */
  scan: number | null
  /** The slow request's flight from the row to the assistant. */
  flight: number
  speaker: 'assistant' | 'analysor'
  line: 'ask' | 'call' | 'answer'
  /** How much of the line has been typed. */
  typed: number
}

const LAST = requests.length - 1
const rankOf = new Map(byImpact.map((index, rank) => [index, rank]))

const clamp = (value: number): number => Math.min(Math.max(value, 0), 1)
const ease = (amount: number): number => amount * amount * (3 - 2 * amount)
/** 0 before `start`, 1 after `end`. */
const through = (time: number, start: number, end: number): number => clamp((time - start) / (end - start))
const during = (time: number, start: number, end: number): number => ease(through(time, start, end))
/** Shoots a little past 1 before it comes to rest. */
const spring = (amount: number): number => 1 + 2.7 * (amount - 1) ** 3 + 1.7 * (amount - 1) ** 2
const press = (time: number, at: number): number => -Math.sin(through(time, at, at + 0.32) * Math.PI) * 0.12

/** Two jumps of joy, the second one smaller. */
function joy(time: number, at: number): number {
  const jump = (time - at) / 0.42
  if (jump < 0 || jump >= 2) return 0
  return Math.abs(Math.sin(jump * Math.PI)) * (jump < 1 ? 0.6 : 0.26)
}

const SCAN = { start: 2.7, end: 3.9 }
const FLIGHT = { start: 5.1, end: 6.5 }

/** Bars rise one after another, hop as the light passes, then line up from most to least worth fixing. */
export function barAt(index: number, time: number): BarPose {
  const rank = rankOf.get(index) ?? index
  const sorted = during(time, 4.05 + (index / LAST) * 0.15, 4.9 + (index / LAST) * 0.15)
  const light = through(time, SCAN.start, SCAN.end) * (LAST + 4) - 2
  const scanning = time > SCAN.start && time < SCAN.end ? Math.exp(-(((light - index) / 1.6) ** 2)) : 0
  return {
    slot: index + (rank - index) * sorted,
    height: time <= 1.7 ? 0 : spring(through(time, 1.7 + index * 0.02, 2.2 + index * 0.02)),
    lift: scanning * 0.2 + Math.sin(sorted * Math.PI) * (index === slowLane ? 0.9 : (Math.abs(rank - index) / LAST) * 0.7),
  }
}

export function exchangeAt(time: number): Exchange {
  const line = time < 1.65 ? 'ask' : time < FLIGHT.end - 0.1 ? 'call' : 'answer'
  const began = { ask: 0, call: 1.65, answer: FLIGHT.end - 0.1 }[line]
  return {
    assistant: press(time, 0) + joy(time, FLIGHT.end),
    analysor: press(time, 1.5) + press(time, 4),
    question: { at: during(time, 0.5, 1.6), size: during(time, 0.2, 0.5) * (1 - during(time, 1.5, 1.7)) },
    trail: during(time, 0.5, 1.6) * (1 - during(time, FLIGHT.end, FLIGHT.end + 0.8)),
    scan: time > SCAN.start && time < SCAN.end ? through(time, SCAN.start, SCAN.end) : null,
    flight: during(time, FLIGHT.start, FLIGHT.end),
    speaker: line === 'call' ? 'analysor' : 'assistant',
    line,
    typed: clamp((time - began) / (line === 'answer' ? 1.1 : 0.7)),
  }
}
