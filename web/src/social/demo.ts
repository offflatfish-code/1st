import type { Work } from '../gallery/works'
import { newRevision } from '../gallery/localWorks'
import type { Message, Visitor } from './interaction'

// Only the demonstration adapter supplies visitors or generates mail.
// Presence is local to a reader, never derived from the hall or view counts.
export const visitors: Visitor[] = [
  { id: 'pine', major: '环境设计', present: true, hat: '#408474', coat: '#f0ba56' },
  { id: 'clay', major: '工业设计', present: true, hat: '#e06d46', coat: '#719ba8' },
  { id: 'iris', major: '艺术与科技', present: false, hat: '#736293', coat: '#a4ab72' },
]

export function samples(work: Work): Message[] {
  const dialogue = work.id === 'courtyard'
    ? ['为什么要让太阳外面的圆环伸出画面？', '想让院子显得更开阔。工作台的调整稿里，我还试着拉开了圆环的间距。']
    : work.id === 'passage'
      ? ['这些拱门为什么没有排成一条直线？', '排齐后几乎只看得到第一道门。把它们逐个错开，才有了走廊的纵深。']
      : null
  if (!dialogue) return []
  const id = 'sample-' + work.id
  return [
    { id, workId: work.id, author: 'visitor', major: visitors[0].major, text: dialogue[0] },
    { id: id + '-a', workId: work.id, author: 'artist', major: work.major, text: dialogue[1], replyTo: id },
  ]
}

export function demoMail(work: Work, owned: boolean, messages: Message[]): Message | null {
  const here = messages.filter(m => m.workId === work.id)
  const parent = here.at(-1)
  const base = { id: newRevision(), workId: work.id, workTitle: work.title, mail: 'unread' } as const
  if (owned) {
    if (here.some(m => m.mail)) return null
    return { ...base, author: 'visitor', major: visitors[0].major, text: '想知道你在做这件作品时，最先确定的是什么？' }
  }
  // One example answer to a new contribution. No recursive auto-responder.
  if (parent?.author !== 'me' || here.some(m => m.id === parent.replyTo)) return null
  return {
    ...base, author: 'artist', major: work.major, replyTo: parent.id,
    text: '谢谢你停下来看我的作品！很想听听你们专业会怎么做。',
  }
}
