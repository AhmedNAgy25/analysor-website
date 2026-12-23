import { byImpact, requests, slowLane } from '../capture'
import { timeline } from './timeline'

/** Distance between neighbouring requests, in seconds. */
export const LANE = 0.46
const LAST_LANE = requests.length - 1
/** A score of 100 lifts a block this many units off the plate. */
const FULL_LIFT = 3

/** Story progress at each settled scene. */
export const SCENE = { opening: 0, timeline: 1, reveal: 2, ranking: 3 } as const

export interface BlockPose {
  /** Where the block begins, in seconds from the left. */
  start: number
  lane: number
  lift: number
}

/** The camera looks at the start of `lane`, which appears at `anchor`, a fraction of the view from the top left. */
export interface View {
  azimuth: number
  elevation: number
  /** Screen pixels per second. */
  scale: number
  lane: number
  anchorX: number
  anchorY: number
}

export interface Screen {
  width: number
  height: number
}

export const isPhone = (screen: Screen): boolean => screen.width < 760

const mix = (from: number, to: number, amount: number): number => from + (to - from) * amount
const clamp = (value: number): number => Math.min(Math.max(value, 0), 1)
const ease = (amount: number): number => amount * amount * (3 - 2 * amount)

const rankOf = new Map(byImpact.map((index, rank) => [index, rank]))

/** 1 when the blocks stand at their real start times, 0 when they are lined up. */
export const spread = (progress: number): number => ease(clamp(1 - Math.abs(progress - SCENE.timeline)))

export function blockPose(index: number, progress: number): BlockPose {
  const amount = ease(clamp(progress - SCENE.reveal))
  const rank = rankOf.get(index) ?? index
  const travel = Math.abs(rank - index) / LAST_LANE
  // Blocks that travel further arc higher, so they pass over each other instead of through.
  const arc = Math.sin(amount * Math.PI) * travel * 2.5
  return {
    start: (timeline.starts[index] ?? 0) * spread(progress),
    lane: mix(index, rank, amount),
    lift: amount * ((requests[index]?.score ?? 0) / 100) * FULL_LIFT + arc,
  }
}

function openingView(screen: Screen): View {
  const phone = isPhone(screen)
  return {
    azimuth: 20,
    elevation: 35,
    scale: screen.width / (phone ? 14 : 25),
    lane: slowLane,
    anchorX: phone ? 0.38 : 0.235,
    anchorY: phone ? 1 - 150 / screen.height : 0.865,
  }
}

/** Time runs exactly left to right, so a later start is further right. Phones see the end of the visit. */
function timelineView(screen: Screen): View {
  const phone = isPhone(screen)
  const scale = (screen.width - (phone ? 30 : 112)) / (phone ? 27 : timeline.length)
  return {
    azimuth: 0,
    elevation: 58,
    scale,
    lane: LAST_LANE,
    anchorX: 1 - (phone ? 15 : 56) / screen.width - (timeline.length * scale) / screen.width,
    anchorY: 1 - (phone ? 90 : 64) / screen.height,
  }
}

/** Straight down, so the blocks line up as rows, like the waterfall in the product. */
function revealView(screen: Screen): View {
  if (isPhone(screen)) {
    const scale = (screen.width - 40) / 19.3
    return { azimuth: 0, elevation: 90, scale, lane: LAST_LANE, anchorX: 20 / screen.width, anchorY: 1 - 60 / screen.height }
  }
  const names = 300
  const scale = Math.min((screen.height - 215) / (LAST_LANE * LANE), (screen.width - names - 76) / 19.3)
  return { azimuth: 0, elevation: 90, scale, lane: 0, anchorX: names / screen.width, anchorY: 112 / screen.height }
}

function rankingView(screen: Screen): View {
  const reveal = revealView(screen)
  if (isPhone(screen)) return { ...reveal, azimuth: 6, elevation: 50, anchorX: 40 / screen.width, scale: reveal.scale * 0.8 }
  return { ...reveal, azimuth: 8, elevation: 50, lane: 0, anchorX: 0.24, anchorY: 0.37, scale: reveal.scale * 0.97 }
}

function mixViews(from: View, to: View, amount: number): View {
  return {
    azimuth: mix(from.azimuth, to.azimuth, amount),
    elevation: mix(from.elevation, to.elevation, amount),
    scale: mix(from.scale, to.scale, amount),
    lane: mix(from.lane, to.lane, amount),
    anchorX: mix(from.anchorX, to.anchorX, amount),
    anchorY: mix(from.anchorY, to.anchorY, amount),
  }
}

const VIEWS = [openingView, timelineView, revealView, rankingView]

export function viewAt(progress: number, screen: Screen): View {
  const from = Math.min(Math.max(Math.floor(progress), 0), VIEWS.length - 1)
  const start = (VIEWS[from] ?? openingView)(screen)
  const end = VIEWS[from + 1]?.(screen)
  return end ? mixViews(start, end, ease(progress - from)) : start
}
