import * as THREE from 'three'
import { LANE, type Screen, type View } from '../story/pose'

/** Always orthographic: perspective would make equal times look unequal. */
export function aimCamera(camera: THREE.OrthographicCamera, view: View, screen: Screen): void {
  const width = screen.width / view.scale
  const height = screen.height / view.scale
  camera.left = -view.anchorX * width
  camera.right = camera.left + width
  camera.top = view.anchorY * height
  camera.bottom = camera.top - height
  camera.rotation.set(
    -THREE.MathUtils.degToRad(view.elevation),
    -THREE.MathUtils.degToRad(view.azimuth),
    0,
    'YXZ',
  )
  camera.position.set(0, 0, 1).applyEuler(camera.rotation).multiplyScalar(150)
  camera.position.z += view.lane * LANE
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
}
