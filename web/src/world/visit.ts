import { create } from 'zustand'
import { rooms, studioSlots, type Pose, type Room, type Slot } from './rooms'
import type { Floor } from './stairs'
import type { Work } from '../gallery/works'
import { buildCatalogue, courses, coursesOn, studioWorkIds, type Course } from '../gallery/exhibition'
import { releaseWork, type LocalWork, type LocalWorks } from '../gallery/localWorks'
import { clearHistory, loadHistory, observeHistory, saveRecord, type BrowseHistory } from '../gallery/seenWorks'
import type { Axis } from '../player/movement'

type Wall = { id: string; page: number; order: string[] }
export type Viewing = {
  slot: Slot
  work: Work
  letterId?: string
  phase: 'entering' | 'reading' | 'leaving'
  transition: { progress: number }
  origin: { pose: Pose; wall: Wall }
}

type Visit = BrowseHistory & {
  room: Room
  // Live animation data changes per frame without re-rendering React.
  pose: Pose
  // Smoothed framing can still differ from the player's target when a door opens.
  tracking: Pose
  cameraHistory: Pose[]
  input: Axis
  saved: Pose | null
  hallSaved: Pose | null
  floor: Floor
  onStairs: boolean
  passage: Room | null
  wall: Wall
  catalogue: ReturnType<typeof buildCatalogue>
  restoreLocal: (local: LocalWorks) => void
  changeLocal: (course: Course, next?: LocalWork, playFilm?: boolean) => void
  hanging: LocalWork | null
  finishHanging: () => void
  markSeen: (id: string) => void
  resetSeen: () => boolean
  viewing: Viewing | null
  openWork: (slotId: string) => void
  openLetter: (workId: string, letterId: string) => boolean
  startReading: () => void
  closeWork: () => void
  finishReturn: () => void
  setStairState: (floor: Floor, onStairs: boolean) => void
  beginPassage: (target: Room) => void
  travel: (target: Room) => void
  resetCamera: () => void
}

const initialHistory = loadHistory()
const initialCatalogue = buildCatalogue({}, initialHistory.seen)

function studioWall(floor: Floor, catalogue = initialCatalogue): Wall {
  return { id: floor + '01-north', page: 1, order: catalogue.hang(floor) }
}

function canTravel({ room, floor, onStairs, viewing, hanging }: Visit, target: Room) {
  if (viewing || hanging || onStairs) return false
  if (room === 'hall') return target === 'studio' || (target === 'campus' && floor === 1)
  return target === 'hall'
}

