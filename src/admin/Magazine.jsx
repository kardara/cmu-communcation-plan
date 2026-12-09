import { useState } from 'react'
import { MAGAZINE_NAME } from '../config.js'
import { insert, remove, update } from '../lib/db.js'
import { fmtDate, ymd } from '../lib/dates.js'
import { Empty, Loading, Modal, Pill, RecordForm, useTable } from './ui.jsx'

const ISSUE_STAGES = [
  ['open_call', 'Open call', '1st–10th'],
  ['editing', 'Write & edit', '11th–15th'],
  ['design', 'Design', '16th–20th'],
  ['review', 'Final check', 'to last Thu'],
  ['published', 'Published', 'last Friday'],
]
const STORY_STAGES = [
  ['pitch', 'Pitch', 'grey'],
  ['writing', 'Writing', 'blue'],
  ['editing', 'Editing', 'blue'],
  ['design', 'In design', 'amber'],
  ['approved', 'Approved', 'green'],
  ['dropped', 'Dropped', 'red'],
]
const SECTIONS = ['Cover story', 'Student of the Month', 'Research & projects', 'Clubs & events', 'Careers & alumni', 'Voices']

export default function Magazine({ ctx }) {
  const [issues, reloadIssues, e1] = useTable('magazine_issues')
  const [stories, reloadStories, e2] = useTable('magazine_stories')
  const [members] = useTable('members')
  const [picked, setPicked] = useState(null)
  const [editing, setEditing] = useState(null) // { type: 'issue' | 'story', row }

  if (!issues || !stories) return <Loading error={e1 || e2} />

  const sorted = [...issues].sort((a, b) => b.number - a.number)
  const issue = sorted.find((i) => i.id === picked) || sorted[0]
  const mine = issue ? stories.filter((s) => s.issue_id === issue.id) : []
  const team = (members || []).filter((m) => m.role !== 'minister' || m.ministry_id === 'comms')
  const stageIndex = issue ? ISSUE_STAGES.findIndex(([s]) => s === issue.status) : -1

  const issueFields = [
    { k: 'number', label: 'Issue number', type: 'number', required: true },
    { k: 'month', label: 'Month (first day)', type: 'date', required: true },
    { k: 'title', label: 'Cover title', wide: true },
    { k: 'status', label: 'Stage', type: 'select', required: true, options: ISSUE_STAGES.map(([v, l]) => [v, l]) },
    { k: 'pdf_url', label: 'PDF / web link (when published)', type: 'url', hint: ' (shown on the site)' },
  ]
  const storyFields = [
    { k: 'title', label: 'Story', required: true, wide: true },
    { k: 'section', label: 'Section', type: 'select', required: true, options: SECTIONS.map((s) => [s, s]) },
    { k: 'stage', label: 'Stage', type: 'select', required: true, options: STORY_STAGES.map(([v, l]) => [v, l]) },
    { k: 'author', label: 'Author / contributor' },
    { k: 'owner', label: 'Team owner', type: 'select', options: team.map((m) => [m.email, m.full_name]) },
    { k: 'notes', label: 'Notes', type: 'textarea', rows: 3 },
  ]

  const save = async (v) => {
    const { id, created_at, ...row } = v
    const table = editing.type === 'issue' ? 'magazine_issues' : 'magazine_stories'
    const saved = id ? await update(table, id, row) : await insert(table, row)
    if (editing.type === 'issue') setPicked(saved.id)
    setEditing(null)
    reloadIssues()
    reloadStories()
  }
  const del = async () => {
    const table = editing.type === 'issue' ? 'magazine_issues' : 'magazine_stories'
    await remove(table, editing.row.id)
    if (editing.type === 'issue') setPicked(null)
    setEditing(null)
    reloadIssues()
    reloadStories()
  }
  const name = (email) => (members || []).find((m) => m.email === email)?.full_name || email

  return (
    <div className="page">
      <div className="toolbar">
        <strong>{MAGAZINE_NAME}</strong>
        {sorted.length > 0 && (
          <select value={issue?.id} onChange={(e) => setPicked(e.target.value)} aria-label="Issue">
            {sorted.map((i) => (
              <option key={i.id} value={i.id}>
                Issue {String(i.number).padStart(2, '0')} · {fmtDate(i.month, { month: 'long', year: 'numeric' })}
              </option>
            ))}
          </select>
        )}
        <span className="grow" />
        <button
          type="button"
          className="a-btn"
          onClick={() =>
            setEditing({
              type: 'issue',
              row: { number: (sorted[0]?.number || 0) + 1, month: `${ymd().slice(0, 7)}-01`, status: 'open_call', title: '', pdf_url: '' },
            })
          }
        >
          + New issue
        </button>
      </div>

      {!issue ? (
        <Empty>No issues yet. Start Issue 01: “Meet your Guild”.</Empty>
      ) : (
        <>
          <section className="card">
            <div className="item-top">
              <h2>
                Issue {String(issue.number).padStart(2, '0')}
                {issue.title && `: ${issue.title}`}
              </h2>
              <span className="grow" />
              <button type="button" className="a-btn small" onClick={() => setEditing({ type: 'issue', row: issue })}>
                Edit issue
              </button>
            </div>
            <ol className="stepper">
              {ISSUE_STAGES.map(([s, label, when], i) => (
                <li key={s} className={i < stageIndex ? 'done' : i === stageIndex ? 'now' : ''}>
                  <button type="button" onClick={() => update('magazine_issues', issue.id, { status: s }).then(reloadIssues)}>
                    <strong>{label}</strong>
                    <span>{when}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>

          <section className="card">
            <div className="item-top">
              <h2>Stories ({mine.filter((s) => s.stage !== 'dropped').length})</h2>
              <span className="grow" />
              <button
                type="button"
                className="a-btn primary small"
                onClick={() => setEditing({ type: 'story', row: { issue_id: issue.id, section: 'Voices', stage: 'pitch' } })}
              >
                + Add a story
              </button>
            </div>
            {mine.length === 0 && <Empty>No stories yet. Collect pitches from the 1st to the 10th.</Empty>}
            <table className="table">
              <tbody>
                {SECTIONS.flatMap((sec) =>
                  mine
                    .filter((s) => s.section === sec)
                    .map((s) => {
                      const [, label, tone] = STORY_STAGES.find(([v]) => v === s.stage)
                      return (
                        <tr key={s.id} onClick={() => setEditing({ type: 'story', row: s })}>
                          <td className="muted">{sec}</td>
                          <td>
                            <strong>{s.title}</strong>
                            {s.author && <span className="muted"> · by {s.author}</span>}
                          </td>
                          <td className="muted">{s.owner && name(s.owner)}</td>
                          <td>
                            <Pill tone={tone}>{label}</Pill>
                          </td>
                        </tr>
                      )
                    })
                )}
              </tbody>
            </table>
            <p className="muted small-print">Every piece is approved by the people featured before design.</p>
          </section>
        </>
      )}

      {editing && (
        <Modal title={editing.type === 'issue' ? 'Issue' : 'Story'} onClose={() => setEditing(null)}>
          <RecordForm
            fields={editing.type === 'issue' ? issueFields : storyFields}
            initial={editing.row}
            onSave={save}
            onCancel={() => setEditing(null)}
            onDelete={editing.row.id ? del : null}
          />
        </Modal>
      )}
    </div>
  )
}
