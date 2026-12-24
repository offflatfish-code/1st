import { useEffect, useState, type FormEvent } from 'react'
import { useVisit } from '../world/visit'
import { roomName } from '../world/rooms'
import { courses, coursesOn } from './exhibition'
import { acceptedTypes, importImage, maxMB } from './imageImport'
import { ChangedElsewhere, commitLocal, mountWork, newRevision, releaseWork, type LocalRecord } from './localWorks'

type Draft = Pick<LocalRecord, 'title' | 'major' | 'description' | 'process'> & { image?: LocalRecord['image'] }
const blank: Draft = { title: '', major: '', description: '' }

function usePreview(blob?: Blob) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) { setUrl(undefined); return }
    const src = URL.createObjectURL(blob)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [blob])
  return url
}

function AddPicture() {
  return <svg width="78" height="68" viewBox="0 0 78 68" fill="none" aria-hidden>
    <g transform="rotate(-7 37 34)">
      <rect x="5" y="9" width="56" height="49" rx="5" fill="#c7a47c" />
      <rect x="5" y="7" width="56" height="49" rx="5" fill="#fffaf0" stroke="#c8aa87"/>
      <rect x="10" y="12" width="46" height="39" rx="2" fill="#f1debe"/>
      <circle cx="40" cy="24" r="7" fill="#dc9550"/>
      <path d="M10 42 22 29q2-2 4 0l21 22H12q-2 0-2-2Z" fill="#839977"/>
      <path d="m22 51 20-16q2-2 5 0l9 7v7q0 2-2 2Z" fill="#42695d"/>
    </g>
    <circle cx="59" cy="49" r="14" fill="#b74e31" stroke="#fffaf0" strokeWidth="3"/>
    <path d="M53 49h12m-6-6v12" stroke="white" strokeWidth="2.2" strokeLinecap="round"/>
  </svg>
}