export const useVisit = create<Visit>((set, get) => ({
  room: 'campus',
  pose: { ...rooms.campus.spawn },
  tracking: { ...rooms.campus.spawn },
  cameraHistory: [],
  input: { x: 0, z: 0 },
  saved: null,
  hallSaved: null,
  floor: 1,
  onStairs: false,
  passage: null,
  wall: studioWall(1),
  ...initialHistory,
  catalogue: initialCatalogue,
  restoreLocal(local) {
    const { catalogue: old, floor, seen } = get()
    const catalogue = buildCatalogue(local, seen, old === initialCatalogue ? undefined : old.layouts)
    set({ catalogue, wall: studioWall(floor, catalogue) })
    for (const work of Object.values(old.local)) {
      if (work !== local[work.course]) releaseWork(work)
    }
  },
  hanging: null,
  finishHanging: () => set({ hanging: null }),
  changeLocal(course, next, playFilm = false) {
    const { room, floor, viewing, passage, catalogue: old, visits, wall, hanging } = get()
    if (room !== 'studio' || viewing || passage || hanging || !coursesOn(floor).includes(course)) return
    const previous = old.local[course]
    const local = { ...old.local }
    if (next) local[course] = next
    else delete local[course]
    const catalogue = buildCatalogue(local, get().seen, old.layouts)
    // Editing inside a room doesn't announce the visitor's own change on the way out.
    const ids = new Set(studioWorkIds(floor, catalogue.items))
    saveRecord(floor, ids)
    set({
      catalogue, wall: { ...wall, order: catalogue.hang(floor) }, visits: { ...visits, [floor]: ids },
      // Metadata edits retain the same work id. Only a newly committed print gets the film.
      hanging: playFilm && next && next.id !== previous?.id ? next : null,
    })
    if (previous && previous !== next) releaseWork(previous)
  },
  markSeen(id) {
    const { viewing, seen } = get()
    // A late decode or a cancelled approach cannot count as a visit.
    if (viewing?.phase !== 'reading' || viewing.work.id !== id || seen.has(id)) return
    const updated = new Set(seen).add(id)
    saveRecord('seen', updated)
    set({ seen: updated })
  },
  resetSeen() {
    const saved = clearHistory()
    set({ seen: new Set(), visits: { 1: new Set(), 2: new Set() } })
    return saved
  },
  viewing: null,
  openWork(slotId) {
    const { pose, wall, room, viewing, passage, input } = get()
    if (viewing || passage || get().hanging || room !== 'studio') return
    const index = studioSlots.findIndex(slot => slot.id === slotId)
    const work = get().catalogue.byId.get(wall.order[index])
    if (!work || index < 0) return
    input.x = input.z = 0
    set({ viewing: {
      phase: 'entering', slot: studioSlots[index], work, transition: { progress: 0 },
      origin: { pose: { ...pose }, wall: { ...wall, order: [...wall.order] } },
    } })
  },
  openLetter(workId, letterId) {
    const { catalogue, viewing, passage, hanging, pose, wall, input } = get()
    const work = catalogue.byId.get(workId)
    if (!work || !letterId || viewing || passage || hanging) return false
    // Resolve the current frame by work ID. Reading mail doesn't enter a room.
    const floor = courses[work.course].room === 101 ? 1 : 2
    const slot = studioSlots[catalogue.hang(floor).indexOf(workId)]
    if (!slot) return false
    input.x = input.z = 0
    set({ viewing: {
      phase: 'reading', slot, work, letterId, transition: { progress: 0 },
      origin: { pose: { ...pose }, wall: { ...wall, order: [...wall.order] } },
    } })
    return true
  },
  startReading() {
    const { viewing } = get()
    if (viewing?.phase === 'entering') set({ viewing: { ...viewing, phase: 'reading' } })
  },
  closeWork() {
    const { viewing } = get()
    if (viewing?.letterId) {
      set({ viewing: null })
      return
    }
    if (viewing && viewing.phase !== 'leaving') set({ viewing: { ...viewing, phase: 'leaving' } })
  },
  finishReturn() {
    const { viewing, pose, input } = get()
    if (viewing?.phase !== 'leaving') return
    Object.assign(pose, viewing.origin.pose)
    input.x = input.z = 0
    set({ viewing: null, wall: viewing.origin.wall })
  },
  setStairState(floor, onStairs) {
    const current = get()
    if (current.room !== 'hall' || current.passage) return
    if (floor !== current.floor || onStairs !== current.onStairs) set({ floor, onStairs })
  },
  beginPassage(target) {
    const current = get()
    if (current.passage || !canTravel(current, target)) return
    current.input.x = current.input.z = 0
    set({ passage: target })
  },
  travel(target) {
    const current = get()
    const { room, passage, pose, saved, hallSaved, floor } = current
    if ((passage && passage !== target) || !canTravel(current, target)) return

    // Keep the outdoor return point throughout the visit, including trips to either studio.
    const entering = room === 'campus' || target === 'studio'
    const cameraHistory = current.cameraHistory.slice()
    if (entering) cameraHistory.push({ ...current.tracking })
    const prior = entering ? undefined : cameraHistory.pop()
    const next = {
      room: target, passage: null, input: { x: 0, z: 0 }, cameraHistory,
      tracking: prior ?? { ...rooms[target].spawn },
    }
    if (room === 'campus') {
      set({ ...next, floor: 1, saved: { ...pose }, pose: { ...rooms.hall.spawn } })
    } else if (target === 'studio') {
      // A completed crossing acknowledges this room, never the individual originals.
      const ids = new Set(studioWorkIds(floor, current.catalogue.items))
      saveRecord(floor, ids)
      set({
        ...next, hallSaved: { ...pose }, pose: { ...rooms.studio.spawn }, wall: studioWall(floor, current.catalogue),
        visits: { ...current.visits, [floor]: ids },
      })
    } else if (room === 'studio') {
      set({ ...next, hallSaved: null, pose: { ...(hallSaved ?? rooms.hall.spawn) } })
    } else {
      set({ ...next, saved: null, pose: { ...(saved ?? rooms.campus.spawn) } })
    }
  },
  resetCamera() {
    const { room, pose, viewing, passage } = get()
    if (viewing || passage || get().hanging) return
    const { yaw, pitch, zoom } = rooms[room].spawn
    Object.assign(pose, { yaw, pitch, zoom })
  },
}))

observeHistory(history => useVisit.setState(history))
