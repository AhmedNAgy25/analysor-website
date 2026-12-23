import * as THREE from 'three'
import { blockPose, LANE, SCENE, spread, viewAt, type BlockPose, type Screen } from '../story/pose'
import { PAUSE_LENGTH, timeline, type Pause } from '../story/timeline'
import { createBlocks } from './blocks'
import { createStudio, type Point } from './studio'
import { rulerTexture } from './texture'

export interface Palette {
  plate: string
  block: string
  slow: string
  ink: string
}

export interface Bench {
  resize: (screen: Screen) => void
  setProgress: (progress: number) => void
  setSlowLength: (seconds: number) => void
  step: () => boolean
  prepare: () => Promise<void>
  rest: () => void
  /** Screen position, in CSS pixels, of a point along the top of a block. */
  project: (index: number, seconds: number) => Point
  pick: (point: Point) => number | null
  /** Screen position above a pause on the timeline. */
  projectPause: (pause: Pause) => Point
}

/** A block's cross-section is the median request, so that request is a cube. */
const THICKNESS = 0.325
const RULER_SECONDS = 21
/** How many rows a pause's band covers on each side of the gap. */
const PAUSE_ROWS = 3
/** The area that casts shadows: the lined up blocks, and the whole timeline. */
const LINED_UP = { x: 9, reach: 17 }
const SPREAD = { x: timeline.length / 2, reach: timeline.length / 2 + 4 }

function addRuler(scene: THREE.Scene, ink: string, slow: number): THREE.MeshLambertMaterial {
  const depth = RULER_SECONDS / 16
  const marks = new THREE.MeshLambertMaterial({ map: rulerTexture(ink, RULER_SECONDS), transparent: true })
  const ruler = new THREE.Mesh(new THREE.PlaneGeometry(RULER_SECONDS, depth).rotateX(-Math.PI / 2), marks)
  ruler.position.set(RULER_SECONDS / 2, 0.004, (slow + 1) * LANE + 0.42 + depth / 2)
  ruler.receiveShadow = true
  scene.add(ruler)
  return marks
}

/** Pale bands across the plate where nothing was loading. */
function addPauses(scene: THREE.Scene, ink: string): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ color: ink, transparent: true, opacity: 0, depthWrite: false })
  for (const { x, next } of timeline.pauses) {
    const band = new THREE.Mesh(new THREE.PlaneGeometry(PAUSE_LENGTH * 0.86, (PAUSE_ROWS * 2 + 1) * LANE).rotateX(-Math.PI / 2), material)
    band.position.set(x + PAUSE_LENGTH / 2, 0.003, (next - 0.5) * LANE)
    scene.add(band)
  }
  return material
}

/** The ruler measures lengths, so it shows only while the blocks are lined up on the plate. */
const rulerShown = (progress: number): number => Math.max(1 - 3 * Math.min(progress, Math.abs(progress - SCENE.reveal)), 0)

export function createBench(canvas: HTMLCanvasElement, durations: readonly number[], slow: number, palette: Palette): Bench {
  const middle = (durations.length / 2) * LANE
  const studio = createStudio(canvas, palette.plate, new THREE.Vector3(LINED_UP.x, 0, middle), LINED_UP.reach)
  const marks = addRuler(studio.scene, palette.ink, slow)
  const pauses = addPauses(studio.scene, palette.ink)
  const blocks = createBlocks(studio.scene, durations, THICKNESS)
  const plain = new THREE.Color(palette.block)
  durations.forEach((_, index) => blocks.paint(index, index === slow ? new THREE.Color(palette.slow) : plain))
  const centre = new THREE.Vector3(LINED_UP.x, 0, middle)
  let poses: BlockPose[] = []
  let screen: Screen = { width: 1, height: 1 }
  let progress = 0

  const update = (): void => {
    poses = durations.map((_, index) => blockPose(index, progress))
    poses.forEach((pose, index) => blocks.move(index, pose.start, pose.lift, pose.lane * LANE))
    marks.opacity = rulerShown(progress)
    const amount = spread(progress)
    pauses.opacity = 0.09 * amount ** 4
    studio.light(centre.setX(THREE.MathUtils.lerp(LINED_UP.x, SPREAD.x, amount)), THREE.MathUtils.lerp(LINED_UP.reach, SPREAD.reach, amount))
    studio.aim(viewAt(progress, screen))
  }

  return {
    resize(next) {
      screen = next
      studio.resize(screen)
      update()
    },
    setProgress(next) {
      if (next === progress) return
      progress = next
      update()
    },
    setSlowLength(seconds) {
      blocks.stretch(slow, Math.max(seconds, 0.001))
      studio.changed()
    },
    step: studio.step,
    prepare: studio.prepare,
    rest: studio.rest,
    project(index, seconds) {
      const pose = poses[index] ?? { start: 0, lane: index, lift: 0 }
      return studio.project(pose.start + seconds, pose.lift + THICKNESS, pose.lane * LANE)
    },
    projectPause: ({ x, next }) => studio.project(x + PAUSE_LENGTH / 2, 0, (next - PAUSE_ROWS - 1.5) * LANE),
    pick(point) {
      return blocks.hit(studio.ray(point))
    },
  }
}
