import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { Screen, View } from '../story/pose'
import { Accumulator } from './accumulator'
import { pause } from '../ui/pause'
import { aimCamera } from './camera'
import { CONTEXT } from './context'
import { createLights } from './lights'
import { graniteTexture } from './texture'

export interface Point {
  x: number
  y: number
}

/** The stone plate, the light and the camera that every scene shares. */
export interface Studio {
  scene: THREE.Scene
  camera: THREE.OrthographicCamera
  resize: (screen: Screen) => void
  aim: (view: View) => void
  /** Call after moving anything, so the picture is drawn again. */
  changed: () => void
  /** Draws one more sample. Returns false once the picture has settled. */
  step: () => boolean
  /** Builds the shaders ahead of the first frame, without holding up the page. */
  prepare: () => Promise<void>
  /** Prepares and draws once unseen, so that nothing is left to set up when the visitor scrolls here. */
  rehearse: () => Promise<void>
  /** Gives back graphics memory while nobody can see the scene. */
  rest: () => void
  /** Moves the area that casts shadows. */
  light: (centre: THREE.Vector3, reach: number) => void
  /** Gives everything made of metal so far a softly lit room to reflect. */
  addReflections: (strength: number) => void
  /** Screen position, in CSS pixels, of a point in the scene. */
  project: (x: number, y: number, z: number) => Point
  /** The line of sight through a point on the screen, in CSS pixels. */
  ray: (point: Point) => THREE.Raycaster
}

export function createStudio(canvas: HTMLCanvasElement, plateColour: string, centre: THREE.Vector3, reach: number): Studio {
  const renderer = new THREE.WebGLRenderer({ canvas, ...CONTEXT })
  renderer.shadowMap.enabled = true
  // Checking makes the page wait for the graphics card, and only helps whoever is writing a shader.
  renderer.debug.checkShaderErrors = import.meta.env.DEV
  const accumulator = new Accumulator(renderer)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(plateColour)
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400)
  const lights = createLights(scene, centre, reach)
  let screen: Screen = { width: 1, height: 1 }
  // Reused, because labels ask for dozens of points in every frame.
  const point = new THREE.Vector3()
  const pointer = new THREE.Vector2()
  const caster = new THREE.Raycaster()

  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2),
    // Lambert, because even a faint sheen would wash the dark stone out to grey.
    new THREE.MeshLambertMaterial({ color: plateColour, map: graniteTexture() }),
  )
  plate.receiveShadow = true
  scene.add(plate)

  const draw = (): void => {
    lights.sample(accumulator.samples)
    accumulator.add(scene, camera)
  }

  return {
    scene,
    camera,
    resize(next) {
      if (next.width === screen.width && next.height === screen.height && renderer.getPixelRatio() === Math.min(devicePixelRatio, 2)) return
      screen = next
      const ratio = Math.min(devicePixelRatio, 2)
      renderer.setPixelRatio(ratio)
      renderer.setSize(screen.width, screen.height, false)
      accumulator.resize(screen.width * ratio, screen.height * ratio, ratio)
    },
    aim(view) {
      aimCamera(camera, view, screen)
      accumulator.reset()
    },
    changed: () => accumulator.reset(),
    step() {
      if (accumulator.settled) return false
      draw()
      return true
    },
    prepare: () => accumulator.prepare(scene, camera),
    async rehearse() {
      await accumulator.prepare(scene, camera)
      // Once in motion and once at rest: the graphics card finishes its setup during the first drawing of each kind.
      for (let kind = 0; kind < 2; kind++) {
        await pause()
        draw()
      }
      accumulator.reset()
    },
    rest: () => accumulator.release(),
    light: lights.frame,
    addReflections(strength) {
      const generator = new THREE.PMREMGenerator(renderer)
      const room = generator.fromScene(new RoomEnvironment(), 0.03).texture
      // Set on each material, because a room for the whole scene would also brighten the dark stone.
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshPhysicalMaterial)) return
        object.material.envMap = room
        object.material.envMapIntensity = strength
      })
      generator.dispose()
    },
    ray({ x, y }) {
      caster.setFromCamera(pointer.set((x / screen.width) * 2 - 1, 1 - (y / screen.height) * 2), camera)
      return caster
    },
    project(x, y, z) {
      point.set(x, y, z).project(camera)
      return { x: ((point.x + 1) / 2) * screen.width, y: ((1 - point.y) / 2) * screen.height }
    },
  }
}
