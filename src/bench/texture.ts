import * as THREE from 'three'
import { sequence } from './sequence'

function paint(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('2D canvas is unavailable')
  draw(context)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 16
  return texture
}

const STONE_SIZE = 1024
const STONE_GREY = 205

/** Written straight into memory. Asking the canvas for 26,000 little squares takes many times longer. */
function paintStone(context: CanvasRenderingContext2D): void {
  const image = context.createImageData(STONE_SIZE, STONE_SIZE)
  const pixels = new Uint32Array(image.data.buffer)
  // The same byte for red, green and blue, and full opacity.
  const grey = (shade: number): number => (255 << 24) | (shade << 16) | (shade << 8) | shade
  pixels.fill(grey(STONE_GREY))
  for (let grain = 0; grain < 26000; grain++) {
    const [x, y] = sequence(grain)
    const shade = ((grain * 7919) % 256) * 0.2
    const width = Math.round(0.6 + ((grain * 31) % 17) / 9)
    const corner = Math.floor(y * STONE_SIZE) * STONE_SIZE + Math.floor(x * STONE_SIZE)
    for (let row = 0; row < width; row++) {
      for (let column = 0; column < width; column++) {
        const at = (corner + row * STONE_SIZE + column) % pixels.length
        pixels[at] = grey(Math.round(((pixels[at] ?? 0) & 0xff) * 0.8 + shade))
      }
    }
  }
  context.putImageData(image, 0, 0)
}

let stone: THREE.CanvasTexture | null = null

/** Fine pale and dark grains, so the plate reads as stone instead of flat colour. Painted once and shared by every scene. */
export function graniteTexture(): THREE.CanvasTexture {
  if (stone) return stone
  stone = paint(STONE_SIZE, STONE_SIZE, paintStone)
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping
  stone.repeat.set(26, 26)
  return stone
}

/** Second marks, engraved in the plate along the slow block. */
export function rulerTexture(ink: string, seconds: number): THREE.CanvasTexture {
  return paint(4096, 256, (context) => {
    const unit = 4096 / seconds
    context.fillStyle = ink
    context.font = '500 74px "JetBrains Mono Variable", monospace'
    for (let second = 0; second < seconds; second++) {
      const major = second % 5 === 0
      context.globalAlpha = major ? 1 : 0.55
      context.fillRect(second * unit, 0, 5, major ? 92 : 46)
      if (major) context.fillText(`${second}s`, second * unit + 20, 150)
    }
  })
}
