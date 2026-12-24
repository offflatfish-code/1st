import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { ProcessPage } from './works'

type Props = {
  title: string
  pages: ProcessPage[]
  index: number
  select: (index: number) => void
  back: () => void
}

function Sheet({ page }: { page: ProcessPage }) {
  const [failed, setFailed] = useState(false)
  return <div className="process-sheet">
    {failed ? <div className="reader-status" role="status">
      过程稿未加载
      <button type="button" onClick={() => setFailed(false)}>重试</button>
    </div> : <img alt={page.alt} src={page.image} draggable={false} onError={() => setFailed(true)}/>}
  </div>
}

export function ProcessViewer({ title, pages, index, select, back }: Props) {
  const backButton = useRef<HTMLButtonElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const page = pages[index]
  const multiple = pages.length > 1

  useLayoutEffect(() => {
    backButton.current?.focus({ preventScroll: true })
  }, [])

  useLayoutEffect(() => {
    const rail = strip.current
    if (rail && rail.scrollWidth > rail.clientWidth) {
      const current = rail.children[index] as HTMLElement
      rail.scrollLeft = current.offsetLeft - (rail.clientWidth - current.offsetWidth) / 2
    }
  }, [index])

  const step = (delta: number) => select((index + delta + pages.length) % pages.length)
  function keyDown(event: KeyboardEvent) {
    if (!multiple || event.altKey || event.metaKey || event.ctrlKey) return
    if (event.key === 'ArrowLeft') step(-1)
    else if (event.key === 'ArrowRight') step(1)
    else return
    event.preventDefault()
  }

  return <section className="process" onKeyDown={keyDown} aria-labelledby="process-title">
    <div className="process-head">
      <button className="back-wall" onClick={back} ref={backButton}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 12H4m7-7-7 7 7 7"/></svg>
        返回成品
      </button>
      <h2 id="process-title">{title}<span>工作台</span></h2>
      {multiple && <span className="page-count">{index + 1} / {pages.length}</span>}
    </div>
    <figure aria-live="polite" aria-atomic="true">
      <Sheet page={page} key={index}/>
      <figcaption><strong>{page.label}</strong>{page.note}</figcaption>
    </figure>
    {multiple && <div className="process-switch" role="group" aria-label="翻看过程稿">
      <button className="page-step" aria-label="上一张过程稿" onClick={() => step(-1)}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><path d="M12 4l-6 6 6 6"/></svg>
      </button>
      <div className="drafts" ref={strip}>
        {pages.map((item, i) => <button key={i} aria-pressed={i === index} onClick={() => select(i)}>
          <img alt="" src={item.image} draggable={false} onError={e => { e.currentTarget.hidden = true }}/>
          {item.label}
        </button>)}
      </div>
      <button className="page-step" aria-label="下一张过程稿" onClick={() => step(1)}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><path d="M8 4l6 6-6 6"/></svg>
      </button>
    </div>}
  </section>
}
