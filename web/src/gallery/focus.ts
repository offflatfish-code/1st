import { Quaternion, Vector3, type OrthographicCamera } from 'three'
import type { Slot } from '../world/rooms'
import type { Size } from './useImageZoom'

// A frame press is either a tap or a camera drag, never both.
export const tapTolerance = 6

export function contain(image: Size, box: Size): Size {
  const ratio = Math.min(box.width / image.width, box.height / image.height)
  return { width: ratio * image.width, height: ratio * image.height }
}

// Use identical margins in the WebGL landing frame and the HTML reader.
export function readingArea({ width, height }: Size): Size {
  const side = Math.min(56, Math.round(width * 0.055))
  const top = Math.min(height < 520 ? 62 : 96, Math.round(height * 0.18))
  return { width: width - 2 * side, height: height - 2 * top }
}

export function captureCamera(cam: OrthographicCamera) {
  return { position: cam.position.clone(), rotation: cam.quaternion.clone(), zoom: cam.zoom }
}

const up = new Vector3(0, 1, 0)
export function alignCamera(
  cam: OrthographicCamera, origin: ReturnType<typeof captureCamera>, slot: Slot,
  image: Size, viewport: Size, progress: number,
) {
  if (progress <= 0) {
    cam.position.copy(origin.position)
    cam.quaternion.copy(origin.rotation)
    cam.zoom = origin.zoom
  } else {
    const frame = contain(image, slot)
    const finish = contain(image, readingArea(viewport)).height / frame.height
    const goal = new Quaternion().setFromAxisAngle(up, slot.yaw)
    cam.quaternion.copy(origin.rotation).slerp(goal, progress)
    cam.zoom = origin.zoom * Math.pow(finish / origin.zoom, progress)
    // Keep the selected work on a straight screen-space path as the lens turns.
    // A simple world-space lerp would push a side frame off screen mid-flight.
    const center = new Vector3(...slot.center)
    const offset = center.clone().sub(origin.position).applyQuaternion(origin.rotation.clone().invert())
    const slide = (1 - progress) * origin.zoom / cam.zoom
    offset.set(offset.x * slide, offset.y * slide, offset.z * (1 - progress) - 1.2 * progress)
    cam.position.copy(center).sub(offset.applyQuaternion(cam.quaternion))
  }
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
}
