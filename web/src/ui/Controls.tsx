import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { PublishDialog } from '../gallery/PublishDialog'
import type { LocalWork } from '../gallery/localWorks'
import { floorName, nearbyDoor, roomName, rooms, studioSlots } from '../world/rooms'
import { useVisit } from '../world/visit'
import { Inbox } from '../social/Inbox'
import { hasUnread, useSocial } from '../social/socialStore'

const shapes = {
  mail: <><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="m3 6.5 9 6.5 9-6.5"/></>,
  locate: <><path d="M12 3a7 7 0 0 0-7 7c0 5 7 11 7 11s7-6 7-11a7 7 0 0 0-7-7Z"/><circle cx="12" cy="10" r="2.5"/></>,
  help: <><circle cx="12" cy="12" r="9"/><path d="M9.4 9a2.7 2.7 0 0 1 5.3.5c0 2.8-2.7 2.2-2.7 4.2M12 17h.01"/></>,
  reset: <><path d="M3 9V5a2 2 0 0 1 2-2h4m6 0h4a2 2 0 0 1 2 2v4m0 6v4a2 2 0 0 1-2 2h-4m-6 0H5a2 2 0 0 1-2-2v-4"/><circle cx="12" cy="12" r="4"/></>,
  expand: <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>,
  shrink: <path d="M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4"/>,
  drag: <><rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 2v7H6m6 0h6M9 5.5h.01"/></>,
  zoom: <><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6m-3-3v6"/></>,
  close: <path d="m6 6 12 12M6 18 18 6"/>,
}
function Icon({ name }: { name: keyof typeof shapes }) {
  return <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{shapes[name]}</svg>
}

const movementKeys = ['KeyA','KeyD','KeyW','KeyS','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
function Joystick() {
  const active = useRef<number | null>(null)
  const knob = useRef<HTMLSpanElement>(null)
  const input = useVisit(s => s.input)
  function drag(e: PointerEvent<HTMLDivElement>) {
    if (active.current !== e.pointerId || useVisit.getState().passage) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - r.left - r.width / 2
    const z = e.clientY - r.top - r.height / 2
    const distance = Math.hypot(x, z)
    const radius = r.width * 0.32
    input.x = distance > 5 ? x / Math.max(distance, radius) : 0
    input.z = distance > 5 ? z / Math.max(distance, radius) : 0
    knob.current!.style.transform = 'translate(' + input.x * radius + 'px,' + input.z * radius + 'px)'
  }
  function stop() {
    active.current = null
    input.x = input.z = 0
    if (knob.current) knob.current.style.transform = ''
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId === active.current) stop()
  }
  useEffect(() => {
    const dialog = document.querySelector('dialog')
    window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', stop)
    dialog?.addEventListener('focusin', stop)
    return () => {
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', stop)
      dialog?.removeEventListener('focusin', stop)
    }
  }, [input])
  return <div role="group" className="stick" aria-label="移动摇杆"
    onPointerDown={e => {
      if (active.current !== null) return
      active.current = e.pointerId
      e.currentTarget.setPointerCapture(e.pointerId)
      drag(e)
    }}
    onPointerMove={drag}
    onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
    <span ref={knob} />
  </div>
}

// Only the print varies. The browser decodes a finished film and uses the recorded
// screen coordinates of its mat, even if playback skips a frame or the phone rotates.
function HangingFilm({ work, close }: { work: LocalWork; close: () => void }) {
  const video = useRef<HTMLVideoElement>(null!)
  const print = useRef<HTMLImageElement>(null!)
  useEffect(() => {
    const player = video.current, image = print.current
    let stopped = false
    let frame: number | undefined
    let tick: number | undefined
    const deadline = window.setTimeout(close, 5200)
    const hide = () => { if (document.hidden) close() }
    document.addEventListener('visibilitychange', hide)
    async function start() {
      const [{ film, printTransform }] = await Promise.all([import('../gallery/hanging'), image.decode()])
      if (stopped) return
      const place = (time: number) => { image.style.transform = printTransform(time) }
      place(0)
      player.src = film
      player.muted = true
      if (typeof player.requestVideoFrameCallback === 'function') {
        const sync: VideoFrameRequestCallback = (_, info) => {
          place(info.mediaTime)
          frame = player.requestVideoFrameCallback(sync)
        }
        frame = player.requestVideoFrameCallback(sync)
      } else {
        const sync = () => {
          place(player.currentTime)
          tick = requestAnimationFrame(sync)
        }
        sync()
      }
      await player.play()
      if (!stopped) player.parentElement?.classList.add('playing')
    }
    void start().catch(() => { if (!stopped) close() })
    return () => {
      stopped = true
      clearTimeout(deadline)
      document.removeEventListener('visibilitychange', hide)
      if (frame !== undefined) player.cancelVideoFrameCallback(frame)
      if (tick !== undefined) cancelAnimationFrame(tick)
      player.pause()
    }
  }, [close])

  return <>
    <div className="hanging-film">
      <video ref={video} muted playsInline disablePictureInPicture onError={close} onEnded={close} aria-hidden />
      <img ref={print} src={work.preview} alt={work.title} draggable={false} />
    </div>
    <button type="button" autoFocus aria-label="跳过挂画" onClick={close}>跳过
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
        <path d="M3 3.5 10 8l-7 4.5zM11.5 3.5h1.5v9h-1.5z"/>
      </svg>
    </button>
  </>
}

