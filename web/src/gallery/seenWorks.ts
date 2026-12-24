import type { StudioVisits } from './exhibition'

// Separate keys let two tabs enter different studios without overwriting each other.
const keys = {
  seen: 'dia:demo:seen:v1',
  1: 'dia:demo:visited:101:v1',
  2: 'dia:demo:visited:201:v1',
}
export type BrowseHistory = { seen: ReadonlySet<string>; visits: StudioVisits }

export function readSeen(raw: string | null): Set<string> {
  try {
    const data: unknown = JSON.parse(raw ?? '[]')
    if (Array.isArray(data)) return new Set(data.filter(id => typeof id === 'string' && id.length))
  } catch {
    // Ignore damaged records and replace them on the next successful read.
  }
  return new Set()
}

function loadRecord(key: string, fallback = new Set<string>()) {
  try {
    const raw = window.localStorage.getItem(key)
    return raw === null ? fallback : readSeen(raw)
  } catch {
    return fallback
  }
}

export function loadHistory(): BrowseHistory {
  const seen = loadRecord(keys.seen)
  // Older demo visits only recorded opened originals. Keep those from lighting up again.
  return { seen, visits: { 1: loadRecord(keys[1], seen), 2: loadRecord(keys[2], seen) } }
}

export function saveRecord(record: keyof typeof keys, ids: ReadonlySet<string>): boolean {
  try {
    window.localStorage.setItem(keys[record], JSON.stringify([...ids]))
    return true
  } catch {
    // Storage can be blocked in private browsing. The session still works.
    return false
  }
}

export function clearHistory(): boolean {
  try {
    for (const key of Object.values(keys)) window.localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

// Other tabs share this visitor, but each keeps its own walk and hanging order.
export function observeHistory(update: (history: BrowseHistory) => void) {
  if (typeof window === 'undefined') return
  function sync(event: StorageEvent) {
    if (event.key === null || Object.values(keys).includes(event.key)) update(loadHistory())
  }
  window.addEventListener('storage', sync)
  import.meta.hot?.dispose(() => window.removeEventListener('storage', sync))
}
