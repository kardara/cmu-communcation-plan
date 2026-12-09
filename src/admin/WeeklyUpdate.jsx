import { useState } from 'react'
import Icon from '../Icon.jsx'
import { insert, remove, update } from '../lib/db.js'
import { addDays, fmtDate, nextUpdateMonday, updateDeadline } from '../lib/dates.js'
import { CopyButton, Empty, Loading, Modal, Pill, RecordForm, useTable } from './ui.jsx'

export const CATEGORIES = [
  ['event', 'Event', '🗓', 'EVENTS'],
  ['deadline', 'Deadline', '⏰', 'DEADLINES'],
  ['opportunity', 'Opportunity', '💼', 'OPPORTUNITIES'],
  ['decision', 'Guild decision', '🏛', 'GUILD DECISIONS'],
  ['reminder', 'Reminder', '🔔', 'REMINDERS'],
]
const STATUS_TONE = { pending: 'amber', approved: 'green', rejected: 'red', published: 'blue' }

// The post for every channel, built from the approved items of the week
export function buildPost(items, monday, mName) {
  const lines = [`📣 This Week at CMU-Africa · week of ${fmtDate(monday, { day: 'numeric', month: 'long' })}`, '']
  for (const [cat, , icon, heading] of CATEGORIES) {
    const group = items
      .filter((i) => i.category === cat)
      .sort((a, b) => (a.happens_on || '9').localeCompare(b.happens_on || '9'))
    if (!group.length) continue
    lines.push(`${icon} ${heading}`)
    for (const i of group) {
      const when = i.happens_on ? ` (${fmtDate(i.happens_on)})` : ''
      lines.push(`• ${i.title}${when}${i.details ? `: ${i.details}` : ''}${i.link ? ` ${i.link}` : ''}`)
      lines.push(`  ↳ ${mName(i.ministry_id)}`)
    }
    lines.push('')
  }
  lines.push(`Questions or ideas? Ask the Guild: ${location.origin}/#ask`)
  return lines.join('\n')
}

