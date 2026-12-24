import { useVisit } from '../world/visit'
import { letters } from './interaction'
import { useSocial } from './socialStore'

export function Inbox({ close }: { close: () => void }) {
  const social = useSocial()
  const catalogue = useVisit(s => s.catalogue)
  const mail = letters(social)
  return <>
    <div className="mail-top">
      <svg viewBox="0 0 44 36" width="45" height="38" aria-hidden>
        <path fill="#bd633f" d="M2 13 20 1q2-1.4 4 0l18 12v18H2z"/>
        <rect x="6" y="6" width="32" height="23" rx="2" fill="#fffcf2" stroke="#e2bb84"/>
        <path d="M13 12h17m-17 4h10" stroke="#d4b892" strokeLinecap="round" strokeWidth="1.6"/>
        <path fill="#df985f" d="m2 13 20 12 20-12v18q0 3-3 3H5q-3 0-3-3Z"/>
        <path fill="#f5bb72" d="m3 33 17-12q2-1.5 4 0l17 12-2 1H5z"/>
        <circle cx="22" cy="23" r="4" fill="#ae4e35"/>
      </svg>
      <div><h2 id="mail-title">我的来信</h2><small>示例来信 · 仅本机可见</small></div>
      <button aria-label="关闭来信" onClick={close}>
        <svg viewBox="0 0 20 20" width="20" height="20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
          <path d="m5 5 10 10m0-10L5 15"/>
        </svg>
      </button>
    </div>
    <div className="mail-list">
      {!mail.length && <p>暂时没有来信</p>}
      {mail.map(letter => {
        const work = catalogue.byId.get(letter.workId)
        const verb = letter.replyTo ? '回复' : '留言'
        const title = work?.title ?? letter.workTitle
        const unread = letter.mail === 'unread'
        return <div key={letter.id} className="mail-row">
          <button className="mail-item" disabled={!work} data-unread={unread}
            aria-label={'查看《' + title + '》的' + verb}
            aria-description={(unread ? '未读，' : '已读，') + letter.text}
            onClick={() => {
              if (!useVisit.getState().openLetter(letter.workId, letter.id)) return
              social.markRead(letter.id)
              social.showInbox(false)
            }}>
            <span className="mail-from">{letter.major}<small>{letter.replyTo ? '回复了你的留言' : '在你的作品下留言'}</small></span>
            <span className="mail-text">{letter.text}</span>
            <span className="mail-link"><span>《{title}》</span>
              {work ? <strong>去看看 <span aria-hidden>→</span></strong> : <small>作品已撤下或换图</small>}
            </span>
          </button>
          {!work && unread && <button className="mail-read" onClick={() => social.markRead(letter.id)}>标为已读</button>}
        </div>
      })}
    </div>
    {social.unsaved && <p role="status">浏览器无法保存，本次来信仅在当前页面有效。</p>}
  </>
}
