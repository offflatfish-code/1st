import { courses, type Course } from './exhibition'
import { imageSize, validateFile, type ImportedImage } from './imageImport'
import type { Work } from './works'

export type LocalRecord = Pick<Work, 'id' | 'course' | 'title' | 'major' | 'description'> & {
  revision?: string
  image: ImportedImage
  process?: { image: Blob; note: string }
}
export type LocalWork = Work & { record: LocalRecord }
export type LocalWorks = Partial<Record<Course, LocalWork>>

// Local identifiers also work in browsers without randomUUID (e.g. a LAN preview).
export function newRevision() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('')
}

export class ChangedElsewhere extends Error {}

let updates: BroadcastChannel | undefined
export function observeLocalWorks(reload: () => void) {
  if (typeof BroadcastChannel === 'undefined') return
  try {
    updates = new BroadcastChannel('dia-local-exhibition')
    updates.onmessage = reload
    return () => { updates?.close(); updates = undefined }
  } catch {
    // Some private contexts allow neither storage nor messaging.
    return
  }
}

// Keep only blobs in IndexedDB. Object URLs belong to a single document lifetime.
export function mountWork(record: LocalRecord): LocalWork {
  const { id, course, title, major, description, image, process } = record
  if (!Object.hasOwn(courses, course) || typeof id !== 'string' || !id.startsWith('local:') ||
      ![title, major, description, process?.note ?? ''].every(value => typeof value === 'string') ||
      !title.trim() || (process && !(process.image instanceof Blob))) {
    throw new Error('本机作品信息损坏。')
  }
  imageSize(image.width, image.height)
  for (const blob of [image.preview, image.original, ...(process ? [process.image] : [])]) {
    if (!(blob instanceof Blob)) throw new Error('本机图片丢失。')
    validateFile(blob)
  }
  return {
    record, id, course, title, major, description, alt: title,
    width: image.width, height: image.height,
    preview: URL.createObjectURL(image.preview), original: URL.createObjectURL(image.original),
    process: process ? [{
      label: '过程稿', image: URL.createObjectURL(process.image), alt: title + '的过程稿', note: process.note,
    }] : undefined,
  }
}

export function releaseWork(work: LocalWork) {
  for (const url of [work.preview, work.original, ...(work.process ?? []).map(p => p.image)]) {
    URL.revokeObjectURL(url)
  }
}

const storeName = 'works'
function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('dia-local-exhibition', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'course' })
    let cancelled = false
    function fail() {
      clearTimeout(timeout)
      cancelled = true
      reject(new Error('本机存储暂不可用。'))
    }
    const timeout = setTimeout(fail, 3500)
    request.onerror = request.onblocked = fail
    request.onsuccess = () => {
      clearTimeout(timeout)
      if (cancelled) request.result.close()
      else resolve(request.result)
    }
  })
}

export async function loadLocalWorks() {
  const local: LocalWorks = {}
  let error = ''
  try {
    const db = await openDatabase()
    const records = await new Promise<LocalRecord[]>((resolve, reject) => {
      const request = db.transaction(storeName).objectStore(storeName).getAll()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    }).finally(() => db.close())
    for (const record of records) {
      try {
        local[record.course] = mountWork(record)
      } catch {
        error = '有作品未能读取，对应展位暂时展示示例。'
      }
    }
  } catch {
    error = '本机作品暂时无法读取，仍可浏览示例。'
  }
  return { local, error }
}

// Check the previous version and update it atomically. Never overwrite a newer tab's work.
export async function commitLocal(course: Course, previous: LocalRecord | undefined, next?: LocalRecord) {
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite')
      const store = tx.objectStore(storeName)
      const check = store.get(course)
      check.onsuccess = () => {
        if ((check.result?.revision ?? check.result?.id) !== (previous?.revision ?? previous?.id)) {
          reject(new ChangedElsewhere('这门课的作品已经变动，请刷新页面后再试。'))
          tx.abort()
          return
        }
        if (next) store.put(next)
        else store.delete(course)
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    updates?.postMessage(null)
  } finally {
    db.close()
  }
}
