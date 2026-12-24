export const stairs = { x: 3.25, width: 2.24, bottom: 1.8, top: -1.8, rise: 2.4, steps: 18 }
export type Floor = 1 | 2
type Point = { x: number; z: number }

export function stepStairs(floor: Floor, onStairs: boolean, prev: Point, next: Point):
  { floor: Floor; onStairs: boolean; y: number } {
  const { x, width, bottom, top, rise } = stairs
  if (!onStairs) {
    // Only crossing the open end on the current floor starts a climb or descent.
    const entering = floor === 1
      ? prev.z >= bottom && next.z < bottom
      : prev.z <= top && next.z > top
    if (!entering || Math.abs(prev.x - x) >= width / 2 || Math.abs(next.x - x) >= width / 2) {
      return { floor, onStairs: false, y: floor === 1 ? 0 : rise }
    }
  }

  // Rapier keeps the capsule between the rails. Keep the departure floor until landing.
  if (next.z <= top) return { floor: 2, onStairs: false, y: rise }
  if (next.z >= bottom) return { floor: 1, onStairs: false, y: 0 }
  return { floor, onStairs: true, y: (bottom - next.z) / (bottom - top) * rise }
}
