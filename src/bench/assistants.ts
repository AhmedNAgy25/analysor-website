import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import claude from '../assets/logos/claude.svg?raw'
import cursor from '../assets/logos/cursor.svg?raw'
import opencode from '../assets/logos/opencode.svg?raw'
import { durations, slowLane } from '../capture'
import { barAt, exchangeAt, type Exchange } from '../story/exchange'
import type { Screen, View } from '../story/pose'
import { createKey, flat, metal, printedBars, printedLogo, solid } from './keys'
import { pause } from '../ui/pause'
import { createStudio, type Point, type Studio } from './studio'

export interface AssistantScene {
  /** `left` is where the words end on a wide screen. */
  resize: (screen: Screen, left: number) => void
  /** Draws the exchange with one assistant at a moment, and says what is happening. */
  show: (assistant: number, time: number) => Exchange
  step: () => boolean
  rehearse: () => Promise<void>
  rest: () => void
  /** Where a speech bubble for the assistants, or for Analysor, should point. */
  bubble: (speaker: Exchange['speaker']) => Point
  /** The assistant under a point on the screen, if any. */
  pick: (point: Point) => number | null
}

export interface KeyColours {
  plate: string
  key: string
  bar: string
  claude: string
  slow: string
  accent: string
  onDark: string
  line: string
  light: string
}

const ROW = 2.05
const KEY = { size: 1.5, height: 0.3 }
const HOME = { x: 5.4, z: 1.45, size: 2.2, height: 0.34 }
const TURN = 1.75
const BOARD = { x: 2.75, z: -1.45, slot: 0.182, bar: 0.118, top: 0.1 }
/** Height of one second. The slow request towers over the rest because it really was that much slower. */
const SECOND = 0.125

const lerp = THREE.MathUtils.lerp
const slotX = (slot: number): number => BOARD.x + slot * BOARD.slot

function view(screen: Screen, words: number): View {
  const narrow = screen.width < 1000
  const left = narrow ? 8 : words + 20
  const wide = screen.width - left - (narrow ? 8 : 48)
  const scale = Math.min(wide / 10, (screen.height - (narrow ? 60 : 150)) / 6.5)
  return {
    azimuth: 16,
    elevation: 41,
    scale,
    lane: 0,
    anchorX: (left + (wide - 10 * scale) / 2 + 1.9 * scale) / screen.width,
    anchorY: 0.5 + (1.2 * scale) / screen.height,
  }
}

/** The groove from an assistant's row to Analysor, as corner points. */
const groove = (z: number): THREE.Vector2[] => [
  new THREE.Vector2(KEY.size / 2 + 0.15, z),
  new THREE.Vector2(TURN, z),
  new THREE.Vector2(TURN, HOME.z),
  new THREE.Vector2(HOME.x - HOME.size / 2 - 0.15, HOME.z),
]

interface Strip {
  mesh: THREE.Mesh
  from: number
  length: number
}

/** Flat strips along a groove. `lit` shows only its first part. */
function addStrips(scene: THREE.Scene, z: number, material: THREE.Material, width: number, height: number): { strips: Strip[]; length: number } {
  const corners = groove(z)
  let length = 0
  const strips = corners.slice(1).map((end, index) => {
    const start = corners[index] ?? end
    const distance = start.distanceTo(end)
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, width).translate(0.5, 0, 0).rotateX(-Math.PI / 2), material)
    mesh.position.set(start.x, height, start.y)
    mesh.rotation.y = -Math.atan2(end.y - start.y, end.x - start.x)
    mesh.scale.x = Math.max(distance, 0.001)
    scene.add(mesh)
    const strip = { mesh, from: length, length: distance }
    length += distance
    return strip
  })
  return { strips, length }
}

function pointAlong(z: number, share: number): THREE.Vector2 {
  const corners = groove(z)
  let left = share * corners.slice(1).reduce((sum, end, index) => sum + end.distanceTo(corners[index] ?? end), 0)
  for (const [index, end] of corners.slice(1).entries()) {
    const start = corners[index] ?? end
    const distance = start.distanceTo(end)
    if (left <= distance) return start.clone().lerp(end, distance === 0 ? 0 : left / distance)
    left -= distance
  }
  return corners.at(-1) ?? new THREE.Vector2()
}

/** The board where the recording stands up: one bar for each request, one height for each second. */
function addBoard(studio: Studio, colours: KeyColours): { bars: THREE.InstancedMesh; tower: THREE.Mesh; light: THREE.Mesh } {
  const width = (durations.length - 1) * BOARD.slot + 0.5
  const board = solid(new RoundedBoxGeometry(width, BOARD.top, 0.95, 3, 0.04).translate(0, BOARD.top / 2, 0), metal(colours.key))
  board.position.set(slotX((durations.length - 1) / 2), 0, BOARD.z)
  studio.scene.add(board)
  const red = metal(colours.slow)
  // A little light of its own, so the red never looks brown in the shade.
  red.emissive.set(colours.slow)
  red.emissiveIntensity = 0.12
  // One bar of height 1 stands for all of them. The red one flies, so it is on its own.
  const shape = new THREE.BoxGeometry(BOARD.bar, 1, 0.5).translate(0, 0.5, 0)
  const bars = new THREE.InstancedMesh(shape, metal(colours.bar), durations.length)
  bars.castShadow = bars.receiveShadow = true
  bars.frustumCulled = false
  const tower = solid(shape, red)
  studio.scene.add(bars, tower)
  const light = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 1.5, 1.05).translate(0, 0.75, 0),
    new THREE.MeshBasicMaterial({ color: colours.light, transparent: true, opacity: 0.55, depthWrite: false }),
  )
  light.position.set(0, BOARD.top, BOARD.z)
  studio.scene.add(light)
  return { bars, tower, light }
}

