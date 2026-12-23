import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export interface Key {
  /** Stays on the plate. */
  group: THREE.Group
  /** The part that is pressed or jumps. */
  cap: THREE.Group
  /** A line of light on the plate around the key. */
  ring: THREE.Mesh
}

/** Anodised metal: dark, smooth, and bright only where it catches the light. */
export const metal = (colour: string): THREE.MeshPhysicalMaterial =>
  new THREE.MeshPhysicalMaterial({ color: colour, metalness: 0.5, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.18 })

/** Colour that is printed or lit, so light and shadow leave it alone. */
export const flat = (colour: string): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: colour })

export function solid(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

function roundedSquare(size: number, radius: number): THREE.Shape {
  const half = size / 2
  const shape = new THREE.Shape()
  shape.moveTo(-half + radius, -half)
  shape.lineTo(half - radius, -half).absarc(half - radius, -half + radius, radius, -Math.PI / 2, 0, false)
  shape.lineTo(half, half - radius).absarc(half - radius, half - radius, radius, 0, Math.PI / 2, false)
  shape.lineTo(-half + radius, half).absarc(-half + radius, half - radius, radius, Math.PI / 2, Math.PI, false)
  shape.lineTo(-half, -half + radius).absarc(-half + radius, -half + radius, radius, Math.PI, Math.PI * 1.5, false)
  return shape
}

function createRing(size: number, colour: string): THREE.Mesh {
  const outer = roundedSquare(size + 0.26, 0.2)
  outer.holes.push(roundedSquare(size + 0.18, 0.17))
  const ring = new THREE.Mesh(new THREE.ShapeGeometry(outer, 8).rotateX(-Math.PI / 2), flat(colour))
  ring.position.y = 0.006
  return ring
}

/** A slab of metal with crisp edges, and a ring of light for when it is in use. */
export function createKey(size: number, height: number, colour: string, light: string): Key {
  const group = new THREE.Group()
  const cap = new THREE.Group()
  const ring = createRing(size, light)
  cap.add(solid(new RoundedBoxGeometry(size, height, size, 4, 0.07).translate(0, height / 2, 0), metal(colour)))
  group.add(cap, ring)
  return { group, cap, ring }
}

const LOGO_PIXELS = 512

/** A 24 by 24 logo, printed on top of a key. The browser draws the outline, so no 3D shape has to be built from it. */
export function printedLogo(svg: string, colour: string, size: number, top: number): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = LOGO_PIXELS
  const context = canvas.getContext('2d')
  if (!context) throw new Error('2D canvas is unavailable')
  context.scale(LOGO_PIXELS / 24, LOGO_PIXELS / 24)
  context.fillStyle = colour
  for (const [, outline] of svg.matchAll(/ d="([^"]+)"/g)) context.fill(new Path2D(outline))
  const ink = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false })
  if (ink.map) Object.assign(ink.map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 })
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), ink)
  logo.position.y = top + 0.006
  return logo
}

/** Analysor's own mark: three bars, which change length while it works. */
export function printedBars(cap: THREE.Group, size: number, top: number, colour: string): THREE.Mesh[] {
  const unit = size / 32
  return [
    { x: 6, y: 8, width: 20, strength: 1 },
    { x: 10, y: 14, width: 12, strength: 0.75 },
    { x: 14, y: 20, width: 12, strength: 0.5 },
  ].map(({ x, y, width, strength }) => {
    const ink = flat(colour)
    ink.transparent = true
    ink.opacity = strength
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(width * unit, 4 * unit).translate((width * unit) / 2, 0, 0).rotateX(-Math.PI / 2), ink)
    bar.position.set((x - 16) * unit, top + 0.006, (y + 2 - 16) * unit)
    cap.add(bar)
    return bar
  })
}