export function Controls() {
  const room = useVisit(s => s.room)
  const floor = useVisit(s => s.floor)
  const passage = useVisit(s => s.passage)
  const reset = useVisit(s => s.resetCamera)
  const help = useRef<HTMLDialogElement>(null)
  const inbox = useSocial(s => s.inbox)
  const demo = useSocial(s => s.demo)
  const unread = useSocial(hasUnread)
  const hasMail = useSocial(s => s.demo && s.messages.some(m => m.mail))
  const hanging = useVisit(s => s.hanging)
  const closeFilm = useCallback(() => help.current?.close(), [])
  const [full, setFull] = useState(!!document.fullscreenElement)
  const [notice, setNotice] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [feedback, setFeedback] = useState<{ message: string; workId?: string }>()
  const stillOnWall = useVisit(s => !feedback?.workId || s.wall.order.includes(feedback.workId))

  // Reuse the same native dialog and movement guards as the guide and publisher.
  useLayoutEffect(() => {
    if (inbox) help.current?.showModal()
  }, [inbox])

  useLayoutEffect(() => {
    if (!publishing) return
    help.current?.showModal()
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Warm the lazy chunk while choosing a file. A failed download must not prevent saving.
      void import('../gallery/hanging').catch(() => {})
    }
  }, [publishing])

  useEffect(() => {
    if (!feedback || hanging) return
    const timer = window.setTimeout(() => setFeedback(undefined), feedback.workId ? 5200 : 2800)
    return () => window.clearTimeout(timer)
  }, [feedback, hanging])

  useEffect(() => {
    if (!passage) return
    const delay = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 230
    const timer = window.setTimeout(() => useVisit.getState().travel(passage), delay)
    return () => window.clearTimeout(timer)
  }, [passage])

  useEffect(() => {
    const keys = new Set<string>()
    const { input, beginPassage } = useVisit.getState()
    const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b))
    function update() {
      input.x = held('KeyD','ArrowRight') - held('KeyA','ArrowLeft')
      input.z = held('KeyS','ArrowDown') - held('KeyW','ArrowUp')
    }
    function stop() { keys.clear(); update() }
    function down(e: KeyboardEvent) {
      const state = useVisit.getState()
      if (e.ctrlKey || e.altKey || e.metaKey || help.current?.open || state.viewing || state.passage) return
      if (movementKeys.includes(e.code)) {
        e.preventDefault()
        if (e.repeat && !keys.has(e.code)) return
        keys.add(e.code)
        update()
      } else if (e.code === 'KeyE' && !e.repeat) {
        const target = room === 'hall' ? nearbyDoor(state.pose, state.floor) : rooms[room].to
        if (target && !state.onStairs) beginPassage(target)
      } else if (e.code === 'KeyR') reset()
    }
    function up(e: KeyboardEvent) { if (keys.delete(e.code)) update() }
    function screen() { setFull(!!document.fullscreenElement) }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', stop)
    document.addEventListener('fullscreenchange', screen)
    const dialog = help.current
    dialog?.addEventListener('focusin', stop)
    return () => {
      stop()
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', stop)
      document.removeEventListener('fullscreenchange', screen)
      dialog?.removeEventListener('focusin', stop)
    }
  }, [room, reset])

  const fullLabel = full ? '退出全屏' : '全屏查看'
  const location = room === 'campus' ? rooms.campus.label :
    room === 'hall' ? floorName(floor) + '大厅' : roomName(floor)
  const hint = floor === 1 ? '从右侧楼梯走上二楼' : '沿楼梯走回一楼'
  return <>
    <div aria-hidden className={'passage-cover' + (passage ? ' closing' : '')}/>
    <header>
      <div className="brand">
        <svg viewBox="0 0 40 36" width="40" height="36" aria-hidden>
          <path fill="currentColor" fillRule="evenodd" d="M1 33V16a15 15 0 0 1 30 0v17h-6V16a9 9 0 0 0-18 0v17zm9 0V16a6 6 0 0 1 12 0v17h-5V16a1 1 0 0 0-2 0v17zm24 0V15h5v18z"/>
          <circle cx="36.5" cy="8" r="3.3" fill="currentColor" />
        </svg>
        <h1>设创展墙</h1>
        <span className="place" aria-live="polite"><Icon name="locate"/>{location}</span>
      </div>
      <nav aria-label="浏览工具">
        {room === 'studio' && <button className="hang-trigger" disabled={!!passage}
          aria-haspopup="dialog" onClick={() => { setFeedback(undefined); setPublishing(true) }}>
          <svg width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" strokeLinecap="round" strokeWidth="2" aria-hidden>
            <path d="M4 9h10M9 4v10"/>
          </svg>
          挂作品
        </button>}
        {hasMail && <button className="mail-trigger" data-unread={unread} aria-label="查看来信"
          aria-description={unread ? '有未读来信' : '已读来信'} disabled={!!passage}
          title="查看来信" aria-haspopup="dialog" onClick={() => useSocial.getState().showInbox(true)}>
          <Icon name="mail"/>
        </button>}
        <button aria-label="视角复位" title="视角复位 (R)" onClick={reset}><Icon name="reset" /></button>
        {document.fullscreenEnabled && <button aria-label={fullLabel} title={fullLabel}
          onClick={() => full ? document.exitFullscreen() : document.documentElement.requestFullscreen()}>
          <Icon name={full ? 'shrink' : 'expand'} />
        </button>}
        <button aria-label="操作说明" title="操作说明" onClick={() => help.current?.showModal()}><Icon name="help"/></button>
      </nav>
    </header>
    <div className="hints desktop">
      <span><b>{['W','A','S','D'].map(key => <kbd key={key}>{key}</kbd>)}</b>移动</span>
      <span><Icon name="drag"/>拖动旋转</span>
      <span><Icon name="zoom"/>滚轮缩放</span>
      {room === 'hall' && <span>{hint}</span>}
      {room === 'studio' && <span>点击作品看原图</span>}
    </div>
    <Joystick key={room} />
    <div className="touch-hint">{room === 'studio' ? '左右走动 · 点作品看原图' : room === 'hall' ? hint : '摇杆移动 · 拖动旋转'}</div>
    {feedback && stillOnWall && !hanging && room === 'studio' && !passage && <div className="wall-notice" role="status">
      {feedback.message}
      {feedback.workId && <button type="button" aria-label="查看刚挂的作品" onClick={() => {
        const { wall, openWork } = useVisit.getState()
        const slot = studioSlots[wall.order.indexOf(feedback.workId!)]
        if (slot) openWork(slot.id)
      }}>查看</button>}
    </div>}
    <dialog aria-labelledby={hanging ? undefined : publishing ? 'publish-title' : inbox ? 'mail-title' : 'guide'}
      aria-label={hanging ? '正在挂上《' + hanging.title + '》' : undefined}
      className={hanging ? 'hanging-panel' : publishing ? 'publish-panel' : inbox ? 'inbox-panel' : undefined}
      ref={help} onClose={() => {
        setNotice('')
        setPublishing(false)
        if (inbox) useSocial.getState().showInbox(false)
        if (useVisit.getState().hanging) useVisit.getState().finishHanging()
      }}
      onCancel={e => { if (e.currentTarget.querySelector('[aria-busy="true"]')) e.preventDefault() }} onClick={e => {
      if (!publishing && e.target === help.current) help.current.close()
    }}>
      {hanging ? <HangingFilm work={hanging} close={closeFilm}/> : publishing ? <PublishDialog close={(message, workId) => {
        if (!useVisit.getState().hanging) help.current?.close()
        if (message) setFeedback({ message, workId })
      }}/> : inbox ? <Inbox close={() => help.current?.close()}/> : <article>
        <button aria-label="关闭说明" onClick={() => help.current?.close()}><Icon name="close"/></button>
        <h2 id="guide">怎么逛展</h2>
        <p>用 WASD、方向键或摇杆移动。拖动画面转向，滚轮或双指缩放。按 R 或点右上角取景框复位。</p>
        <p>点门牌或走近门按 E 进出。走到楼梯尽头换层，途中可折返。</p>
        <p>门窗透出暖光，表示教室有新作。进门后提示消失，画框下的金色菱形会保留到你打开原图。</p>
        <p>点作品或用 Tab 选中后按回车。拖动可转动画板，双击、滚轮或双指放大后可平移。</p>
        <p>点「查看工作台」翻看过程稿。按 Esc 逐层返回。</p>
        <section className="social-demo">
          <div>
            <button role="switch" aria-checked={demo} onClick={() => useSocial.getState().toggleDemo()}>
              演示互动<span aria-hidden/>
            </button>
            {hasMail && <button onClick={() => { useSocial.getState().replay(); help.current?.close() }}>重演来信</button>}
          </div>
          <p>{demo ? '访客和来信均为模拟。看完自己挂的作品，或给示例作品留言，返回后点拿信的小人拆信。'
            : '演示已关闭。仍可给作品留言，内容仅保存在本机。'}</p>
        </section>
        <div className="demo-history">
          <button onClick={() => setNotice(useVisit.getState().resetSeen()
            ? '已重置示例浏览记录' : '本次浏览已重置，浏览器未能保存')}>重置示例浏览记录</button>
          <span role="status">{notice || '仅限本机浏览器'}</span>
        </div>
      </article>}
    </dialog>
  </>
}
