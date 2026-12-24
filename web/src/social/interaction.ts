import { newRevision } from '../gallery/localWorks'

// A work keeps its discussion through edits and changes of frame. The sender
// and the individual post are separate from room visits and original reads.
export type Message = {
  id: string
  workId: string
  author: 'me' | 'visitor' | 'artist'
  major?: string
  text: string
  replyTo?: string
  mail?: 'unread' | 'read'
  workTitle?: string
}
export type Activity = { demo: boolean; messages: Message[] }
export type Visitor = { id: string; major: string; present: boolean; hat: string; coat: string }
export const textLimit = 200 // Temporary for the local prototype.

export function makePost(workId: string, body: string, parent?: Message): Message | null {
  const text = body.trim()
  if (!text || text.length > textLimit || (parent && parent.workId !== workId)) return null
  return { id: newRevision(), workId, text, author: 'me', replyTo: parent?.id }
}

export function letters({ demo, messages }: Activity) {
  return demo ? messages.filter(message => message.mail).reverse() : []
}

// Keep one fold per thread, even when replying to a reply. The direct parent
// stays addressable. Hiding sample posts must never hide a user's own writing.
export function conversation(messages: Message[], workId: string, demo: boolean) {
  type Thread = { root: Message; replies: Message[] }
  const threads: Thread[] = []
  const parents = new Map<string, Thread>()
  for (const message of messages) {
    if (message.workId !== workId || (!demo && message.author !== 'me')) continue
    const parent = message.replyTo ? parents.get(message.replyTo) : undefined
    const thread = parent ?? { root: message, replies: [] }
    if (parent) parent.replies.push(message)
    else threads.push(thread)
    parents.set(message.id, thread)
  }
  return threads
}
