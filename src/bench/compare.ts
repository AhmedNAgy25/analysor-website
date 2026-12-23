import * as THREE from 'three'
import type { Screen, View } from '../story/pose'
import { createBlocks } from './blocks'
import { createStudio, type Point } from './studio'

export interface Span {
  start: number
  seconds: number
  lift: number
  /** 1 for the longest file of a phase, which is red. */
  heat: number
}

/** What already stands on a wide screen, in pixels, so the scene stays clear of it. */
export interface Taken {
  /** The words, from the left edge. */
  left: number
  /** The header and the number on the wall, from the top. */
  top: number
}

export interface CompareScene {
  resize: (screen: Screen, taken: Taken) => void
  show: (spans: readonly Span[], finish: number) => void
  step: () => boolean
  rehearse: () => Promise<void>
  rest: () => void
  /** Above the middle of a block. */
  projectBlock: (row: number) => Point
  /** On top of the finish wall. */
  projectFinish: (seconds: number) => Point
  /** The middle of the floor between the finish now and the finish at the start. */
  projectSaved: (seconds: number) => Point
  /** The block under a point on the screen, if any. */
  pick: (point: Point) => number | null
}

export interface CompareColours {
  plate: string
  block: string
  slow: string
  ink: string
  accent: string
}

const THICKNESS = 0.46
const ROW = 0.62
const GATE_HEIGHT = 1.15
/** How far the wall reaches behind the first row, and the ticks lie in front of the last one. */
const BEHIND = ROW * 0.8
const IN_FRONT = ROW * 0.95
const AZIMUTH = 24
const ELEVATION = 38

/** Free space below the ticks, in pixels. */
const BOTTOM = 32

function view(screen: Screen, taken: Taken, rows: number, seconds: number): View {
  const narrow = screen.width < 1000
  const turn = THREE.MathUtils.degToRad(AZIMUTH)
  const tilt = THREE.MathUtils.degToRad(ELEVATION)
  const depth = (rows - 1) * ROW
  const wide = seconds * Math.cos(turn) + depth * Math.sin(turn)
  const below = (depth + (narrow ? 0 : IN_FRONT)) * Math.cos(turn) * Math.sin(tilt)
  const above = seconds * Math.sin(turn) * Math.sin(tilt) + GATE_HEIGHT * Math.cos(tilt) + (narrow ? 0 : BEHIND * Math.cos(turn) * Math.sin(tilt))
  const left = narrow ? 20 : taken.left + 84
  const scale = Math.min((screen.width - left - (narrow ? 24 : 90)) / wide, (screen.height - (narrow ? 90 : taken.top + BOTTOM)) / (above + below))
  const free = screen.height - (above + below) * scale
  const top = narrow ? free / 2 + 14 : (free + taken.top - BOTTOM) / 2
  return { azimuth: AZIMUTH, elevation: ELEVATION, scale, lane: 0, anchorX: left / screen.width, anchorY: (top + above * scale) / screen.height }
}

/** A see-through copy of each block as it was at the start. It appears where the real one has shrunk away. */
function addGhosts(scene: THREE.Scene, spans: readonly Span[], colour: string): void {
  const material = new THREE.MeshLambertMaterial({ color: colour, transparent: true, opacity: 0.13, depthWrite: false })
  const edge = new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity: 0.5 })
  spans.forEach(({ start, seconds }, row) => {
    const box = new THREE.BoxGeometry(seconds, THICKNESS * 0.96, THICKNESS * 0.96).translate(seconds / 2, THICKNESS * 0.49, 0)
    const ghost = new THREE.Mesh(box, material)
    ghost.add(new THREE.LineSegments(new THREE.EdgesGeometry(box), edge))
    ghost.position.set(start, 0, row * ROW)
    scene.add(ghost)
  })
}

/** The moment the page is ready: a pane of glass across every row. */
function addGate(scene: THREE.Scene, depth: number, colour: string): THREE.Group {
  const gate = new THREE.Group()
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.035, GATE_HEIGHT, depth).translate(0, GATE_HEIGHT / 2, 0),
    new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.42, depthWrite: false }),
  )
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, depth), new THREE.MeshBasicMaterial({ color: colour }))
  gate.add(glass, foot)
  gate.position.z = depth / 2 - BEHIND
  scene.add(gate)
  return gate
}

/** The time that was won: a lit floor from the finish wall to where it used to stand. */
function addSavedFloor(scene: THREE.Scene, depth: number, colour: string): THREE.Mesh {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(1, depth).translate(0.5, 0, 0).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.12, depthWrite: false }),
  )
  floor.position.set(0, 0.003, depth / 2 - BEHIND)
  scene.add(floor)
  return floor
}

/** A tick on the plate for every half second. */
function addTicks(scene: THREE.Scene, seconds: number, depth: number, colour: string): void {
  const material = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.55 })
  for (let time = 0; time <= seconds; time += 0.5) {
    const long = time % 1 === 0
    const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.018, long ? 0.26 : 0.13).rotateX(-Math.PI / 2), material)
    tick.position.set(time, 0.004, depth + IN_FRONT)
    scene.add(tick)
  }
}

export function createCompareScene(canvas: HTMLCanvasElement, before: readonly Span[], finish: number, colours: CompareColours): CompareScene {
  const depth = (before.length - 1) * ROW
  const studio = createStudio(canvas, colours.plate, new THREE.Vector3(finish / 2, 0, depth / 2), 4.6)
  const plain = new THREE.Color(colours.block)
  const red = new THREE.Color(colours.slow)
  const mixed = new THREE.Color()
  const blocks = createBlocks(studio.scene, before.map(({ seconds }) => seconds), THICKNESS)
  let current = before
  addGhosts(studio.scene, before, colours.ink)
  const start = new THREE.Mesh(new THREE.PlaneGeometry(0.03, depth + ROW * 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: colours.ink }))
  start.position.set(finish, 0.004, depth / 2)
  studio.scene.add(start)
  const gate = addGate(studio.scene, depth + ROW * 1.6, colours.accent)
  const saved = addSavedFloor(studio.scene, depth + ROW * 1.6, colours.accent)
  addTicks(studio.scene, finish, depth, colours.ink)

  return {
    resize(screen, taken) {
      studio.resize(screen)
      studio.aim(view(screen, taken, before.length, finish))
    },
    show(spans, seconds) {
      current = spans
      spans.forEach((span, row) => {
        blocks.stretch(row, span.seconds > 0.02 ? span.seconds : 0)
        blocks.move(row, span.start, span.lift, row * ROW)
        blocks.paint(row, mixed.lerpColors(plain, red, span.heat))
      })
      gate.position.x = seconds
      saved.position.x = seconds
      saved.scale.x = Math.max(finish - seconds, 0.001)
      studio.changed()
    },
    step: studio.step,
    rehearse: studio.rehearse,
    rest: studio.rest,
    projectBlock(row) {
      const { start = 0, seconds = 0, lift = 0 } = current[row] ?? {}
      return studio.project(start + seconds / 2, lift + THICKNESS, row * ROW)
    },
    projectFinish: (seconds) => studio.project(seconds, GATE_HEIGHT, -BEHIND),
    projectSaved: (seconds) => studio.project((seconds + finish) / 2, 0, ROW * 1.2),
    pick: (point) => blocks.hit(studio.ray(point)),
  }
}
