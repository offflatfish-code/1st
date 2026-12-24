import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { useVisit, type Viewing } from '../world/visit'
import { contain, readingArea } from './focus'
import { useImageZoom } from './useImageZoom'
import { courses } from './exhibition'
import { ProcessViewer } from './ProcessViewer'
import { WorkConversation } from '../social/WorkConversation'
import { useSocial } from '../social/socialStore'

function viewport() {
  return { width: window.innerWidth, height: window.innerHeight }
}

export function ArtworkViewer({ viewing }: { viewing: Viewing }) {
  const { work, slot, phase, letterId } = viewing
  const owned = useVisit(s => s.catalogue.local[work.course]?.id === work.id)
  const dialog = useRef<HTMLDialogElement>(null)
  const [size, resize] = useState(viewport)
  const [attempt, retry] = useState(0)
  const [failed, fail] = useState(false)
  const [original, setOriginal] = useState<HTMLImageElement>()
  const [displayed, setDisplayed] = useState('')
  const [inProcess, showProcess] = useState(false)
  const [draft, selectDraft] = useState(0)
  const trigger = useRef<HTMLButtonElement>(null)
  const bookmark = useRef<{ scale: number; x: number; y: number } | null>(null)
  const enabled = phase === 'reading'
  const area = readingArea(size)
  const image = contain(original ? { width: original.naturalWidth, height: original.naturalHeight } : work, area)
  const margin = (size.width - image.width) / 2
  const { stageRef, view, tilt, reset, zoomTo, panBy } = useImageZoom(image, area, enabled)
  const depth = Math.min(image.width, image.height) * 0.03
  const board: CSSProperties & { '--depth': string } = {
    ...image, '--depth': depth + 'px',
    transform: tilt
      ? `translateZ(${-tilt.retreat}px) rotateY(${tilt.yaw}deg) rotateX(${tilt.pitch}deg)`
      : 'none',
  }

  useLayoutEffect(() => {
    const el = dialog.current!
    const previous = letterId ? null : document.querySelector<HTMLButtonElement>('[data-slot="' + slot.id + '"]')
    el.showModal()
    const fit = () => resize(viewport())
    window.addEventListener('resize', fit)
    return () => {
      window.removeEventListener('resize', fit)
      el.close()
      previous?.focus({ preventScroll: true })
    }
  }, [slot.id, letterId])

  useEffect(() => {
    // Keep the preview visible during decode. An old request cannot replace a later selection.
    let active = true
    const file = new Image()
    file.src = work.original
    file.decode().then(() => {
      if (active) setOriginal(file)
    }).catch(() => {
      if (active) fail(true)
    })
    return () => { active = false }
  }, [work.original, attempt])

  useEffect(() => {
    if (enabled && !inProcess && displayed === original?.src) useVisit.getState().markSeen(work.id)
  }, [enabled, inProcess, displayed, original, work.id])

  function openProcess() {
    bookmark.current = { scale: view.scale, x: view.x / image.width, y: view.y / image.height }
    showProcess(true)
  }

  useLayoutEffect(() => {
    const saved = bookmark.current
    if (inProcess || !saved) return
    bookmark.current = null
    // A viewport resize fits the hidden board. Recover the same detail in
    // image coordinates, letting the existing zoom controls clamp new edges.
    if (saved.scale > 1 && view.scale === 1) {
      zoomTo(saved.scale)
      panBy(saved.x * image.width, saved.y * image.height)
    }
    trigger.current?.focus({ preventScroll: true })
  }, [inProcess, view.scale, image.width, image.height, zoomTo, panBy])

  function onKey(e: KeyboardEvent) {
    if (!enabled || inProcess || e.altKey || e.ctrlKey || e.metaKey ||
        (e.target instanceof HTMLElement && e.target.isContentEditable) ||
        e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return
    switch (e.key) {
      case '=': case '+': zoomTo(view.scale + 0.5); break
      case '-': zoomTo(view.scale - 0.5); break
      case '0': reset(); break
      case 'ArrowRight': panBy(-64, 0); break
      case 'ArrowLeft': panBy(64, 0); break
      case 'ArrowUp': panBy(0, 64); break
      case 'ArrowDown': panBy(0, -64); break
      default: return
    }
    e.preventDefault()
  }

  function close() {
    if (owned && !letterId && enabled && original && displayed === original.src) {
      useSocial.getState().visitOwn(work)
    }
    useVisit.getState().closeWork()
  }

  function back() {
    if (inProcess) showProcess(false)
    else close()
  }

  return <dialog ref={dialog} id="work-reader" aria-labelledby={inProcess ? 'process-title' : 'work-title'}
    data-phase={phase} onKeyDown={onKey} onCancel={e => { e.preventDefault(); back() }}>
    {/* Keep the board mounted. Its zoom, pan and the walk camera stay where the reader left them. */}
    <div hidden={inProcess}>
      <div className="reader-tools">
        <button type="button" className="back-wall" onClick={close} disabled={phase === 'leaving'}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
            <path d="M20 12H4m7-7-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          {letterId ? '返回原处' : '返回展墙'}
        </button>
        <div className="zoom-tools" role="group" aria-label="原图缩放">
          <button onClick={() => zoomTo(view.scale - 0.5)} title="缩小" aria-label="缩小" disabled={!enabled || view.scale <= 1}>−</button>
          <output aria-label="缩放比例">{Math.round(view.scale * 100)}%</output>
          <button onClick={() => zoomTo(view.scale + 0.5)} title="放大" aria-label="放大" disabled={!enabled || view.scale >= 5}>+</button>
          <button onClick={reset} title="适应窗口" aria-label="适应窗口" disabled={!enabled}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round">
              <path d="M3 8V4h4m10 0h4v4m0 8v4h-4M7 20H3v-4"/><rect x="7" y="8" width="10" height="8" rx="1"/>
            </svg>
          </button>
        </div>
      </div>
      <div ref={stageRef} className="reader-stage" role="group" aria-label="作品原图"
        aria-description="拖动转动画板，松手回正。放大后拖动查看细节。"
        style={{ ...area, perspective: view.scale === 1 ? Math.max(image.width, image.height) * 2.5 : 'none' }}
        data-enlarged={view.scale > 1} data-turning={!!tilt}>
        <div className="art-board" style={board}>
          <i className="edge-left" aria-hidden/><i className="edge-right" aria-hidden/>
          <i className="edge-top" aria-hidden/><i className="edge-bottom" aria-hidden/>
          <img draggable={false} alt={work.alt} src={original?.src ?? work.preview}
            onLoad={e => setDisplayed(e.currentTarget.currentSrc)}
            style={{ ...image, transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.scale + ')' }}/>
        </div>
      </div>
      <WorkConversation work={work} owned={owned} letterId={letterId} margin={margin}
        below={area.height - image.height >= 132 ? (area.height + image.height) / 4 : undefined}
        compact={margin < 246 || size.height < 480 || size.width < 720}
        visible={enabled && !inProcess && view.scale === 1 && !tilt} />
      <div className="reader-caption">
        <div className="art-info">
          <div className="art-byline">
            <h2 id="work-title">{work.title}</h2>
            <span>{courses[work.course].name}</span>
            <span><span className="author-label">作者专业 </span>{work.major}</span>
          </div>
          {original ? <p>{work.description}</p> : <div role="status" className="reader-status">
            {failed ? <>原图未加载，已保留预览<button onClick={() => { fail(false); retry(n => n+1) }}>重试</button></> : '正在加载原图…'}
          </div>}
        </div>
        {!!work.process?.length && <button ref={trigger} className="open-process" disabled={!enabled}
          onClick={openProcess}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor"
            strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6.5 17H3V3h12v2M9 7h12v14H9zM12 17l3-4 1.5 2 2-2"/>
          </svg>
          查看工作台
        </button>}
      </div>
    </div>
    {inProcess && work.process && <ProcessViewer title={work.title} pages={work.process}
      index={draft} select={selectDraft} back={back}/>}
  </dialog>
}