export default function WeeklyUpdate({ ctx }) {
  const { me, isComms, ministries, mName } = ctx
  const [rows, reload, error] = useTable('submissions')
  const [monday, setMonday] = useState(nextUpdateMonday)
  const [editing, setEditing] = useState(null) // a row, or {} for new

  if (!rows) return <Loading error={error} />

  const week = rows.filter((r) => r.week_of === monday).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const ready = week.filter((r) => r.status === 'approved' || r.status === 'published')
  const deadline = updateDeadline(monday)
  const canEdit = (r) => isComms || (r.created_by === me.email && r.status === 'pending')

  const fields = [
    { k: 'title', label: 'Title', required: true, wide: true },
    { k: 'category', label: 'Type', type: 'select', required: true, options: CATEGORIES.map(([v, l]) => [v, l]) },
    {
      k: 'ministry_id', label: 'Ministry', type: 'select', required: true, disabled: !isComms,
      options: ministries.map((m) => [m.id, m.name]),
    },
    { k: 'happens_on', label: 'Date of the event or deadline', type: 'date' },
    { k: 'week_of', label: 'For the update of Monday', type: 'date', required: true, hint: ' (must be a Monday)' },
    { k: 'details', label: 'Details (one or two sentences)', type: 'textarea', rows: 3 },
    { k: 'link', label: 'Link (form, poster, registration)', type: 'url', wide: true },
  ]

  const save = async (v) => {
    const { id, created_at, ...row } = v
    if (id) await update('submissions', id, row)
    else await insert('submissions', { ...row, created_by: me.email, status: 'pending', comms_note: '' })
    setEditing(null)
    reload()
  }

  const setStatus = async (r, status) => {
    await update('submissions', r.id, { status })
    reload()
  }

  const publishAll = async () => {
    for (const r of week.filter((r) => r.status === 'approved')) await update('submissions', r.id, { status: 'published' })
    reload()
  }

  return (
    <div className="page">
      <div className="toolbar">
        <button type="button" className="a-btn" onClick={() => setMonday(addDays(monday, -7))} aria-label="Previous week">
          <Icon name="back" size={16} />
        </button>
        <strong className="week-label">Monday {fmtDate(monday, { day: 'numeric', month: 'long', year: 'numeric' })}</strong>
        <button type="button" className="a-btn" onClick={() => setMonday(addDays(monday, 7))} aria-label="Next week">
          <Icon name="arrow" size={16} />
        </button>
        <span className="muted">
          Deadline: {fmtDate(deadline.toISOString(), { weekday: 'long', day: 'numeric', month: 'short' })}, 5 PM
          {new Date() > deadline && ' (closed)'}
        </span>
        <span className="grow" />
        <button
          type="button"
          className="a-btn primary"
          onClick={() => setEditing({ category: 'event', ministry_id: me.ministry_id, week_of: monday })}
        >
          + Submit an item
        </button>
      </div>

      <div className={isComms ? 'split' : ''}>
        <section className="card">
          <h2>Items for this week ({week.length})</h2>
          {week.length === 0 && <Empty>No items yet. Ministers and clubs submit by Friday 5 PM.</Empty>}
          <ul className="items">
            {week.map((r) => (
              <li key={r.id}>
                <div className="item-top">
                  <Pill tone={STATUS_TONE[r.status]}>{r.status}</Pill>
                  <span className="muted">
                    {CATEGORIES.find(([c]) => c === r.category)?.[1]} · {mName(r.ministry_id)}
                    {r.happens_on && ` · ${fmtDate(r.happens_on)}`}
                  </span>
                </div>
                <strong>{r.title}</strong>
                {r.details && <p>{r.details}</p>}
                {r.comms_note && <p className="note">Comms: {r.comms_note}</p>}
                <div className="item-actions">
                  {isComms && r.status !== 'approved' && r.status !== 'published' && (
                    <button type="button" className="a-btn small good" onClick={() => setStatus(r, 'approved')}>
                      Approve
                    </button>
                  )}
                  {isComms && r.status === 'pending' && (
                    <button type="button" className="a-btn small" onClick={() => setStatus(r, 'rejected')}>
                      Decline
                    </button>
                  )}
                  {isComms && r.status === 'approved' && (
                    <button type="button" className="a-btn small" onClick={() => setStatus(r, 'pending')}>
                      Back to pending
                    </button>
                  )}
                  {canEdit(r) && (
                    <button type="button" className="a-btn small" onClick={() => setEditing(r)}>
                      Edit
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>

        {isComms && (
          <section className="card">
            <h2>The post</h2>
            <p className="muted">Built from approved items. Same text on WhatsApp, Instagram, LinkedIn, X and email.</p>
            <textarea className="post" readOnly value={buildPost(ready, monday, mName)} rows={18} />
            <div className="item-actions">
              <CopyButton text={buildPost(ready, monday, mName)} label="Copy the post" />
              {week.some((r) => r.status === 'approved') && (
                <button type="button" className="a-btn" onClick={publishAll}>
                  Mark as published
                </button>
              )}
            </div>
          </section>
        )}
      </div>

      {editing && (
        <Modal title={editing.id ? 'Edit item' : 'Submit an item for the Monday update'} onClose={() => setEditing(null)}>
          <RecordForm
            fields={
              isComms && editing.id
                ? [...fields, { k: 'comms_note', label: 'Note to the minister', type: 'textarea', rows: 2 }]
                : fields
            }
            initial={editing}
            onSave={save}
            onCancel={() => setEditing(null)}
            onDelete={
              editing.id && canEdit(editing)
                ? async () => {
                    await remove('submissions', editing.id)
                    setEditing(null)
                    reload()
                  }
                : null
            }
          />
        </Modal>
      )}
    </div>
  )
}
