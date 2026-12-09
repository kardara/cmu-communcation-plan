import { useState } from 'react'
import Icon from '../Icon.jsx'
import { SPOTLIGHT_FORM_URL } from '../config.js'
import { insert, remove, update } from '../lib/db.js'
import { fmtDate } from '../lib/dates.js'
import { Loading, Modal, Pill, RecordForm, useTable } from './ui.jsx'

export const STAGES = [
  ['candidate', 'Candidates'],
  ['scheduled', 'Scheduled'],
  ['drafted', 'Drafted'],
  ['awaiting_approval', 'Awaiting approval'],
  ['approved', 'Approved'],
  ['published', 'Published'],
]

const FIELDS = [
  { k: 'full_name', label: 'Full name', required: true },
  { k: 'kind', label: 'Feature', type: 'select', required: true, options: [['student', 'Student of the Week (Sat)'], ['project', 'Project Showcase (Sun)']] },
  { k: 'email', label: 'Email', type: 'email' },
  { k: 'program', label: 'Program', type: 'select', options: [['MSIT', 'MSIT'], ['MS ECE', 'MS ECE'], ['MS EAI', 'MS EAI'], ['Other', 'Other']] },
  { k: 'class_year', label: 'Class of' },
  { k: 'country', label: 'Country' },
  { k: 'status', label: 'Stage', type: 'select', required: true, options: [...STAGES, ['declined', 'Declined / withdrawn']] },
  { k: 'publish_on', label: 'Publish on', type: 'date' },
  { k: 'bio', label: 'Short bio and interests', type: 'textarea', rows: 3 },
  { k: 'project', label: 'Project (for a showcase)', type: 'textarea', rows: 2 },
  { k: 'photo_url', label: 'Photo link', type: 'url', wide: true },
  { k: 'notes', label: 'Team notes', type: 'textarea', rows: 2 },
]

// Who has been featured so far, to keep coverage fair across programs and countries
function Coverage({ rows }) {
  const done = rows.filter((r) => r.status === 'published')
  const count = (k) =>
    Object.entries(done.reduce((acc, r) => ({ ...acc, [r[k] || '—']: (acc[r[k] || '—'] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1])
  return (
    <div className="coverage">
      <span>
        <strong>{done.length}</strong> featured so far (goal: 40 this semester)
      </span>
      {['program', 'country'].map((k) => (
        <span key={k}>
          {count(k).map(([v, n]) => (
            <Pill key={v}>
              {v} · {n}
            </Pill>
          ))}
        </span>
      ))}
    </div>
  )
}

export default function Spotlights() {
  const [rows, reload, error] = useTable('spotlights')
  const [editing, setEditing] = useState(null)
  const [showDeclined, setShowDeclined] = useState(false)

  if (!rows) return <Loading error={error} />

  const save = async (v) => {
    const { id, created_at, ...row } = v
    if (id) await update('spotlights', id, row)
    else await insert('spotlights', row)
    setEditing(null)
    reload()
  }
  const move = async (r, dir) => {
    const i = STAGES.findIndex(([s]) => s === r.status)
    await update('spotlights', r.id, { status: STAGES[i + dir][0] })
    reload()
  }
  const cols = showDeclined ? [...STAGES, ['declined', 'Declined']] : STAGES

  return (
    <div className="page">
      <div className="toolbar">
        <button type="button" className="a-btn primary" onClick={() => setEditing({ kind: 'student', status: 'candidate' })}>
          + Add a student
        </button>
        {SPOTLIGHT_FORM_URL && (
          <a className="a-btn" href={SPOTLIGHT_FORM_URL} target="_blank" rel="noreferrer">
            Open the sign-up form
          </a>
        )}
        <label className="check">
          <input type="checkbox" checked={showDeclined} onChange={(e) => setShowDeclined(e.target.checked)} /> Show declined
        </label>
        <span className="grow" />
        <span className="muted">Pick on Wednesday · draft to student by Thursday · publish Sat/Sun 10:00</span>
      </div>

      <Coverage rows={rows} />

      <div className="board">
        {cols.map(([stage, label], si) => {
          const cards = rows
            .filter((r) => r.status === stage)
            .sort((a, b) => (a.publish_on || '9').localeCompare(b.publish_on || '9'))
          return (
            <section key={stage} className="col">
              <h2>
                {label} <span>{cards.length}</span>
              </h2>
              {cards.map((r) => (
                <article key={r.id} className="kcard">
                  <button type="button" className="kcard-main" onClick={() => setEditing(r)}>
                    <Pill tone={r.kind === 'project' ? 'blue' : 'red'}>{r.kind === 'project' ? 'Project' : 'Student'}</Pill>
                    <strong>{r.full_name}</strong>
                    <span className="muted">{[r.program, r.class_year && `’${r.class_year.slice(-2)}`, r.country].filter(Boolean).join(' · ')}</span>
                    {r.publish_on && <span className="muted inline-flex items-center gap-1"><Icon name="calendar" size={13} /> {fmtDate(r.publish_on)}</span>}
                  </button>
                  {stage !== 'declined' && (
                    <div className="kcard-move">
                      <button type="button" disabled={si === 0} onClick={() => move(r, -1)} aria-label="Back one stage">
                        <Icon name="back" size={15} className="mx-auto" />
                      </button>
                      <button type="button" disabled={si === STAGES.length - 1} onClick={() => move(r, 1)} aria-label="Next stage">
                        <Icon name="arrow" size={15} className="mx-auto" />
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </section>
          )
        })}
      </div>

      {editing && (
        <Modal title={editing.id ? editing.full_name : 'Add a student'} onClose={() => setEditing(null)}>
          {editing.status === 'awaiting_approval' && (
            <p className="note">Consent first: publish only after the student approves the final post.</p>
          )}
          <RecordForm
            fields={FIELDS}
            initial={editing}
            onSave={save}
            onCancel={() => setEditing(null)}
            onDelete={
              editing.id
                ? async () => {
                    await remove('spotlights', editing.id)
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
