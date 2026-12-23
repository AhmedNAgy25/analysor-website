import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const ROUNDING = 0.028
/** Shorter than this, the two rounded ends would cut into each other. */
const SHORTEST = 0.06

export interface Blocks {
  move: (index: number, x: number, y: number, z: number) => void
  /** Sets a block's length. A block without any length is hidden. */
  stretch: (index: number, seconds: number) => void
  paint: (index: number, colour: THREE.Color) => void
  /** The block nearest to the eye under a ray, if any. */
  hit: (ray: THREE.Raycaster) => number | null
}

/** Lets one shape stand for blocks of every length: its right end moves, and its rounded corners keep their form. */
function stretchable<T extends THREE.Material>(material: T, thickness: number): T {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float stretch;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.x += step(${(thickness / 2).toFixed(4)}, position.x) * stretch;`)
  }
  return material
}

/** Rounded blocks that begin at zero and stand on the plate, all drawn in one go. */
export function createBlocks(scene: THREE.Scene, lengths: readonly number[], thickness: number): Blocks {
  const shape = new RoundedBoxGeometry(thickness, thickness, thickness, 2, ROUNDING).translate(thickness / 2, thickness / 2, 0)
  const stretches = new THREE.InstancedBufferAttribute(new Float32Array(lengths.length), 1)
  shape.setAttribute('stretch', stretches)
  const mesh = new THREE.InstancedMesh(shape, stretchable(new THREE.MeshStandardMaterial({ roughness: 0.6 }), thickness), lengths.length)
  mesh.customDepthMaterial = stretchable(new THREE.MeshDepthMaterial(), thickness)
  mesh.castShadow = mesh.receiveShadow = true
  // The library only knows the unstretched shape, so it cannot tell what is off screen.
  mesh.frustumCulled = false
  scene.add(mesh)

  const matrices = mesh.instanceMatrix
  const box = new THREE.Box3()
  const point = new THREE.Vector3()
  const lengthOf = (index: number): number => stretches.getX(index) + thickness
  const blocks: Blocks = {
    move(index, x, y, z) {
      matrices.array.set([x, y, z], index * 16 + 12)
      matrices.needsUpdate = true
    },
    stretch(index, seconds) {
      const size = seconds > 0 ? 1 : 0
      for (const diagonal of [0, 5, 10]) matrices.array[index * 16 + diagonal] = size
      matrices.array[index * 16 + 15] = 1
      stretches.setX(index, Math.max(seconds, SHORTEST) - thickness)
      matrices.needsUpdate = stretches.needsUpdate = true
    },
    paint(index, colour) {
      mesh.setColorAt(index, colour)
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    },
    hit({ ray }) {
      let nearest = Infinity
      let found: number | null = null
      for (let index = 0; index < lengths.length; index++) {
        const at = index * 16
        if (matrices.array[at] === 0) continue
        const [x = 0, y = 0, z = 0] = matrices.array.slice(at + 12, at + 15)
        box.min.set(x, y, z - thickness / 2)
        box.max.set(x + lengthOf(index), y + thickness, z + thickness / 2)
        const distance = ray.intersectBox(box, point)?.distanceTo(ray.origin) ?? Infinity
        if (distance < nearest) [nearest, found] = [distance, index]
      }
      return found
    },
  }
  lengths.forEach((seconds, index) => blocks.stretch(index, seconds))
  return blocks
}
