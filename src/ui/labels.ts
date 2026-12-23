import type { Bench } from '../bench/bench'
import { byImpact, durations, requests, slowLane, slowSeconds } from '../capture'
import { SCENE } from '../story/pose'
import { timeline } from '../story/timeline'
import { need, place } from './dom'
import { onChange } from './memo'

export interface Labels {
  update: (bench: Bench, progress: number, slowLength: number, width: number) => void
  highlight: (index: number | null) => void
}

/** Requests worth a remark on the timeline: three sent at once, and one that waited for its page. */
const REMARKS = [
  { index: 4, text: 'three sent together', side: 'after' },
  { index: 23, text: 'started once its page arrived', side: 'before' },
]
/** Remarks hang this many rows below their block, clear of the bands. */
const DROP_ROWS = 7.5
/** Shorter pauses keep their band but get no number. */
const NAMED_PAUSE = 4

const LAST = requests.length - 1

const near = (progress: number, scene: number): number => Math.max(1 - Math.abs(progress - scene) * 4, 0)

/** 0 to 1 with a gentle start and end. */
function smooth(amount: number): number {
  const within = Math.min(Math.max(amount, 0), 1)
  return within * within * (3 - 2 * within)
}

function addLabel(parent: HTMLElement, className: string, text: string): HTMLElement {
  const label = document.createElement('span')
  label.className = className
  label.textContent = text
  parent.append(label)
  return label
}

export function createLabels(): Labels {
  const layer = need('.labels', HTMLElement)
  const stage = need('.stage', HTMLElement)
  const tip = need('.tip', HTMLElement)
  const time = need('.tip strong', HTMLElement)
  const others = need('.others', HTMLElement)
  const names = requests.map(({ request }) => addLabel(layer, 'name', request))
  const times = requests.map(({ seconds }) => addLabel(layer, 'time', `${seconds.toFixed(2)} s`))
  const scores = byImpact.slice(0, 3).map((index) => ({
    index,
    label: addLabel(layer, 'score', String(requests[index]?.score ?? '')),
  }))

  const lowest = byImpact.slice(-2)
  for (const index of byImpact.slice(3)) names[index]?.classList.add('minor')

  const pauses = timeline.pauses.filter(({ seconds }) => seconds > NAMED_PAUSE).map((pause) => ({ pause, label: addLabel(layer, pause.seconds > 10 ? 'pause' : 'pause minor-pause', `${pause.seconds.toFixed(0)} s`) }))
  const remarks = REMARKS.map(({ index, text, side }) => ({ index, label: addLabel(layer, `remark ${side}`, text) }))
  const placeTimeline = (bench: Bench): void => {
    for (const { pause, label } of pauses) {
      const point = bench.projectPause(pause)
      place(label, point)
      // On a phone the timeline starts off screen, and half a number is worse than none.
      label.hidden = point.x < 24
    }
    const row = (bench.project(LAST, 0).y - bench.project(0, 0).y) / LAST
    for (const { index, label } of remarks) {
      place(label, bench.project(index, (durations[index] ?? 0) / 2))
      label.style.setProperty('--drop', `${row * DROP_ROWS}px`)
    }
  }
  const property = (element: HTMLElement, name: string): ((value: string) => void) => onChange((value) => element.style.setProperty(name, value))
  const setAbove = property(tip, '--above')
  const setAcross = property(tip, '--across')
  const setOpening = property(stage, '--opening')
  const setNamed = property(stage, '--named')
  const setRanked = property(stage, '--ranked')
  const setTimed = property(stage, '--timed')
  const writeTime = onChange<string>((text) => (time.textContent = text))
  let tipWidth = 0
  let measuredAt = 0
  /** A short bar has its time beside it, clear of the other blocks. A long one carries it on top. */
  const balanceTip = (length: number, room: number): void => {
    const start = Math.max(Math.min(tipWidth * 2.6, room - tipWidth * 1.4), 0)
    setAbove(smooth((length - start) / (tipWidth * 0.3)).toFixed(3))
    setAcross(smooth((length - start) / (tipWidth * 1.6)).toFixed(3))
  }
  const placeOpening = (bench: Bench, slowLength: number, width: number): void => {
    // On a phone the slow block runs off the screen, so its label stops at the edge.
    const start = bench.project(slowLane, 0)
    const visible = (width - 20 - start.x) / (bench.project(slowLane, 1).x - start.x)
    writeTime(`${slowLength.toFixed(2)} s`)
    if (measuredAt !== width) {
      tipWidth = tip.offsetWidth
      measuredAt = width
    }
    const end = bench.project(slowLane, Math.min(slowLength, visible))
    balanceTip(end.x - start.x, width - 34 - start.x)
    place(tip, end)
    place(others, bench.project(23, durations[23] ?? 0))
  }
  const placeNames = (bench: Bench, ranking: boolean): void => {
    const [above, below] = lowest.map((index) => bench.project(index, 0).y)
    // Names need about 13 pixels each. In a small window only the top three stay.
    layer.classList.toggle('tight', ranking && (below ?? 0) - (above ?? 0) < 13)
    names.forEach((name, index) => place(name, bench.project(index, 0)))
    times.forEach((label, index) => place(label, bench.project(index, durations[index] ?? 0)))
    for (const { index, label } of scores) place(label, bench.project(index, index === slowLane ? slowSeconds : (durations[index] ?? 0)))
  }

  return {
    update(bench, progress, slowLength, width) {
      const opening = near(progress, 0)
      const spreadOut = near(progress, SCENE.timeline)
      const named = Math.max(near(progress, SCENE.reveal), near(progress, SCENE.ranking))
      setOpening(opening.toFixed(3))
      setNamed(named.toFixed(3))
      setRanked(near(progress, SCENE.ranking).toFixed(3))
      setTimed(spreadOut.toFixed(3))
      // Moving labels nobody can see would cost most of a frame.
      if (opening > 0) placeOpening(bench, slowLength, width)
      if (named > 0) placeNames(bench, progress > SCENE.reveal + 0.5)
      if (spreadOut > 0) placeTimeline(bench)
    },
    highlight: onChange<number | null>((index) => {
      names.forEach((name, i) => name.classList.toggle('on', i === index))
      times.forEach((label, i) => label.classList.toggle('on', i === index))
    }),
  }
}
