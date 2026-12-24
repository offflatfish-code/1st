import type { Floor } from '../world/stairs'
import type { LocalWorks } from './localWorks'
import { works } from './works'

// The room follows the course offering, never the student's major.
export const courses = {
  composition: { name: '平面构成', room: 101 },
  colour: { name: '色彩表达', room: 101 },
  form: { name: '立体构成', room: 201 },
  material: { name: '材料实验', room: 201 },
} as const
export type Course = keyof typeof courses
const studios = { 1: 101, 2: 201 } as const
export function coursesOn(floor: Floor) {
  return (Object.keys(courses) as Course[]).filter(course => courses[course].room === studios[floor])
}

// Each course lends one sample frame to this browser. Keep the process studies on view.
const loanSlots: Record<Course, string> = {
  composition: 'dawn', colour: 'afternoon', form: 'terraces', material: 'weave',
}

export function buildCatalogue(local: LocalWorks, seen: ReadonlySet<string>, fixed?: Record<Floor, string[]>) {
  const replacements = new Map<string, string>()
  const seenFrames = new Set<string>()
  const items = works.map(sample => {
    const current = loanSlots[sample.course] === sample.id ? local[sample.course] : undefined
    if (seen.has(current?.id ?? sample.id)) seenFrames.add(sample.id)
    if (!current) return sample
    replacements.set(sample.id, current.id)
    return current
  })
  // Sort by the current print on first load. Pin frame order throughout the visit.
  const layouts = fixed ?? { 1: arrangeWall(1, seenFrames), 2: arrangeWall(2, seenFrames) }
  return {
    local, items, layouts, byId: new Map(items.map(item => [item.id, item])),
    hang: (floor: Floor) => layouts[floor].map(id => replacements.get(id) ?? id),
  }
}

// Each two-frame bay shows one course. Break ties just once per visit.
export function arrangeWall(floor: Floor, seen: ReadonlySet<string>, items = works) {
  const groups = coursesOn(floor)
    .map(course => items.filter(work => work.course === course)
      .map(({ id }) => ({ id, fresh: Number(!seen.has(id)), draw: Math.random() }))
      .sort((a, b) => b.fresh - a.fresh || a.draw - b.draw)
      .slice(0, 2))
  const freshCount = (group: typeof groups[number]) => group.filter(work => work.fresh).length
  return groups.sort((a, b) => freshCount(b) - freshCount(a)).flatMap(group => group.map(work => work.id))
}

// A room announces additions since entry, independent of the four selected frames.
export function studioWorkIds(floor: Floor, items = works) {
  return items.filter(work => courses[work.course].room === studios[floor]).map(work => work.id)
}

export type StudioVisits = Record<Floor, ReadonlySet<string>>

export function hasNewWorks(floor: Floor, visits: StudioVisits, items = works) {
  return studioWorkIds(floor, items).some(id => !visits[floor].has(id))
}
