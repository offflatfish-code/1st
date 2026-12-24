import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Work } from '../gallery/works'
import { conversation, textLimit, type Message, type Visitor } from './interaction'
import { samples, visitors } from './demo'
import { useSocial } from './socialStore'

// Small illustrated stand-ins for module 02. Each arm pivots at its shoulder.
function Figure({ guest, waving }: { guest: Visitor; waving: boolean }) {
  const id = useId()
  const wool = 'url(#' + id + '-coat)'
  const clay = 'url(#' + id + '-skin)'
  const hat = 'url(#' + id + '-hat)'
  return <svg aria-hidden viewBox="0 0 72 92" className={waving ? 'waving' : ''}>
    <defs>
      <radialGradient id={id + '-skin'} cx=".31" cy=".27" r=".78">
        <stop stopColor="#ffdfb0"/><stop offset=".7" stopColor="#f7bd8c"/><stop offset="1" stopColor="#d48761"/>
      </radialGradient>
      {[guest.hat, guest.coat].map((color, i) => <radialGradient key={color} id={id + (i ? '-coat' : '-hat')} cx=".3" cy=".16" r=".91">
        <stop stopColor="white"/><stop offset=".28" stopColor={color}/><stop offset=".68" stopColor={color}/><stop offset="1" stopColor="#583e34"/>
      </radialGradient>)}
    </defs>
    <ellipse cx="37" cy="85" rx="23" ry="4" fill="#674123" opacity=".11"/>
    <path d="M30 62v16m12-16v16" stroke="#495f63" strokeWidth="10"/>
    {[29,43].map(x => <g key={x}>
      <ellipse cx={x} cy="81" rx="6.7" ry="4.6" fill="#864331"/>
      <path d={'M' + (x-5) + ' 83h10'} stroke="#ecd4ae" strokeWidth="2" strokeLinecap="round"/>
    </g>)}
    <rect x="21" y="42" width="30" height="26" rx="10" fill={wool}/>
    <path d="M24 43q11 13 24 0" stroke="#fff1d7" strokeWidth="4" fill="none"/>
    {[false, true].map(side => <g key={String(side)} className={side ? 'wave-arm' : ''}>
      <g transform={side ? 'translate(49 50) rotate(-16)' : 'translate(23 50) rotate(16)'}>
        <circle cy="16" r="4.6" fill={clay}/><rect x="-4.8" y="-4" width="9.6" height="18" rx="5" fill={wool}/>
      </g>
    </g>)}
    <ellipse cx="36" cy="30" rx="20" ry="19" fill="#56342b"/>
    <circle cx="18" cy="34" r="4" fill={clay}/><circle cx="54" cy="34" r="4" fill={clay}/>
    <ellipse cx="36" cy="32" rx="17.5" ry="16" fill={clay}/>
    <path d="M18 31q0-18 18-18t18 18q-5-2-8-10-7 7-17 7l2-4q-5 5-13 7" fill="#56342b"/>
    {[28.5,43.5].map(x => <g key={x}>
      <ellipse cx={x} cy="33" rx="1.85" ry="2.55" fill="#3d271f"/>
      <ellipse cx={x < 36 ? 25 : 47} cy="38" rx="3.1" ry="1.65" fill="#e97c65" opacity=".68"/>
    </g>)}
    <path d="M34 39q2 2 4 0" stroke="#a15943" strokeWidth="1.65" strokeLinecap="round" fill="none"/>
    {guest.id === 'pine' ? <>
      <circle cx="36" cy="6" r="4" fill={hat}/>
      <path d="M14 23Q16 5 36 5t22 18Z" fill={hat}/>
      <rect x="13" y="17" width="46" height="9" rx="4.5" fill={hat}/>
      <rect x="42" y="19" width="7" height="5" rx="1.3" fill="#ffe9b2"/>
    </> : <g transform={guest.id === 'clay' ? 'rotate(-9 36 18)' : 'rotate(9 36 18)'}>
      <ellipse cx="36" cy="19" rx="21" ry="6" fill={hat}/><ellipse cx="36" cy="14" rx="24" ry="10" fill={hat}/>
      <ellipse cx="36" cy="4" rx="3" ry="2.6" fill={guest.hat}/>
    </g>}
  </svg>
}

