import type { Floor } from './stairs'

export type Room = 'campus' | 'hall' | 'studio'
export type Pose = {
  x: number; y: number; z: number; facing: number
  yaw: number; pitch: number; zoom: number
}
export type Footprint = [x: number, z: number, width: number, depth: number]

// A slot describes the hanging surface. Its content can change independently.
export type Slot = {
  id: string
  center: [number, number, number]
  yaw: number
  width: number
  height: number
}
export const studioSlots: Slot[] = Array.from({ length: 4 }, (_, i) => ({
  id: 'studio-north-' + (i + 1),
  center: [-1.89 + 1.826 * i, 1.694, -2.44],
  yaw: 0, width: 1.076, height: 1.422,
}))

// Temporary web units. 1H is the height of the stand-in character.
// Forward is -Z. The hall has two levels in the same coordinate space.
export const rooms = {
  campus: {
    label: '学院入口', action: '进入学院', to: 'hall',
    spawn: { x: 0.6, y: 0, z: 2.65, facing: 0.22, yaw: 0.245, pitch: 0.42, zoom: 1 },
    door: [0, 0.36],
    obstacles: [
      [0, -1.6, 12, 3.2], [0, 0.18, 1.46, 0.36],
      ...[-1, 1].flatMap<Footprint>(s => [
        [s * 1.84, 0.93, 0.58, 1.55], [s * 5.05, 0.56, 1.28, 1.08],
        [s * 2.45, 0.13, 0.55, 0.26],
      ]),
    ],
    bounds: [-5.84, 5.84, 0, 4.3],
  },
  hall: {
    label: '大厅', action: '进入教室', to: 'studio',
    spawn: { x: 0, y: 0, z: 2.85, facing: 0, yaw: 0, pitch: 0.57, zoom: 1 },
    door: [-2.55, -3.65],
    obstacles: [
      [-4.37, -3.04, 0.85, 0.83], [0.17, -3.15, 2.04, 0.67],
      [-4.38, 2.92, 0.84, 0.88],
    ],
    bounds: [-5, 4.37, -3.65, 3.65],
  },
  studio: {
    label: '教室', action: '返回大厅', to: 'hall',
    spawn: { x: 0.1, y: 0, z: 2.25, facing: 0, yaw: -0.24, pitch: 0.5, zoom: 1 },
    door: [-3.85, -2.6],
    obstacles: [
      [0, 0.25, 2.8, 0.82], [3.5, -1.52, 1.55, 0.78],
      [4.46, 2.25, 0.75, 0.75], [-4.46, 2.25, 0.75, 0.75],
    ],
    bounds: [-4.95, 4.95, -2.28, 3.6],
  },
} satisfies Record<Room, {
  label: string; action: string; to: Room; spawn: Pose; door: [number, number]
  obstacles: Footprint[]; bounds: [number, number, number, number]
}>

export const floorName = (floor: Floor) => floor === 1 ? '一楼' : '二楼'
export const roomName = (floor: Floor) => floor + '01 教室'
export const exitDoor: [number, number] = [0, rooms.hall.bounds[3]]

// Hall shortcuts are deliberately local. A distant door can still be selected
// explicitly by pointer or keyboard focus. Neither is available mid-flight.
export function nearbyDoor(pose: Pose, floor: Floor): Room | null {
  const near = ([x, z]: [number, number]) => Math.hypot(pose.x - x, pose.z - z) <= 1.52
  if (near(rooms.hall.door)) return 'studio'
  if (floor === 1 && near(exitDoor)) return 'campus'
  return null
}
