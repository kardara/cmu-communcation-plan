import { useState } from 'react'
import { insert, remove, update } from '../lib/db.js'
import { addDays, fmtDate, fmtTime, mondayOf, nextUpdateMonday, ymd } from '../lib/dates.js'
import { Empty, Loading, Modal, Pill, RecordForm, useTable } from './ui.jsx'

export default function Calendar({ ctx }) {
  const { me, isComms, ministries, mName } = ctx
  const [rows, reload, error] = useTable('events')
  const [editing, setEditing] = useState(null)
  const [past, setPast] = useState(false)
  const [note, setNote] = useState('')

  if (!rows) return <Loading error={error} />

  const today = ymd()
  const canEdit = (e) => isComms || e.ministry_id === me.ministry_id
  const shown = rows
    .filter((e) => (past ? ymd(e.starts_at) < today : ymd(e.starts_at) >= today))
    .sort((a, b) => (past ? b.starts_at.localeCompare(a.starts_at) : a.starts_at.localeCompare(b.starts_at)))

  // Group by week (Monday)
  const weeks = []
  for (const e of shown) {
    const w = mondayOf(ymd(e.starts_at))
    if (weeks.at(-1)?.[0] !== w) weeks.push([w, []])
    weeks.at(-1)[1].push(e)
  }

  const fields = [
    { k: 'title', label: 'Title', required: true, wide: true },
    { k: 'starts_at', label: 'Starts', type: 'datetime', required: true },
    { k: 'ends_at', label: 'Ends', type: 'datetime' },
    { k: 'location', label: 'Where' },
    {
      k: 'ministry_id', label: 'Ministry', type: 'select', required: true, disabled: !isComms,
      options: ministries.map((m) => [m.id, m.name]),
    },
    { k: 'description', label: 'Description', type: 'textarea', rows: 3 },
    { k: 'link', label: 'Link', type: 'url', wide: true },
    { k: 'public', label: 'Show on the public site (untick for Guild-only meetings)', type: 'checkbox' },
  ]

  const save = async (v) => {
    const { id, created_at, ...row } = v
    if (id) await update('events', id, row)
    else await insert('events', { ...row, created_by: me.email })
    setEditing(null)
    reload()
  }

  // Send an event to the Monday update inbox as an item
  const toUpdate = async (e) => {
    const day = ymd(e.starts_at)
    const monday = mondayOf(day) >= nextUpdateMonday() ? mondayOf(day) : nextUpdateMonday()
    await insert('submissions', {
      title: e.title,
      category: 'event',
      ministry_id: e.ministry_id,
      happens_on: day,
      details: [fmtTime(e.starts_at), e.location, e.description].filter(Boolean).join(' · '),
      link: e.link || '',
      week_of: monday,
      created_by: me.email,
      status: 'pending',
      comms_note: '',
    })
    setNote(`“${e.title}” added to the update of Monday ${fmtDate(monday)}.`)
    setTimeout(() => setNote(''), 3000)
  }

  return (
    <div className="page">
      <div className="toolbar">
        <div className="tabs">
          <button type="button" className={!past ? 'is-active' : ''} onClick={() => setPast(false)}>
            Upcoming
          </button>
          <button type="button" className={past ? 'is-active' : ''} onClick={() => setPast(true)}>
            Past
          </button>
        </div>
        <span className="grow" />
        {note && <Pill tone="green">{note}</Pill>}
        <button
          type="button"
          className="a-btn primary"
          onClick={() =>
            setEditing({
              ministry_id: me.ministry_id,
              public: true,
              starts_at: new Date(`${addDays(today, 1)}T17:00:00+02:00`).toISOString(),
            })
          }
        >
          + Add an event
        </button>
      </div>

      {weeks.length === 0 && <Empty>{past ? 'No past events.' : 'Nothing scheduled. Add the first event.'}</Empty>}
      {weeks.map(([w, events]) => (
        <section key={w} className="card">
          <h2>Week of {fmtDate(w, { day: 'numeric', month: 'long' })}</h2>
          <ul className="cal">
            {events.map((e) => (
              <li key={e.id}>
                <div className="event-date small">
                  <span>{fmtDate(e.starts_at, { weekday: 'short' })}</span>
                  <strong>{fmtDate(e.starts_at, { day: 'numeric' })}</strong>
                </div>
                <div className="grow">
                  <strong>{e.title}</strong>
                  <p className="muted">
                    {fmtTime(e.starts_at)}
                    {e.ends_at && `–${fmtTime(e.ends_at)}`}
                    {e.location && ` · ${e.location}`} · {mName(e.ministry_id)}
                  </p>
                </div>
                {!e.public && <Pill>Guild only</Pill>}
                {canEdit(e) && (
                  <div className="item-actions">
                    {e.public && !past && (
                      <button type="button" className="a-btn small" onClick={() => toUpdate(e)}>
                        Add to Monday update
                      </button>
                    )}
                    <button type="button" className="a-btn small" onClick={() => setEditing(e)}>
                      Edit
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {editing && (
        <Modal title={editing.id ? 'Edit event' : 'Add an event'} onClose={() => setEditing(null)}>
          <RecordForm
            fields={fields}
            initial={editing}
            onSave={save}
            onCancel={() => setEditing(null)}
            onDelete={
              editing.id
                ? async () => {
                    await remove('events', editing.id)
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