function Visitors() {
  const [selected, select] = useState<Visitor>()
  const [wave, setWave] = useState<'hello' | 'reply'>()
  useEffect(() => {
    if (!wave) return
    const timer = window.setTimeout(() => setWave(wave === 'hello' ? 'reply' : undefined), wave === 'hello' ? 450 : 2600)
    return () => window.clearTimeout(timer)
  }, [wave])

  return <section className="visitors" aria-label="模拟访客">
    <span className="guest-tag">模拟访客</span>
    <div className="guest-row">
      {visitors.map((v, i) => <button key={v.id} type="button"
        aria-label={v.present ? '正在看作品的访客 ' + (i + 1) : '近期来过的访客'}
        aria-pressed={selected === v} className={v.present ? 'present' : 'past'}
        onClick={() => { select(selected === v ? undefined : v); setWave(undefined) }}>
        <Figure guest={v} waving={selected === v && wave === 'reply'}/>
      </button>)}
    </div>
    <div className="guest-action" aria-live="polite">
      {selected ? <>
        <strong>{selected.major}</strong>
        {selected.present ? wave ? <span>{wave === 'hello' ? '挥了挥手' : '对方也挥了挥手'}</span> :
          <button type="button" onClick={() => setWave('hello')}>挥手</button> : <span>近期来过</span>}
      </> : <span>点小人打个招呼</span>}
    </div>
  </section>
}

function authorName(m: Message, owned: boolean) {
  if (m.author === 'me') return owned ? '我 · 作者' : '我'
  return m.author === 'artist' ? '作者 · ' + m.major : m.major
}

const quickComments = ['太赞了！', '配色好美！', '求教程！']
const quickReplies = ['我也觉得！', '学到了！', '谢谢分享！']