// Reuse the controls' native modal so keyboard, pointer capture and joystick pause together.
export function PublishDialog({ close }: { close: (message?: string, workId?: string) => void }) {
  const floor = useVisit(s => s.floor)
  // Freeze the editor's baseline. Other tabs can update the room while a draft is open.
  const [local] = useState(() => useVisit.getState().catalogue.local)
  const list = coursesOn(floor)
  const [course, select] = useState(list[0])
  const previous = local[course]?.record
  // Switching between empty courses carries the new submission. An occupied course
  // has its own editable draft and is never overwritten just by switching tabs.
  const key = previous?.id ?? 'new'
  const [drafts, edit] = useState<Record<string, Draft>>({})
  const draft = drafts[key] ?? previous ?? blank
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const preview = usePreview(draft.image?.preview)
  const process = usePreview(draft.process?.image)
  const busy = reading || saving

  function update(change: Partial<Draft>) {
    edit(current => ({ ...current, [key]: { ...(current[key] ?? previous ?? blank), ...change } }))
  }

  async function choose(file: File | undefined, isProcess = false) {
    if (!file || busy || removing) return
    setReading(true)
    setError('')
    try {
      const image = await importImage(file)
      if (isProcess) update({ process: { image: image.original, note: draft.process?.note ?? '' } })
      else update({ image })
    } catch (err) {
      setError(err instanceof Error ? err.message : '图片读取失败，请重新选择。')
    } finally {
      setReading(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const { image, title, major, description } = draft
    if (!removing && (!image || !title.trim() || !major.trim())) {
      setError('请选一张成品图，填写作品标题和作者专业。')
      return
    }
    setError('')
    setSaving(true)
    try {
      const revision = newRevision()
      const record: LocalRecord | undefined = !removing && image ? {
        revision, id: previous?.image === image ? previous.id : 'local:' + revision,
        course, image, title: title.trim(), major: major.trim(), description: description.trim(),
        process: draft.process && { image: draft.process.image, note: draft.process.note.trim() },
      } : undefined
      const work = record && mountWork(record)
      try {
        await commitLocal(course, previous, record)
      } catch (err) {
        if (work) releaseWork(work)
        throw err
      }
      const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches
      useVisit.getState().changeLocal(course, work, motion)
      close(work ? '已挂到「' + courses[course].name + '」' : '作品已撤下，原展位已恢复', work?.id)
    } catch (err) {
      setError(err instanceof ChangedElsewhere ? err.message : '无法保存，请检查浏览器存储权限和可用空间。原展墙已保留。')
      setSaving(false)
    }
  }

  return <form onSubmit={submit} className="publish-form" aria-busy={saving}>
    <div className="publish-heading">
      <h2 id="publish-title">{previous ? '我的展位' : '挂一件作品'}</h2>
      <span>{roomName(floor)}</span>
      <button type="button" aria-label="关闭布展" disabled={saving} onClick={() => close()}>
        <svg width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M5 5l10 10M15 5 5 15"/>
        </svg>
      </button>
    </div>
    <div className="publish-body" inert={saving || removing}>
      <div className="print-column">
        <label className={'print-picker' + (dragging ? ' dragging' : '')}
          onDragOver={e => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => { e.preventDefault(); setDragging(false); void choose(e.dataTransfer.files[0]) }}>
          <input type="file" accept={acceptedTypes.join(',')} aria-label="成品图" disabled={busy}
            onChange={e => { void choose(e.target.files?.[0]); e.target.value = '' }}/>
          <span className="print-mat">
            {preview ? <img alt="上墙预览" src={preview}/> : <AddPicture/>}
          </span>
          <strong>{preview ? '更换成品图' : '选择成品图'}</strong>
          <small>{draft.image ? draft.image.width + ' × ' + draft.image.height + ' px'
            : 'JPG、PNG、WebP · 每张 ≤ ' + maxMB + ' MB'}</small>
        </label>
        {previous && <button className="unhang" type="button" disabled={busy}
          onClick={() => { setRemoving(true); setError('') }}>撤下作品</button>}
      </div>
      <div className="entry-fields">
        <div className="course-choice" role="radiogroup" aria-label="展出课程">
          {list.map(id => <label key={id}>
            <input type="radio" name="course" value={id} checked={course === id} disabled={busy}
              onChange={() => { select(id); setError('') }}/>
            {courses[id].name}
            {local[id] && <i title="已有本机作品" aria-hidden/>}
          </label>)}
        </div>
        <label>作品标题<input value={draft.title} maxLength={30} required placeholder="给作品起个名字"
          onChange={e => update({ title: e.target.value })}/></label>
        <label>作者专业<input value={draft.major} maxLength={20} required placeholder="例如，环境设计"
          onChange={e => update({ major: e.target.value })}/></label>
        <label>一句话介绍<textarea value={draft.description} maxLength={100} rows={2}
          placeholder="你想让来看展的人注意到什么？" onChange={e => update({ description: e.target.value })}/></label>
        <div className="add-study">
          <label>
            <input type="file" accept={acceptedTypes.join(',')} aria-label="过程图" disabled={busy}
              onChange={e => { void choose(e.target.files?.[0], true); e.target.value = '' }}/>
            {process ? <img src={process} alt="过程稿预览"/> :
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                <path d="M4 10h12M10 4v12"/>
              </svg>}
            {draft.process ? '更换过程稿' : '添加过程稿'}
          </label>
          {draft.process ? <button type="button" disabled={busy} onClick={() => update({ process: undefined })}
            aria-label="移除过程图">移除</button> : <small>选填，限一张</small>}
        </div>
        {draft.process && <input aria-label="过程说明" maxLength={80} value={draft.process.note} disabled={reading}
          placeholder="记录这次尝试（选填）" onChange={e => update({ process: { image: draft.process!.image, note: e.target.value } })}/>}
      </div>
    </div>
    <div className="publish-bottom">
      {error && <div role="alert">{error}</div>}
      {removing && <div className="remove-note">撤下《{previous?.title}》会删除本机保存的这件作品和过程稿，并恢复示例。</div>}
      <div className="publish-actions">
        <span>{reading ? '正在读取图片…' : '仅保存在当前浏览器'}</span>
        <button type="button" disabled={saving} onClick={() => removing ? setRemoving(false) : close()}>取消</button>
        <button type="submit" className="publish-submit" formNoValidate={removing} disabled={busy || (!removing && !draft.image)}>
          {saving ? '保存中…' : removing ? '确认撤下' : previous ? '更新展墙' : '挂上展墙'}
        </button>
      </div>
    </div>
  </form>
}
