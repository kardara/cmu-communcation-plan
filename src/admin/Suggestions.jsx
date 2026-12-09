import { useState } from 'react'
import { remove, update } from '../lib/db.js'
import { ago, replyHoursLeft } from '../lib/dates.js'
import { Empty, Loading, Pill, useTable } from './ui.jsx'

const STATUS = [
  ['new', 'New', 'amber'],
  ['in_progress', 'In progress', 'blue'],
  ['answered', 'Answered', 'green'],
  ['closed', 'Closed', 'grey'],
]
const isOpen = (s) => s.status === 'new' || s.status === 'in_progress'

// The 48-hour promise, as a badge
export function Timer({ s }) {
  if (!isOpen(s)) return null
  const h = replyHoursLeft(s.created_at)
  if (h < 0) return <Pill tone="red">{-h} h late</Pill>
  return <Pill tone={h < 12 ? 'amber' : 'grey'}>{h} h left to reply</Pill>
}

function Suggestion({ s, ctx, onSaved }) {
  const { me, isComms, isAdmin, ministries, mName } = ctx
  const [reply, setReply] = useState(s.reply)
  const [publish, setPublish] = useState(s.publish)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const canAnswer = isComms || s.ministry_id === me.ministry_id

  const save = async (patch) => {
    setBusy(true)
    setError('')
    try {
      await update('suggestions', s.id, patch)
      onSaved()
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  const answer = () =>
    save({ reply: reply.trim(), publish, status: 'answered', answered_at: new Date().toISOString(), answered_by: me.email })

  const mailto =
    s.email &&
    `mailto:${s.email}?subject=${encodeURIComponent('Your message to the CMU-Africa Student Guild')}&body=${encodeURIComponent(
      `Hello${s.name ? ` ${s.name}` : ''},\n\nThank you for writing to the Guild. You asked:\n"${s.message}"\n\n${reply}\n\n${me.full_name}\n${me.title}`
    )}`

  return (
    <li className="sugg">
      <div className="item-top">
        <Pill tone={STATUS.find(([v]) => v === s.status)[2]}>{STATUS.find(([v]) => v === s.status)[1]}</Pill>
        <Timer s={s} />
        <span className="muted">
          {s.name || 'Anonymous'} · {ago(s.created_at)}
        </span>
        <span className="grow" />
        {canAnswer ? (
          <select
            className="route"
            value={s.ministry_id || ''}
            onChange={(e) => save({ ministry_id: e.target.value })}
            aria-label="Route to ministry"
          >
            {ministries.map((m) => (
              <option key={m.id} value={m.id}>
                → {m.name}
              </option>
            ))}
          </select>
        ) : (
          <span className="muted">→ {mName(s.ministry_id)}</span>
        )}
      </div>
      <p className="sugg-msg">{s.message}</p>

      {canAnswer && (
        <>
          <textarea
            rows={3}
            placeholder="Write the reply…"
            value={reply}
            onChange={(e) => setReply(e.target.value)}
          />
          <label className="check">
            <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} />
            Show on the site in “You asked, we answered” (without the name)
          </label>
          {error && <p className="form-error">{error}</p>}
          <div className="item-actions">
            <button type="button" className="a-btn primary small" disabled={busy || !reply.trim()} onClick={answer}>
              {s.status === 'answered' ? 'Update reply' : 'Save as answered'}
            </button>
            {s.status === 'new' && (
              <button type="button" className="a-btn small" disabled={busy} onClick={() => save({ status: 'in_progress' })}>
                Working on it
              </button>
            )}
            {isOpen(s) && (
              <button type="button" className="a-btn small" disabled={busy} onClick={() => save({ status: 'closed' })}>
                Close without reply
              </button>
            )}
            {mailto && reply.trim() && (
              <a className="a-btn small" href={mailto}>
                Email the reply to {s.email}
              </a>
            )}
            {isAdmin && (
              <button
                type="button"
                className="a-btn small danger"
                disabled={busy}
                onClick={() => remove('suggestions', s.id).then(onSaved)}
              >
                Delete
              </button>
            )}
          </div>
        </>
      )}
    </li>
  )
}

export default function Suggestions({ ctx }) {
  const { me, isComms, ministries } = ctx
  const [rows, reload, error] = useTable('suggestions')
  const [tab, setTab] = useState('open')
  const [ministry, setMinistry] = useState(isComms ? '' : me.ministry_id)

  if (!rows) return <Loading error={error} />

  const shown = rows
    .filter((s) => (tab === 'open' ? isOpen(s) : tab === 'done' ? !isOpen(s) : true))
    .filter((s) => !ministry || s.ministry_id === ministry)
    .sort((a, b) => (tab === 'open' ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at)))
  const late = rows.filter((s) => isOpen(s) && replyHoursLeft(s.created_at) < 0 && (!ministry || s.ministry_id === ministry))

  return (
    <div className="page">
      <div className="toolbar">
        <div className="tabs">
          {[
            ['open', 'Open'],
            ['done', 'Answered & closed'],
            ['all', 'All'],
          ].map(([id, label]) => (
            <button key={id} type="button" className={tab === id ? 'is-active' : ''} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
        <select value={ministry} onChange={(e) => setMinistry(e.target.value)} aria-label="Ministry">
          <option value="">All ministries</option>
          {ministries.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <span className="grow" />
        {late.length > 0 && <Pill tone="red">{late.length} past the 48-hour promise</Pill>}
      </div>

      {shown.length === 0 ? (
        <Empty>{tab === 'open' ? 'Inbox zero. Every message has a reply.' : 'Nothing here yet.'}</Empty>
      ) : (
        <ul className="items">
          {shown.map((s) => (
            <Suggestion key={s.id + s.status + s.ministry_id} s={s} ctx={ctx} onSaved={reload} />
          ))}
        </ul>
      )}
    </div>
  )
}
