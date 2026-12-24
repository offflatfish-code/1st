import { create } from 'zustand'
import type { Work } from '../gallery/works'
import { makePost, type Activity, type Message } from './interaction'
import { demoMail } from './demo'

const key = 'dia:social:v1'
type Social = Activity & {
  inbox: boolean
  unsaved: boolean
  showInbox: (visible: boolean) => void
  toggleDemo: () => void
  post: (work: Work, text: string, parent?: Message, owned?: boolean) => Message | null
  visitOwn: (work: Work) => void
  markRead: (id: string) => void
  replay: () => void
}

function validMessage(m: Message) {
  return m && typeof m.id === 'string' && typeof m.workId === 'string' &&
    typeof m.text === 'string' && ['me', 'visitor', 'artist'].includes(m.author) &&
    [m.major, m.replyTo, m.workTitle].every(v => v === undefined || typeof v === 'string') &&
    (m.mail === undefined || m.mail === 'read' || m.mail === 'unread')
}

function load(): Activity & { unsaved: boolean } {
  const empty = { demo: true, messages: [] }
  try {
    const stored = localStorage.getItem(key)
    if (!stored) return { ...empty, unsaved: false }
    const data = JSON.parse(stored) as Activity
    if (typeof data?.demo === 'boolean' && Array.isArray(data.messages) && data.messages.every(validMessage)) {
      return { demo: data.demo, messages: data.messages, unsaved: false }
    }
  } catch { /* Private browsing or invalid data must not block the gallery. */ }
  return { ...empty, unsaved: true }
}

export function createSocial() {
  return create<Social>((set, get) => {
    function update(change: (state: Activity) => Activity) {
      // Read the latest snapshot before appending from a second tab. After a
      // failed write, keep the session in memory, including the unflushed post.
      const { unsaved, demo, messages } = get()
      const source = unsaved ? { demo, messages } : load()
      const next = change(source)
      if (next === source) return
      try {
        localStorage.setItem(key, JSON.stringify(next))
        set({ ...next, unsaved: false })
      } catch {
        set({ ...next, unsaved: true })
      }
    }
    return {
      ...load(), inbox: false,
      showInbox: inbox => set({ inbox }),
      toggleDemo: () => update(({ demo, messages }) => ({ demo: !demo, messages })),
      post(work, text, parent, owned = false) {
        const post = makePost(work.id, text, parent)
        if (!post) return null
        update(({ demo, messages }) => {
          const next = [...messages, post]
          const mail = demo && !owned && demoMail(work, false, next)
          if (mail) next.push(mail)
          return { demo, messages: next }
        })
        return post
      },
      visitOwn: work => update(state => {
        const mail = state.demo && demoMail(work, true, state.messages)
        return mail ? { demo: true, messages: [...state.messages, mail] } : state
      }),
      markRead: id => update(({ demo, messages }) => ({
        demo, messages: messages.map(m => m.id === id && m.mail ? { ...m, mail: 'read' } : m),
      })),
      replay: () => update(({ demo, messages }) => {
        const latest = [...messages].reverse().find(m => m.mail)
        return { demo, messages: messages.map(m => m === latest ? { ...m, mail: 'unread' } : m) }
      }),
    }
  })
}

export const useSocial = createSocial()
export const hasUnread = (s: Social) => s.demo && s.messages.some(m => m.mail === 'unread')

export function observeSocial() {
  function sync(event: StorageEvent) {
    if ((event.key === key || event.key === null) && !useSocial.getState().unsaved) useSocial.setState(load())
  }
  window.addEventListener('storage', sync)
  return () => window.removeEventListener('storage', sync)
}
