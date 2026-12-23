import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { MotionQuality } from './quality'
import { sequence } from './sequence'

const MAX_SAMPLES = 64
/** Pixels drawn for each CSS pixel while things move. More could not be seen in motion. */
const MOTION_DENSITY = 1.5

/** Colours in half the memory of the average's own format, and still finer than any screen can show. */
const COMPACT = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } as const

const VERTEX = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

const BLEND = `uniform sampler2D frame; uniform float weight; varying vec2 vUv;
void main() { gl_FragColor = vec4(texture2D(frame, vUv).rgb, weight); }`

// Dithering hides banding in the plate's very dark gradient.
const PRESENT = `uniform sampler2D first; uniform sampler2D sum; uniform float calm; uniform float scale; varying vec2 vUv;
float noise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  gl_FragColor = vec4(mix(texture2D(first, vUv * scale).rgb, texture2D(sum, vUv).rgb, calm), 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (noise(gl_FragCoord.xy) - 0.5) / 160.0;
}`

/** Averages many frames, each lit from a slightly different place, into one softly lit picture. */
export class Accumulator {
  samples = 0
  private readonly renderer: THREE.WebGLRenderer
  private readonly quality = new MotionQuality()
  /** What shows during motion. Four samples per pixel keep its edges smooth, since it is on screen for one frame. Nobody reads its depth. */
  private readonly motion = new THREE.WebGLRenderTarget(1, 1, { ...COMPACT, samples: 4, resolveDepthBuffer: false })
  /** One of the frames that are averaged. Averaging smooths its edges, so it needs no extra samples of its own. */
  private readonly frame = new THREE.WebGLRenderTarget(1, 1, COMPACT)
  private readonly sum = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })
  private readonly weight = { value: 1 }
  private readonly calm = { value: 0 }
  private readonly scale = { value: 1 }
  private readonly blendQuad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: BLEND,
      uniforms: { frame: { value: this.frame.texture }, weight: this.weight },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  )
  private readonly presentQuad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: PRESENT,
      uniforms: { first: { value: this.motion.texture }, sum: { value: this.sum.texture }, calm: this.calm, scale: this.scale },
      depthTest: false,
      depthWrite: false,
    }),
  )

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer
    renderer.autoClear = false
  }

  get settled(): boolean {
    return this.samples >= MAX_SAMPLES
  }

  reset(): void {
    this.samples = 0
  }

  resize(width: number, height: number, density: number): void {
    const share = Math.min(MOTION_DENSITY / density, 1)
    this.motion.setSize(Math.round(width * share), Math.round(height * share))
    this.frame.setSize(width, height)
    this.sum.setSize(width, height)
    this.reset()
  }

  /** Builds the scene's shaders without holding up the page. */
  async prepare(scene: THREE.Scene, camera: THREE.Camera): Promise<void> {
    this.renderer.setRenderTarget(this.motion)
    const ready = this.renderer.compileAsync(scene, camera)
    this.renderer.setRenderTarget(null)
    await ready
  }

  /** Gives back the graphics memory. The canvas keeps its picture, and the next frame asks for memory again. */
  release(): void {
    if (!this.settled) this.reset()
    for (const target of [this.motion, this.frame, this.sum]) target.dispose()
  }

  add(scene: THREE.Scene, camera: THREE.OrthographicCamera): void {
    if (this.samples === 0) this.drawMotion(scene, camera)
    else this.addSample(scene, camera)
    this.samples += 1
    this.calm.value = THREE.MathUtils.smoothstep(this.samples, 4, MAX_SAMPLES)
    this.renderer.setRenderTarget(null)
    this.presentQuad.render(this.renderer)
  }

  private drawMotion(scene: THREE.Scene, camera: THREE.OrthographicCamera): void {
    const { motion, quality } = this
    quality.frame(performance.now())
    this.scale.value = quality.scale
    motion.viewport.set(0, 0, Math.round(motion.width * quality.scale), Math.round(motion.height * quality.scale))
    this.draw(motion, scene, camera)
  }

  /** Shifts the camera by less than a pixel for each sample, which also smooths edges. */
  private addSample(scene: THREE.Scene, camera: THREE.OrthographicCamera): void {
    const { width, height } = this.frame
    const [x, y] = sequence(this.samples)
    camera.setViewOffset(width, height, x - 0.5, y - 0.5, width, height)
    this.draw(this.frame, scene, camera)
    camera.clearViewOffset()
    this.weight.value = 1 / this.samples
    this.renderer.setRenderTarget(this.sum)
    this.blendQuad.render(this.renderer)
  }

  private draw(target: THREE.WebGLRenderTarget, scene: THREE.Scene, camera: THREE.OrthographicCamera): void {
    this.renderer.setRenderTarget(target)
    this.renderer.clear()
    this.renderer.render(scene, camera)
  }
}