type Props = {
  work: Work; owned: boolean; letterId?: string; visible: boolean
  compact: boolean; margin: number; below?: number
}
export function WorkConversation({ work, owned, letterId, compact, margin, below, visible }: Props) {
  const entry = !compact ? 'beside' : below ? 'below' : 'compact'
  const demo = useSocial(s => s.demo)
  const unsaved = useSocial(s => s.unsaved)
  const messages = useSocial(s => s.messages)
  const [open, show] = useState(!!letterId)
  const panel = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const [target, pointTo] = useState(letterId)
  const [draft, setDraft] = useState('')
  const [parent, replyTo] = useState<Message>()
  const [quickLocked, lockQuick] = useState(false)
  const [expanded, expand] = useState<string[]>([])
  // A simulated answer arrives after returning to the walk. It is not a live chat.
  const [sent, setSent] = useState<string[]>([])
  const posts = [...samples(work), ...messages.filter(m => !m.mail || !m.replyTo || !sent.includes(m.replyTo))]
  const threads = conversation(posts, work.id, demo)
  const byId = new Map(posts.filter(p => demo || p.author === 'me').map(p => [p.id, p]))

  useEffect(() => {
    if (!open) return
    const el = panel.current!
    el.showModal()
    el.querySelector('[data-letter-target]')?.scrollIntoView({ block: 'nearest' })
    return () => el.close()
  }, [open])
  useLayoutEffect(() => {
    if (sent.length) panel.current?.querySelector('[data-last-post]')?.scrollIntoView({ block: 'nearest' })
  }, [sent])

  // Keep the lock across the switch from replies back to comments on a double tap.
  useEffect(() => {
    if (!quickLocked) return
    const timer = window.setTimeout(() => lockQuick(false), 650)
    return () => window.clearTimeout(timer)
  }, [quickLocked])

  function toggle(id: string, value: boolean) {
    expand(old => value ? [...old, id] : old.filter(i => i !== id))
  }
  function send(quickText?: string) {
    if (quickText && (quickLocked || draft || input.current?.value)) return
    const post = useSocial.getState().post(work, quickText ?? draft, parent, owned)
    if (!post) return
    const thread = parent && threads.find(t => t.root.id === parent.id || t.replies.some(r => r.id === parent.id))
    if (thread && !expanded.includes(thread.root.id)) toggle(thread.root.id, true)
    pointTo(undefined)
    setSent(old => [...old, post.id])
    setDraft('')
    replyTo(undefined)
    if (quickText) lockQuick(true)
    else input.current?.focus()
  }
  function message(m: Message) {
    const to = m.replyTo && byId.get(m.replyTo)
    return <div key={m.id} className="post" data-letter-target={target === m.id || undefined}
      data-last-post={sent.at(-1) === m.id || undefined}>
      <div className="post-meta">
        <strong>{authorName(m, owned)}</strong>
        {m.author !== 'me' && <small>{m.replyTo ? '示例回复' : '示例留言'}</small>}
        {target === m.id && <em>来自信件</em>}
      </div>
      <p>{to && <span>回复 {authorName(to, owned)}　</span>}{m.text}</p>
      <button className="reply" onClick={() => { replyTo(m); input.current?.focus() }}>回复</button>
    </div>
  }

  return <>
    {visible && !open && <div className={'talk-entry ' + entry}
      style={{ '--margin': margin + 'px', '--below': below && below + 'px' } as CSSProperties}>
      {!compact && demo && <Visitors/>}
      <button className="open-talk" aria-label="打开留言" title="打开留言" aria-haspopup="dialog" onClick={() => show(true)}>
        {entry === 'below' && demo && <span className="guest-preview">
          {visitors.map(v => <span key={v.id} className={v.present ? 'present' : 'past'}><Figure guest={v} waving={false}/></span>)}
          模拟访客
        </span>}
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 19 4 22v-5a8.5 8.5 0 0 1-2-5.5C2 6 6.5 3 12 3s10 3 10 8.5S17.5 20 12 20q-2 0-4-1Z"/>
          <path d="M7.5 10h9m-9 4H13"/>
        </svg><span>留言</span>
      </button>
    </div>}
    {open && <dialog className="discussion" ref={panel} aria-label="作品留言"
      onCancel={e => { e.stopPropagation(); e.preventDefault(); show(false) }}
      onClick={e => { if (e.target === panel.current) show(false) }} onKeyDown={e => e.stopPropagation()}>
      <div className="talk-paper">
        <div className="talk-heading">
          <h2>作品留言</h2>
          <span>《{work.title}》</span>
          <button aria-label="关闭讨论" onClick={() => show(false)}>
            <svg viewBox="0 0 20 20" width="20" height="20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
              <path d="m5 5 10 10m0-10L5 15"/>
            </svg>
          </button>
        </div>
        <div className="talk-scroll">
          {demo && <Visitors/>}
          {!threads.length && <p className="no-posts">留下你对这件作品的第一印象吧。</p>}
          {threads.map(({ root, replies }) => {
            const fromLetter = replies.some(r => r.id === target)
            const unfolded = fromLetter || expanded.includes(root.id)
            return <div className="thread" key={root.id}>
              {message(root)}
              {!!replies.length && <>
                <button className="fold" aria-expanded={unfolded} onClick={() => {
                  if (fromLetter) pointTo(undefined)
                  toggle(root.id, !unfolded)
                }}>{unfolded ? '收起回复' : '展开回复'}</button>
                {unfolded && <div className="thread-replies">{replies.map(message)}</div>}
              </>}
            </div>
          })}
        </div>
        <form className="compose" onSubmit={e => { e.preventDefault(); send() }}>
          {!draft && <div className="quick-messages" role="group" aria-label={parent ? '快捷回复' : '快捷留言'}>
            <span>
              <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor"
                strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m2 8 16-6-6 16-3-7-7-3Zm7 3 9-9"/>
              </svg>
              点击即发
            </span>
            {(parent ? quickReplies : quickComments).map(text =>
              <button key={text} type="button" disabled={quickLocked} onClick={() => send(text)}>{text}</button>)}
          </div>}
          {parent && <div className="replying"><span>回复 {authorName(parent, owned)}　{parent.text}</span>
            <button type="button" onClick={() => replyTo(undefined)}>取消回复</button></div>}
          <textarea ref={input} rows={2} maxLength={textLimit} aria-label="留言内容"
            value={draft} placeholder={parent ? '写下你的回复…' : '想和作者聊聊什么？'}
            onChange={e => setDraft(e.target.value)}/>
          <div className="send-line">
            <span>{unsaved ? '无法保存，仅本次有效' : '仅保存在本机'}</span>
            <span>{draft.length} / {textLimit}</span>
            <button type="submit" disabled={!draft.trim()}>{parent ? '发送回复' : '发送留言'}</button>
          </div>
        </form>
      </div>
    </dialog>}
  </>
}
