import * as THREE from 'three'
import { sequence } from './sequence'

const KEY_INTENSITY = 3.1
const SKY_INTENSITY = 2.1
const KEY_DIRECTION = new THREE.Vector3(-0.74, 0.5, -0.36).normalize()
const OVERHEAD = new THREE.Vector3(0.2, 0.9, 0.4).normalize()

export interface Lights {
  /** Moves the lamps for one sample. Sample 0 is a good average on its own, for use while things move. */
  sample: (index: number) => void
  /** `reach` is half the width of the area that casts shadows. */
  frame: (centre: THREE.Vector3, reach: number) => void
}

function shadowLight(scene: THREE.Scene): THREE.DirectionalLight {
  const light = new THREE.DirectionalLight(0xffffff)
  light.castShadow = true
  light.shadow.mapSize.set(2048, 2048)
  light.shadow.bias = -0.0004
  light.shadow.normalBias = 0.012
  light.shadow.camera.near = 1
  light.shadow.camera.far = 130
  scene.add(light, light.target)
  return light
}

function skyDirection(index: number): THREE.Vector3 {
  const [u, v] = sequence(index)
  const radius = Math.sqrt(u) * 0.96
  const angle = v * Math.PI * 2
  return new THREE.Vector3(radius * Math.cos(angle), Math.sqrt(1 - radius * radius), radius * Math.sin(angle))
}

function keyDirection(index: number): THREE.Vector3 {
  const [u, v] = sequence(index + 17)
  return KEY_DIRECTION.clone().add(new THREE.Vector3(u - 0.5, 0, v - 0.5).multiplyScalar(0.3)).normalize()
}

export function createLights(scene: THREE.Scene, start: THREE.Vector3, startReach: number): Lights {
  const key = shadowLight(scene)
  const sky = shadowLight(scene)
  const centre = start.clone()
  key.intensity = KEY_INTENSITY
  const aim = (light: THREE.DirectionalLight, direction: THREE.Vector3): void => {
    light.position.copy(centre).addScaledVector(direction, 60)
  }
  const frame = (next: THREE.Vector3, reach: number): void => {
    centre.copy(next)
    for (const light of [key, sky]) {
      light.target.position.copy(centre)
      const camera = light.shadow.camera
      camera.left = camera.bottom = -reach
      camera.right = camera.top = reach
      camera.updateProjectionMatrix()
    }
  }
  frame(start, startReach)
  return {
    frame,
    sample(index) {
      sky.intensity = index === 0 ? SKY_INTENSITY * 0.72 : SKY_INTENSITY
      aim(key, index === 0 ? KEY_DIRECTION : keyDirection(index))
      aim(sky, index === 0 ? OVERHEAD : skyDirection(index))
    },
  }
}