/** Lifts the red bar off the board, tips it over, and lands it beside the assistant. */
function poseFlight(tower: THREE.Mesh, flight: number, row: number): void {
  const size = lerp(1, 0.5, flight)
  const landing = KEY.size / 2 + 0.3
  tower.position.set(lerp(tower.position.x, landing, flight), lerp(tower.position.y, 0.1, flight) + Math.sin(flight * Math.PI) * 1.5, lerp(BOARD.z, row, flight))
  tower.rotation.z = (-Math.PI / 2) * flight
  tower.scale.set(lerp(1, 1.9, flight), tower.scale.y * size, lerp(1, 0.62, flight))
}

export async function createAssistantScene(canvas: HTMLCanvasElement, colours: KeyColours): Promise<AssistantScene> {
  const studio = createStudio(canvas, colours.plate, new THREE.Vector3(4, 0, 0), 7.4)
  const { scene } = studio
  await pause()
  const rows = [-ROW, 0, ROW]
  const inks = [colours.claude, colours.onDark, colours.onDark]
  const keys = [claude, cursor, opencode].map((logo, index) => {
    const key = createKey(KEY.size, KEY.height, colours.key, colours.light)
    key.cap.add(printedLogo(logo, inks[index] ?? colours.onDark, KEY.size * 0.56, KEY.height))
    key.group.position.z = rows[index] ?? 0
    scene.add(key.group)
    return key
  })
  const home = createKey(HOME.size, HOME.height, colours.accent, colours.light)
  home.group.position.set(HOME.x, 0, HOME.z)
  const mark = printedBars(home.cap, HOME.size, HOME.height, colours.onDark)
  scene.add(home.group)

  const dark = new THREE.MeshLambertMaterial({ color: colours.line })
  const bright = flat(colours.light)
  for (const row of rows) addStrips(scene, row, dark, 0.035, 0.004)
  const trails = rows.map((row) => addStrips(scene, row, bright, 0.05, 0.008))
  const { bars, tower, light } = addBoard(studio, colours)
  const matrix = new THREE.Matrix4()
  const question = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.12, 0.34, 4, 0.05).translate(0, 0.07, 0), flat(colours.onDark))
  question.castShadow = true
  scene.add(question)
  await pause()
  studio.addReflections(0.5)
  await pause()

  const showBars = (time: number): void => {
    durations.forEach((seconds, index) => {
      const pose = barAt(index, time)
      const height = Math.max(seconds * SECOND, 0.05) * pose.height
      if (index === slowLane) {
        tower.position.set(slotX(pose.slot), BOARD.top + pose.lift, BOARD.z)
        tower.scale.set(1, Math.max(height, 0.001), 1)
        tower.visible = height > 0
      }
      const width = index === slowLane || height <= 0 ? 0 : 1
      bars.setMatrixAt(index, matrix.makeScale(width, height, width).setPosition(slotX(pose.slot), BOARD.top + pose.lift, BOARD.z))
    })
    bars.instanceMatrix.needsUpdate = true
  }
  const showQuestion = ({ at, size }: Exchange['question'], row: number): void => {
    const { x, y } = pointAlong(row, at)
    question.position.set(x, 0, y)
    question.scale.setScalar(Math.max(size, 0.001))
    question.visible = size > 0
  }
  const showTrail = (assistant: number, lit: number): void => {
    trails.forEach(({ strips, length }, index) => {
      for (const { mesh, from, length: own } of strips) {
        const visible = index === assistant ? Math.min(Math.max(lit * length - from, 0), own) : 0
        mesh.visible = visible > 0
        mesh.scale.x = Math.max(visible, 0.001)
      }
    })
  }

  return {
    resize(screen, left) {
      studio.resize(screen)
      studio.aim(view(screen, left))
    },
    show(assistant, time) {
      const exchange = exchangeAt(time)
      const row = rows[assistant] ?? 0
      keys.forEach(({ cap, ring }, index) => {
        cap.position.y = index === assistant ? exchange.assistant : 0
        ring.visible = index === assistant
      })
      home.cap.position.y = exchange.analysor
      home.ring.visible = exchange.speaker === 'analysor'
      showQuestion(exchange.question, row)
      showTrail(assistant, exchange.trail)
      showBars(time)
      poseFlight(tower, exchange.flight, row)
      light.visible = exchange.scan !== null
      light.position.x = slotX((exchange.scan ?? 0) * (durations.length + 3) - 2)
      const busy = exchange.scan === null ? 0 : Math.sin(exchange.scan * Math.PI)
      mark.forEach((bar, index) => (bar.scale.x = 1 - busy * (0.35 + 0.35 * Math.sin(time * 12 + index * 2.1))))
      studio.changed()
      return exchange
    },
    step: studio.step,
    rehearse: studio.rehearse,
    rest: studio.rest,
    bubble: (speaker) => (speaker === 'assistant' ? studio.project(-0.2, KEY.height, -ROW - KEY.size / 2 - 0.2) : studio.project(HOME.x, 0, HOME.z + HOME.size / 2 + 0.2)),
    pick(point) {
      const ray = studio.ray(point)
      const index = keys.findIndex(({ group }) => ray.intersectObject(group, true).length > 0)
      return index < 0 ? null : index
    },
  }
}
