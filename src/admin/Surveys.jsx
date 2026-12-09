// Surveys: build anonymous student surveys, read the results, and turn what students say into issues with an owner
import { useEffect, useMemo, useState } from 'react'
import Icon from '../Icon.jsx'
import { GUILD } from '../config.js'
import { fmtDate } from '../lib/dates.js'
import { insert, listWhere, remove, update } from '../lib/db.js'
import {
  NA,
  QUESTION_TYPES,
  SCALES,
  SCALE_NAMES,
  answerAt,
  blankSurvey,
  minutesToAnswer,
  campusSurveyTemplate,
  ratingItems,
  score,
  templateSections,
  uid,
} from '../surveys.js'
import { downloadCsv, useQr } from './tools.js'
import { CopyButton, Empty, Loading, Modal, Pill, RecordForm, useTable } from './ui.jsx'

const MIN_GROUP = 5 // never show results for a smaller group: it could identify people
const STATUS = {
  draft: ['Draft', 'grey'],
  open: ['Open', 'green'],
  closed: ['Closed', 'blue'],
}
const ISSUE_STATUS = [
  ['open', 'To do'],
  ['in_progress', 'In progress'],
  ['done', 'Done'],
]
const surveyUrl = (s) => `${location.origin}/s/${s.slug}`
const pct = (x) => (x == null ? '—' : `${Math.round(x * 100)}%`)
const isClosed = (s) => s.status === 'closed' || (s.status === 'open' && s.closes_at && new Date(s.closes_at) <= new Date())
const liveStatus = (s) => (isClosed(s) ? 'closed' : s.status)

function Stat({ label, value, sub, tone = '' }) {
  return (
    <div className={`stat cursor-default ${tone}`}>
      <strong>{value}</strong>
      <span>
        {label}
        {sub && <em className="block text-xs not-italic text-neutral-400">{sub}</em>}
      </span>
    </div>
  )
}

// One horizontal bar: thin, rounded end, single brand hue, details on hover or focus
function Bar({ label, sub, value, min = 0, max = 1, text, tip, dim }) {
  const w = value == null ? 0 : Math.max(2, ((value - min) / (max - min)) * 100)
  return (
    <li
      className={`group relative grid gap-1.5 py-2.5 outline-none md:grid-cols-[minmax(0,42%)_1fr_88px] md:items-center md:gap-4 ${dim ? 'opacity-55' : ''}`}
      tabIndex={tip ? 0 : undefined}
    >
      <div className="min-w-0">
        <p className="text-sm leading-snug font-semibold text-neutral-800">{label}</p>
        {sub && <p className="text-xs text-neutral-400">{sub}</p>}
      </div>
      <div className="h-2.5 rounded-full bg-neutral-100">
        <div className="h-full rounded-full bg-brand-600 transition-[width] duration-500" style={{ width: `${w}%` }} />
      </div>
      <p className="text-sm font-semibold text-neutral-900 tabular-nums md:text-right">{text}</p>
      {tip && (
        <div className="pointer-events-none absolute top-full right-0 z-10 hidden w-64 rounded-lg border border-neutral-200 bg-white p-3 text-xs text-neutral-600 shadow-xl group-hover:block group-focus:block">
          {tip}
        </div>
      )}
    </li>
  )
}

function Distribution({ s, scale }) {
  const labels = SCALES[scale] || SCALES.satisfaction
  return (
    <div className="grid gap-1">
      {[4, 3, 2, 1, 0].map((i) => (
        <div key={i} className="flex justify-between gap-3">
          <span>
            {i + 1} · {labels[i]}
          </span>
          <span className="tabular-nums">
            {s.counts[i]} ({s.n ? Math.round((s.counts[i] / s.n) * 100) : 0}%)
          </span>
        </div>
      ))}
      <div className="mt-1 flex justify-between border-t border-neutral-100 pt-1">
        <span>Doesn’t apply</span>
        <span className="tabular-nums">{s.na}</span>
      </div>
    </div>
  )
}

// ---------- Results ----------
function Results({ survey, responses }) {
  const segments = survey.sections.flatMap((s) => s.questions).filter((q) => q.type === 'choice' && q.segment)
  const [filter, setFilter] = useState(null) // { qid, value }
  const [view, setView] = useState('ranked') // ranked | sections
  const shown = filter ? responses.filter((r) => r.answers?.[filter.qid] === filter.value) : responses
  const items = ratingItems(survey).map((it) => ({
    ...it,
    s: score(shown, it.key),
  }))
  const rated = items.filter((it) => it.s.n > 0)
  const ranked = [...rated].sort((a, b) => a.s.avg - b.s.avg)
  const baseQs = survey.sections.flatMap((s) => s.questions).filter((q) => !q.showIf?.q).length // questions everyone sees
  const overall = rated.length ? rated.reduce((a, it) => a + it.s.avg, 0) / rated.length : null

  if (!responses.length)
    return (
      <section className="card">
        <Empty>No answers yet. Open the survey and share the link from the Share tab.</Empty>
      </section>
    )

  const exportSummary = () =>
    downloadCsv(
      `${survey.slug}-summary`,
      [
        ['sectionTitle', 'Section'],
        ['label', 'Item'],
        [(it) => (it.s.avg == null ? '' : it.s.avg.toFixed(2)), 'Average (1–5)'],
        [(it) => pct(it.s.top), 'Satisfied (4–5)'],
        [(it) => it.s.n, 'Answers'],
        [(it) => it.s.na, 'Not applicable'],
      ],
      items,
    )

  return (
    <div className="page">
      <div className="toolbar">
        {segments.length > 0 && (
          <>
            <span className="text-sm font-semibold text-neutral-600">Show results for</span>
            <select
              className="min-h-10 cursor-pointer rounded-md border border-neutral-300 bg-white px-3 text-sm"
              value={filter ? `${filter.qid}|${filter.value}` : ''}
              onChange={(e) => {
                const [qid, value] = e.target.value.split('|')
                setFilter(e.target.value ? { qid, value } : null)
              }}
              aria-label="Filter results"
            >
              <option value="">Everyone ({responses.length})</option>
              {segments.map((q) => (
                <optgroup key={q.id} label={q.label}>
                  {q.options.map((o) => {
                    const n = responses.filter((r) => r.answers?.[q.id] === o).length
                    return (
                      <option key={o} value={`${q.id}|${o}`} disabled={n < MIN_GROUP}>
                        {o} ({n < MIN_GROUP ? `fewer than ${MIN_GROUP}` : n})
                      </option>
                    )
                  })}
                </optgroup>
              ))}
            </select>
          </>
        )}
        <span className="grow" />
        <button type="button" className="a-btn" onClick={exportSummary}>
          Export summary CSV
        </button>
      </div>

      <div className="stats">
        <Stat
          label="Responses"
          value={shown.length}
          sub={`${filter ? `of ${responses.length} in total · ` : ''}${shown.filter((r) => Object.keys(r.answers || {}).length >= baseQs * 0.8).length} answered most questions`}
        />
        <Stat
          label="Overall score"
          value={overall == null ? '—' : `${overall.toFixed(1)} / 5`}
          sub="average of all rated items"
          tone="stat-red"
        />
        <Stat label="Lowest area" value={ranked[0] ? ranked[0].s.avg.toFixed(1) : '—'} sub={ranked[0]?.label} tone="stat-amber" />
        <Stat
          label="Highest area"
          value={ranked.at(-1) ? ranked.at(-1).s.avg.toFixed(1) : '—'}
          sub={ranked.at(-1)?.label}
          tone="stat-green"
        />
      </div>

      <section className="card">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="mb-1!">Where students are least satisfied</h2>
            <p className="muted text-sm">
              Average score from 1 (empty bar) to 5 (full bar), lowest first. Hover a bar for the detail. Faded rows have fewer than 3
              answers.
            </p>
          </div>
          <div className="tabs">
            <button type="button" className={view === 'ranked' ? 'is-active' : ''} onClick={() => setView('ranked')}>
              Ranked
            </button>
            <button type="button" className={view === 'sections' ? 'is-active' : ''} onClick={() => setView('sections')}>
              By section
            </button>
          </div>
        </div>
        {view === 'ranked' ? (
          <ul className="divide-y divide-neutral-100">
            {ranked.map((it) => (
              <Bar
                key={it.key}
                label={it.label}
                sub={it.sectionTitle}
                value={it.s.avg}
                min={1}
                max={5}
                dim={it.s.n < 3}
                text={`${it.s.avg.toFixed(1)} · ${pct(it.s.top)}`}
                tip={<Distribution s={it.s} scale={it.question.scale} />}
              />
            ))}
          </ul>
        ) : (
          survey.sections
            .filter((sec) => items.some((it) => it.sectionId === sec.id))
            .map((sec) => (
              <div key={sec.id} className="mt-4">
                <h3 className="text-xs font-bold tracking-wider text-neutral-500 uppercase">{sec.title}</h3>
                <ul className="divide-y divide-neutral-100">
                  {items
                    .filter((it) => it.sectionId === sec.id)
                    .map((it) => (
                      <Bar
                        key={it.key}
                        label={it.label}
                        value={it.s.avg}
                        min={1}
                        max={5}
                        dim={it.s.n < 3}
                        text={it.s.n ? `${it.s.avg.toFixed(1)} · ${pct(it.s.top)}` : 'No answers'}
                        tip={it.s.n ? <Distribution s={it.s} scale={it.question.scale} /> : null}
                      />
                    ))}
                </ul>
              </div>
            ))
        )}
        <p className="muted mt-3 text-xs">The percentage is the share who answered 4 or 5.</p>
      </section>

      {survey.sections.flatMap((sec) =>
        sec.questions
          .filter((q) => q.type === 'choice' || q.type === 'multi')
          .map((q) => {
            const answered = shown.filter((r) => (q.type === 'multi' ? r.answers?.[q.id]?.length : r.answers?.[q.id]))
            const counts = q.options.map((o) => [
              o,
              answered.filter((r) => (q.type === 'multi' ? r.answers[q.id].includes(o) : r.answers[q.id] === o)).length,
            ])
            if (q.type === 'multi') counts.sort((a, b) => b[1] - a[1])
            return (
              <section key={q.id} className="card">
                <h2 className="mb-1!">{q.label}</h2>
                <p className="muted mb-2 text-sm">
                  {answered.length} answered
                  {q.type === 'multi' ? ' · share of people who chose each option' : ''}
                </p>
                <ul className="divide-y divide-neutral-100">
                  {counts.map(([o, c]) => (
                    <Bar
                      key={o}
                      label={o}
                      value={answered.length ? c / answered.length : 0}
                      text={`${c} · ${pct(answered.length ? c / answered.length : 0)}`}
                    />
                  ))}
                </ul>
              </section>
            )
          }),
      )}
    </div>
  )
}

// ---------- Comments ----------
function Comments({ survey, responses, issues, reloadResponses, reloadIssues, ctx }) {
  const textQs = survey.sections
    .flatMap((s) => s.questions.map((q) => ({ ...q, section: s.title })))
    .filter((q) => q.type === 'short' || q.type === 'long')
  const [qid, setQid] = useState('')
  const [search, setSearch] = useState('')
  const [taking, setTaking] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const taken = new Set(issues.map((i) => i.details))
  const comments = []
  for (const q of textQs) {
    if (qid && q.id !== qid) continue
    for (const r of responses) {
      const t = (r.answers?.[q.id] || '').trim()
      if (t && t.toLowerCase().includes(search.toLowerCase())) comments.push({ q, r, t })
    }
  }

  return (
    <div className="page">
      <div className="toolbar">
        <select
          className="min-h-10 max-w-md cursor-pointer rounded-md border border-neutral-300 bg-white px-3 text-sm"
          value={qid}
          onChange={(e) => setQid(e.target.value)}
          aria-label="Question"
        >
          <option value="">All questions</option>
          {textQs.map((q) => (
            <option key={q.id} value={q.id}>
              {q.section}: {q.label}
            </option>
          ))}
        </select>
        <input
          type="search"
          placeholder="Search comments, e.g. wifi, shuttle"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="min-h-10 w-full max-w-xs rounded-md border border-neutral-300 px-3 text-sm focus:border-brand-600 focus:ring-4 focus:ring-brand-100 focus:outline-none"
          aria-label="Search comments"
        />
        <span className="grow" />
        <span className="muted text-sm">{comments.length} comments</span>
      </div>

      {comments.length === 0 ? (
        <section className="card">
          <Empty>{responses.length ? 'No comments match.' : 'No answers yet.'}</Empty>
        </section>
      ) : (
        <ul className="grid gap-3">
          {comments.map(({ q, r, t }) => (
            <li key={`${r.id}-${q.id}`} className="card grid gap-3">
              <p className="text-xs font-semibold tracking-wide text-neutral-400 uppercase">
                {q.section} · {q.label}
              </p>
              <p className="leading-relaxed whitespace-pre-line text-neutral-800">{t}</p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="muted text-xs">{fmtDate(r.created_at, { day: 'numeric', month: 'short' })}</span>
                <span className="grow" />
                {taken.has(t) ? (
                  <Pill tone="green">Taken on as an issue</Pill>
                ) : (
                  ctx.isComms && (
                    <button
                      type="button"
                      className="a-btn small primary"
                      onClick={() =>
                        setTaking({
                          title: t.split(/[.!?\n]/)[0].slice(0, 90),
                          details: t,
                          ministry_id: q.ministry_id || '',
                        })
                      }
                    >
                      <Icon name="flag" size={14} /> Take on as issue
                    </button>
                  )
                )}
                {ctx.isComms &&
                  (confirm === r.id ? (
                    <button
                      type="button"
                      className="a-btn small danger"
                      onClick={async () => {
                        await remove('survey_responses', r.id)
                        setConfirm(null)
                        reloadResponses()
                      }}
                    >
                      Remove this whole response?
                    </button>
                  ) : (
                    <button type="button" className="a-btn small" onClick={() => setConfirm(r.id)} title="For spam or abusive answers">
                      Remove
                    </button>
                  ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      {taking && (
        <Modal title="Take on as an issue" onClose={() => setTaking(null)}>
          <RecordForm
            fields={[
              {
                k: 'title',
                label: 'Short title',
                required: true,
                wide: true,
                hint: ' (e.g. Wi-Fi drops in room 201)',
              },
              {
                k: 'ministry_id',
                label: 'Ministry responsible',
                type: 'select',
                required: true,
                wide: true,
                options: ctx.ministries.map((m) => [m.id, m.name]),
              },
              {
                k: 'details',
                label: 'What the student said',
                type: 'textarea',
                rows: 4,
              },
            ]}
            initial={taking}
            saveLabel="Create issue"
            onSave={async (v) => {
              await insert('survey_issues', { ...v, survey_id: survey.id })
              setTaking(null)
              reloadIssues()
            }}
            onCancel={() => setTaking(null)}
          />
        </Modal>
      )}
    </div>
  )
}

// ---------- Issues ----------
function Issues({ survey, issues, reload, ctx }) {
  const [editing, setEditing] = useState(null)
  const [ministry, setMinistry] = useState('')
  const shown = issues.filter((i) => !ministry || i.ministry_id === ministry)
  const canEdit = (i) => ctx.isComms || i.ministry_id === ctx.me.ministry_id

  return (
    <div className="page">
      <div className="toolbar">
        <select
          className="min-h-10 cursor-pointer rounded-md border border-neutral-300 bg-white px-3 text-sm"
          value={ministry}
          onChange={(e) => setMinistry(e.target.value)}
          aria-label="Ministry"
        >
          <option value="">All ministries</option>
          {ctx.ministries.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <span className="muted text-sm">Issues come from comments (Comments tab) or can be added by hand.</span>
        <span className="grow" />
        {ctx.isComms && (
          <button type="button" className="a-btn primary" onClick={() => setEditing({ status: 'open', ministry_id: '' })}>
            + Add an issue
          </button>
        )}
        <button
          type="button"
          className="a-btn"
          disabled={!issues.length}
          onClick={() =>
            downloadCsv(
              `${survey.slug}-issues`,
              [
                ['title', 'Issue'],
                [(i) => ctx.mName(i.ministry_id), 'Ministry'],
                [(i) => ISSUE_STATUS.find(([k]) => k === i.status)?.[1], 'Status'],
                ['note', 'What we did'],
                ['details', 'What students said'],
              ],
              issues,
            )
          }
        >
          Export CSV
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {ISSUE_STATUS.map(([st, label]) => {
          const col = shown.filter((i) => i.status === st)
          return (
            <section key={st} className="card">
              <h2 className="flex items-center justify-between">
                {label} <Pill tone={st === 'done' ? 'green' : st === 'in_progress' ? 'amber' : 'grey'}>{col.length}</Pill>
              </h2>
              <ul className="grid gap-3">
                {col.map((i) => (
                  <li key={i.id} className="rounded-lg border border-neutral-200 p-4">
                    <p className="font-semibold text-neutral-900">{i.title}</p>
                    <p className="muted mt-1 text-xs">{ctx.mName(i.ministry_id)}</p>
                    {i.details && (
                      <p className="mt-2 line-clamp-3 border-l-2 border-neutral-200 pl-3 text-sm text-neutral-600 italic">{i.details}</p>
                    )}
                    {i.note && (
                      <p className="mt-2 text-sm text-neutral-800">
                        <strong>Update:</strong> {i.note}
                      </p>
                    )}
                    {canEdit(i) && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {ISSUE_STATUS.filter(([k]) => k !== st).map(([k, l]) => (
                          <button
                            key={k}
                            type="button"
                            className="a-btn small"
                            onClick={async () => {
                              await update('survey_issues', i.id, {
                                status: k,
                                updated_at: new Date().toISOString(),
                              })
                              reload()
                            }}
                          >
                            {l}
                          </button>
                        ))}
                        <button type="button" className="a-btn small" onClick={() => setEditing(i)}>
                          Edit
                        </button>
                      </div>
                    )}
                  </li>
                ))}
                {!col.length && <li className="muted text-sm">Nothing here.</li>}
              </ul>
            </section>
          )
        })}
      </div>

      {editing && (
        <Modal title={editing.id ? 'Issue' : 'Add an issue'} onClose={() => setEditing(null)}>
          <RecordForm
            fields={[
              { k: 'title', label: 'Short title', required: true, wide: true },
              {
                k: 'ministry_id',
                label: 'Ministry responsible',
                type: 'select',
                required: true,
                disabled: !ctx.isComms,
                options: ctx.ministries.map((m) => [m.id, m.name]),
              },
              {
                k: 'status',
                label: 'Status',
                type: 'select',
                required: true,
                options: ISSUE_STATUS,
              },
              {
                k: 'details',
                label: 'What students said',
                type: 'textarea',
                rows: 3,
              },
              {
                k: 'note',
                label: 'What we did or are doing (update)',
                type: 'textarea',
                rows: 3,
              },
            ]}
            initial={editing}
            onSave={async ({ title, ministry_id, status, details, note }) => {
              const row = {
                title,
                ministry_id,
                status,
                details,
                note,
                updated_at: new Date().toISOString(),
              }
              if (editing.id) await update('survey_issues', editing.id, row)
              else await insert('survey_issues', { ...row, survey_id: survey.id })
              setEditing(null)
              reload()
            }}
            onDelete={
              ctx.isComms && editing.id
                ? async () => {
                    await remove('survey_issues', editing.id)
                    setEditing(null)
                    reload()
                  }
                : null
            }
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}
    </div>
  )
}

// ---------- Share ----------
function Share({ survey }) {
  const link = surveyUrl(survey)
  const qr = useQr(link)
  const until = survey.closes_at ? ` before ${fmtDate(survey.closes_at, { weekday: 'long', day: 'numeric', month: 'long' })}` : ''
  const invite =
    `*${survey.title}*\n\n` +
    `How is CMU-Africa going for you? Classes, rooms, Wi-Fi, the shuttle, events, services, the Guild: tell us everything.\n\n` +
    `⏱ About ${minutesToAnswer(survey)} minutes · 🔒 Anonymous\n\nAnswer here${until}: ${link}\n\n— ${GUILD.name}`
  const reminder = `Reminder: the Guild survey${until ? ` closes${until.replace(' before', '')}` : ' is still open'}. If you haven't answered yet, it takes ${minutesToAnswer(survey)} minutes and it is anonymous: ${link}`

  return (
    <div className="page">
      {survey.status === 'draft' && (
        <p className="note">This survey is a draft, so students can’t open it yet. Open it from the button at the top when you’re ready.</p>
      )}
      <div className="split">
        {[
          ['Launch message', invite],
          ['Reminder (a few days later)', reminder],
        ].map(([title, text]) => (
          <section key={title} className="card">
            <h2>{title}</h2>
            <textarea className="post" rows={9} readOnly value={text} />
            <div className="item-actions">
              <CopyButton text={text} label="Copy message" />
              <a className="a-btn" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
                Share on WhatsApp
              </a>
            </div>
          </section>
        ))}
      </div>
      <section className="card">
        <h2>Link and QR code</h2>
        <div className="flex flex-wrap items-center gap-6">
          {qr && <img src={qr} alt="Survey QR code" className="w-40 rounded-lg border border-steel" />}
          <div className="grid gap-3">
            <a href={link} target="_blank" rel="noreferrer" className="font-semibold break-all text-brand-700 underline">
              {link}
            </a>
            <p className="muted text-sm">Put the QR code on posters, slides and classroom screens.</p>
            <div className="item-actions">
              <CopyButton text={link} label="Copy link" />
              {qr && (
                <a className="a-btn" href={qr} download={`${survey.slug}-qr.png`}>
                  Download QR (PNG)
                </a>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

// ---------- Edit survey (details, sections, questions) ----------
const lines = (t) =>
  t
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
const small = 'min-w-0 cursor-pointer rounded-md border border-neutral-300 bg-white px-2 py-1'

function QuestionEditor({ q, onChange, onRemove, onMove, ministries, earlier }) {
  const set = (patch) => onChange({ ...q, ...patch })
  const hasOptions = q.type === 'choice' || q.type === 'multi'
  const trigger = earlier.find((x) => x.id === q.showIf?.q)
  return (
    <div className={`grid gap-3 rounded-lg border bg-white p-4 ${q.showIf?.q ? 'border-brand-200 border-l-4' : 'border-neutral-200'}`}>
      <div className="grid gap-2 sm:grid-cols-[1fr_220px]">
        <input
          aria-label="Question"
          placeholder="Question"
          value={q.label}
          onChange={(e) => set({ label: e.target.value })}
          className="field py-2!"
        />
        <select
          aria-label="Type"
          value={q.type}
          onChange={(e) => {
            const type = e.target.value
            set({
              type,
              ...(type === 'grid' && !q.rows ? { rows: ['First item'], scale: 'satisfaction' } : {}),
              ...((type === 'choice' || type === 'multi') && !q.options ? { options: ['Option 1', 'Option 2'] } : {}),
              ...(type === 'rating' && !q.scale ? { scale: 'satisfaction' } : {}),
            })
          }}
          className="field cursor-pointer py-2!"
        >
          {QUESTION_TYPES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <input
        aria-label="Help text"
        placeholder="Help text under the question (optional)"
        value={q.help || ''}
        onChange={(e) => set({ help: e.target.value })}
        className="field py-2! text-sm!"
      />
      {(q.type === 'grid' || hasOptions) && (
        <label className="grid gap-1 text-sm font-semibold">
          {q.type === 'grid' ? 'Items to rate, one per line' : 'Options, one per line'}
          <textarea
            className="field text-sm!"
            rows={Math.max(3, (q.type === 'grid' ? q.rows : q.options || []).length)}
            value={((q.type === 'grid' ? q.rows : q.options) || []).join('\n')}
            onChange={(e) => set({ [q.type === 'grid' ? 'rows' : 'options']: e.target.value.split('\n') })}
            onBlur={(e) => set({ [q.type === 'grid' ? 'rows' : 'options']: lines(e.target.value) })}
          />
        </label>
      )}

      {earlier.length > 0 && (
        <div className="grid gap-2 rounded-md bg-neutral-50 p-3 text-sm">
          <label className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">Show</span>
            <select
              value={q.showIf?.q || ''}
              onChange={(e) => set({ showIf: e.target.value ? { q: e.target.value, in: [] } : undefined })}
              className={`${small} max-w-full`}
            >
              <option value="">always</option>
              {earlier.map((x) => (
                <option key={x.id} value={x.id}>
                  only if “{x.label.length > 60 ? `${x.label.slice(0, 60)}…` : x.label}” is…
                </option>
              ))}
            </select>
          </label>
          {trigger && (
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {trigger.options.map((o) => (
                <label key={o} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    className="accent-brand-600"
                    checked={(q.showIf.in || []).includes(o)}
                    onChange={(e) =>
                      set({
                        showIf: { ...q.showIf, in: e.target.checked ? [...(q.showIf.in || []), o] : q.showIf.in.filter((x) => x !== o) },
                      })
                    }
                  />
                  {o}
                </label>
              ))}
              {!q.showIf.in?.length && (
                <span className="font-semibold text-brand-700">Tick at least one answer, or nobody will see this question.</span>
              )}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        {(q.type === 'grid' || q.type === 'rating') && (
          <label className="flex min-w-0 max-w-full items-center gap-2">
            Scale
            <select value={q.scale || 'satisfaction'} onChange={(e) => set({ scale: e.target.value })} className={small}>
              {SCALE_NAMES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        )}
        {q.type === 'multi' && (
          <label className="flex min-w-0 max-w-full items-center gap-2">
            Max choices
            <input
              type="number"
              min="0"
              value={q.max || ''}
              onChange={(e) => set({ max: Number(e.target.value) || undefined })}
              className="w-16 rounded-md border border-neutral-300 px-2 py-1"
            />
          </label>
        )}
        <label className="flex min-w-0 max-w-full items-center gap-2" title="Which ministry follows up on answers to this question">
          Ministry
          <select value={q.ministry_id || ''} onChange={(e) => set({ ministry_id: e.target.value || undefined })} className={small}>
            <option value="">—</option>
            {ministries.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full items-center gap-2">
          <input
            type="checkbox"
            checked={!!q.required}
            onChange={(e) => set({ required: e.target.checked })}
            className="accent-brand-600"
          />
          Required
        </label>
        {q.type === 'choice' && (
          <label
            className="flex min-w-0 max-w-full items-center gap-2"
            title="Lets you filter results by this answer (groups of 5 or more only)"
          >
            <input
              type="checkbox"
              checked={!!q.segment}
              onChange={(e) => set({ segment: e.target.checked })}
              className="accent-brand-600"
            />
            Filter results by this
          </label>
        )}
        <span className="grow" />
        <button type="button" className="a-btn small" onClick={() => onMove(-1)} aria-label="Move question up">
          ↑
        </button>
        <button type="button" className="a-btn small" onClick={() => onMove(1)} aria-label="Move question down">
          ↓
        </button>
        <button type="button" className="a-btn small danger" onClick={onRemove}>
          Remove
        </button>
      </div>
    </div>
  )
}

// Tidy before saving: trim lists, drop empty questions and "show only if" rules that point nowhere
function cleanSections(sections) {
  const all = sections.flatMap((s) => s.questions)
  return sections.map((s) => ({
    ...s,
    questions: s.questions
      .filter((q) => q.label.trim())
      .map((q) => {
        const out = { ...q, rows: q.rows && lines(q.rows.join('\n')), options: q.options && lines(q.options.join('\n')) }
        const t = all.find((x) => x.id === q.showIf?.q && x.type === 'choice')
        if (!t) delete out.showIf
        else out.showIf = { q: t.id, in: (q.showIf.in || []).filter((o) => t.options.includes(o)) }
        return out
      }),
  }))
}

function Builder({ survey, responses, onSaved, ctx }) {
  const start = { title: survey.title, intro: survey.intro, thank_you: survey.thank_you, sections: survey.sections }
  const [v, setV] = useState(start)
  const [open, setOpen] = useState(() => new Set(survey.sections.length <= 2 ? survey.sections.map((s) => s.id) : []))
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = JSON.stringify(v) !== JSON.stringify(start)
  const sections = v.sections
  const setSections = (s) => setV((x) => ({ ...x, sections: typeof s === 'function' ? s(x.sections) : s }))
  useEffect(() => {
    if (!dirty) return
    const warn = (e) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const move = (arr, i, d) => {
    const j = i + d
    if (j < 0 || j >= arr.length) return arr
    const c = [...arr]
    ;[c[i], c[j]] = [c[j], c[i]]
    return c
  }
  const toggle = (id, on) =>
    setOpen((o) => {
      const n = new Set(o)
      ;(on ?? !n.has(id)) ? n.add(id) : n.delete(id)
      return n
    })
  const setSection = (i, patch) => setSections((ss) => ss.map((s, k) => (k === i ? { ...s, ...patch } : s)))
  const fromTemplate = templateSections(GUILD.term)
  const have = new Set(sections.map((s) => s.title.trim().toLowerCase()))
  // a survey made from the template, missing sections added to the template since
  const fromTpl = fromTemplate.filter((x) => have.has(x.title.trim().toLowerCase())).length >= 3
  const missingTpl = fromTpl ? fromTemplate.filter((x) => !have.has(x.title.trim().toLowerCase())) : []
  const addSection = (sec) => {
    setSections((ss) => {
      const last = ss.at(-1)
      // keep "Priorities" last if the survey has it
      const at = last && /priorit/i.test(last.title) ? ss.length - 1 : ss.length
      return [...ss.slice(0, at), sec, ...ss.slice(at)]
    })
    toggle(sec.id, true)
  }

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await update('surveys', survey.id, {
        title: v.title.trim() || survey.title,
        intro: v.intro,
        thank_you: v.thank_you,
        sections: cleanSections(sections),
      })
      setMsg('Saved.')
      setTimeout(() => setMsg(''), 2000)
      onSaved()
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  return (
    <div className="page">
      {responses.length > 0 && (
        <p className="note">
          {responses.length} students have already answered. Adding questions is fine, but renaming a rated item or removing a question
          separates or hides the answers already given.
        </p>
      )}

      {missingTpl.length > 0 && (
        <section className="card grid gap-3 border-brand-200! bg-brand-50/50">
          <h2 className="mb-0! flex items-center gap-2">
            <Icon name="star" size={18} className="text-brand-600" /> New in the template
          </h2>
          <p className="muted text-sm">This survey was created before these sections were added to the template.</p>
          <ul className="grid gap-2">
            {missingTpl.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-neutral-200 bg-white p-3">
                <span className="grow">
                  <strong>{x.title}</strong>
                  <span className="muted block text-sm">
                    {x.questions.length} questions · {x.description}
                  </span>
                </span>
                <button type="button" className="a-btn primary small" onClick={() => addSection(x)}>
                  Add to this survey
                </button>
              </li>
            ))}
          </ul>
          <p className="muted text-xs">Then click Save changes.</p>
        </section>
      )}

      <section className="card grid gap-4">
        <h2 className="mb-0!">Survey details</h2>
        <label className="grid gap-1.5 text-sm font-semibold">
          Title
          <input
            value={v.title}
            onChange={(e) => setV({ ...v, title: e.target.value })}
            className="field font-display text-xl! font-semibold"
          />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
          Introduction (first screen)
          <textarea rows={4} value={v.intro} onChange={(e) => setV({ ...v, intro: e.target.value })} className="field font-normal" />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
          Thank-you message
          <textarea
            rows={2}
            value={v.thank_you}
            onChange={(e) => setV({ ...v, thank_you: e.target.value })}
            className="field font-normal"
          />
        </label>
      </section>

      <div className="toolbar">
        <h2 className="m-0 text-lg font-semibold">
          {sections.length} sections · {sections.reduce((a, s) => a + s.questions.length, 0)} questions
        </h2>
        <span className="grow" />
        <button type="button" className="a-btn small" onClick={() => setOpen(new Set(sections.map((s) => s.id)))}>
          Expand all
        </button>
        <button type="button" className="a-btn small" onClick={() => setOpen(new Set())}>
          Collapse all
        </button>
      </div>

      {sections.map((s, i) => {
        const isOpen = open.has(s.id)
        const before = sections.slice(0, i).flatMap((x) => x.questions)
        return (
          <section key={s.id} className="card grid gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => toggle(s.id)}
                className="flex min-w-0 grow cursor-pointer items-center gap-3 text-left"
                aria-expanded={isOpen}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <strong className="block truncate font-display text-lg">{s.title || 'Untitled section'}</strong>
                  <span className="muted text-xs">
                    {s.questions.length} questions{s.questions.some((q) => q.showIf?.q) ? ' · with follow-ups' : ''}
                  </span>
                </span>
                <span className="ml-auto text-sm font-semibold text-brand-700">{isOpen ? 'Close' : 'Edit'}</span>
              </button>
              <button type="button" className="a-btn small" onClick={() => setSections(move(sections, i, -1))} aria-label="Move section up">
                ↑
              </button>
              <button
                type="button"
                className="a-btn small"
                onClick={() => setSections(move(sections, i, 1))}
                aria-label="Move section down"
              >
                ↓
              </button>
            </div>
            {isOpen && (
              <>
                <input
                  aria-label="Section title"
                  value={s.title}
                  onChange={(e) => setSection(i, { title: e.target.value })}
                  className="field font-display text-xl! font-semibold"
                />
                <input
                  aria-label="Section description"
                  placeholder="Short description (optional)"
                  value={s.description || ''}
                  onChange={(e) => setSection(i, { description: e.target.value })}
                  className="field py-2! text-sm!"
                />
                <div className="grid gap-3 rounded-lg bg-neutral-50 p-3">
                  {s.questions.map((q, j) => (
                    <QuestionEditor
                      key={q.id}
                      q={q}
                      ministries={ctx.ministries}
                      earlier={[...before, ...s.questions.slice(0, j)].filter((x) => x.type === 'choice')}
                      onChange={(nq) => setSection(i, { questions: s.questions.map((x, k) => (k === j ? nq : x)) })}
                      onRemove={() => setSection(i, { questions: s.questions.filter((_, k) => k !== j) })}
                      onMove={(d) => setSection(i, { questions: move(s.questions, j, d) })}
                    />
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="a-btn"
                      onClick={() =>
                        setSection(i, { questions: [...s.questions, { id: uid(), type: 'long', label: '', help: '', required: false }] })
                      }
                    >
                      + Add a question
                    </button>
                    <span className="grow" />
                    <button type="button" className="a-btn danger" onClick={() => setSections(sections.filter((_, k) => k !== i))}>
                      Remove this section
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        )
      })}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="a-btn"
          onClick={() => {
            const id = uid()
            setSections([...sections, { id, title: `Section ${sections.length + 1}`, description: '', questions: [] }])
            toggle(id, true)
          }}
        >
          + Add an empty section
        </button>
        <select
          className={`${small} min-h-10`}
          value=""
          onChange={(e) => {
            const sec = fromTemplate.find((x) => x.id === e.target.value)
            if (sec) addSection(sec)
          }}
          aria-label="Add a section from the template"
        >
          <option value="">+ Add a section from the template…</option>
          {fromTemplate.map((x) => (
            <option key={x.id} value={x.id} disabled={have.has(x.title.trim().toLowerCase())}>
              {x.title} ({x.questions.length} questions){have.has(x.title.trim().toLowerCase()) ? ': already in this survey' : ''}
            </option>
          ))}
        </select>
      </div>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-neutral-200 bg-white/95 p-3 shadow-lg backdrop-blur">
        <button type="button" className="a-btn primary" onClick={save} disabled={!dirty || busy}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
        {dirty && (
          <button type="button" className="a-btn" onClick={() => setV(start)}>
            Discard
          </button>
        )}
        <a
          className="a-btn"
          href={`/s/${survey.slug}?preview`}
          target="_blank"
          rel="noreferrer"
          title={dirty ? 'Save first to preview your changes' : ''}
        >
          {survey.status === 'open' ? 'Student page' : 'Preview'} <Icon name="external" size={14} />
        </a>
        {dirty && <span className="muted text-sm">Unsaved changes</span>}
        {msg && <Pill tone="green">{msg}</Pill>}
        {error && <span className="form-error">{error}</span>}
      </div>
    </div>
  )
}

// ---------- Settings ----------
function Settings({ survey, onSaved, onDeleted }) {
  return (
    <section className="card">
      <h2>Status and closing date</h2>
      <p className="muted mb-4 text-sm">The title, introduction and questions are in the Edit survey tab.</p>
      <RecordForm
        fields={[
          {
            k: 'status',
            label: 'Status',
            type: 'select',
            required: true,
            options: [
              ['draft', 'Draft (only the Guild can preview)'],
              ['open', 'Open (students can answer)'],
              ['closed', 'Closed'],
            ],
          },
          { k: 'closes_at', label: 'Closes automatically on (optional)', type: 'datetime' },
        ]}
        initial={survey}
        onSave={async ({ status, closes_at }) => {
          await update('surveys', survey.id, { status, closes_at: closes_at || null })
          onSaved()
        }}
        onDelete={async () => {
          await remove('surveys', survey.id)
          onDeleted()
        }}
      />
      <p className="muted mt-3 text-xs">Deleting a survey also deletes all its answers and issues. Close it instead to keep the results.</p>
    </section>
  )
}

// ---------- One survey ----------
function SurveyDetail({ survey, ctx, onBack, reloadSurveys }) {
  // a draft opens in the editor; a live survey on its results
  const [tab, setTab] = useState(survey.status === 'draft' && ctx.isComms ? 'edit' : 'results')
  const [responses, setResponses] = useState(null)
  const [issues, setIssues] = useState(null)
  const [error, setError] = useState('')
  const loadResponses = () =>
    listWhere('survey_responses', 'survey_id', survey.id)
      .then(setResponses)
      .catch((e) => setError(e.message))
  const loadIssues = () =>
    listWhere('survey_issues', 'survey_id', survey.id)
      .then(setIssues)
      .catch((e) => setError(e.message))
  useEffect(() => {
    loadResponses()
    loadIssues()
  }, [survey.id])

  if (!responses || !issues) return <Loading error={error} />

  const status = liveStatus(survey)
  const setStatus = async (s) => {
    await update('surveys', survey.id, {
      status: s,
      ...(s === 'open' && isClosed(survey) ? { closes_at: null } : {}),
    })
    reloadSurveys()
  }
  const exportAll = () => {
    const cols = [
      [
        (r) =>
          fmtDate(r.created_at, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          }),
        'Date',
      ],
    ]
    for (const s of survey.sections)
      for (const q of s.questions) {
        if (q.type === 'grid')
          for (const row of q.rows || [])
            cols.push([
              (r) => {
                const v = answerAt(r.answers, `${q.id}:${row}`)
                return v === NA ? 'N/A' : (v ?? '')
              },
              `${s.title}: ${row}`,
            ])
        else
          cols.push([
            (r) => {
              const v = r.answers?.[q.id]
              return Array.isArray(v) ? v.join('; ') : v === NA ? 'N/A' : (v ?? '')
            },
            `${s.title}: ${q.label}`,
          ])
      }
    downloadCsv(
      `${survey.slug}-responses`,
      cols,
      [...responses].sort(() => Math.random() - 0.5),
    ) // shuffled: the order says nothing about who
  }
  const tabs = [
    ['results', 'Results'],
    ['comments', 'Comments'],
    ['issues', `Issues${issues.length ? ` (${issues.filter((i) => i.status !== 'done').length})` : ''}`],
    ['share', 'Share'],
    ...(ctx.isComms
      ? [
          ['edit', 'Edit survey'],
          ['settings', 'Settings'],
        ]
      : []),
  ]

  return (
    <div className="page">
      <div className="toolbar">
        <button type="button" className="a-btn" onClick={onBack}>
          <Icon name="back" size={16} /> All surveys
        </button>
      </div>

      <section className="card flex flex-wrap items-center gap-4">
        <span className="grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <Icon name="clipboard" size={22} />
        </span>
        <div className="min-w-0 grow">
          <h2 className="mb-1! font-display text-2xl! font-semibold!">{survey.title}</h2>
          <p className="muted text-sm">
            {responses.length} responses
            {survey.closes_at &&
              ` · ${isClosed(survey) ? 'closed' : 'closes'} ${fmtDate(survey.closes_at, { day: 'numeric', month: 'long' })}`}
          </p>
        </div>
        <div className="item-actions">
          <Pill tone={STATUS[status][1]}>{STATUS[status][0]}</Pill>
          {ctx.isComms && tab !== 'edit' && (
            <button type="button" className="a-btn small" onClick={() => setTab('edit')}>
              Edit survey
            </button>
          )}
          <a className="a-btn small" href={`/s/${survey.slug}?preview`} target="_blank" rel="noreferrer">
            {status === 'open' ? 'Open the student page' : 'Preview'} <Icon name="external" size={14} />
          </a>
          {ctx.isComms && status !== 'open' && (
            <button type="button" className="a-btn small primary" onClick={() => setStatus('open')}>
              {status === 'draft' ? 'Open the survey' : 'Reopen'}
            </button>
          )}
          {ctx.isComms && status === 'open' && (
            <button type="button" className="a-btn small" onClick={() => setStatus('closed')}>
              Close the survey
            </button>
          )}
          {responses.length > 0 && (
            <button type="button" className="a-btn small" onClick={exportAll} title="Every answer, one row per response, in random order">
              Export answers (CSV)
            </button>
          )}
        </div>
      </section>

      <div className="tabs justify-self-start" role="tablist">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'is-active' : ''}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'results' && <Results survey={survey} responses={responses} />}
      {tab === 'comments' && (
        <Comments
          survey={survey}
          responses={responses}
          issues={issues}
          reloadResponses={loadResponses}
          reloadIssues={loadIssues}
          ctx={ctx}
        />
      )}
      {tab === 'issues' && <Issues survey={survey} issues={issues} reload={loadIssues} ctx={ctx} />}
      {tab === 'share' && <Share survey={survey} />}
      {tab === 'edit' && <Builder key={survey.updated_at} survey={survey} responses={responses} onSaved={reloadSurveys} ctx={ctx} />}
      {tab === 'settings' && <Settings key={survey.updated_at} survey={survey} onSaved={reloadSurveys} onDeleted={onBack} />}
    </div>
  )
}

// ---------- All surveys ----------
export default function Surveys({ ctx }) {
  const [rows, reload, error] = useTable('surveys')
  const [openId, setOpenId] = useState(null)
  const [choosing, setChoosing] = useState(false)
  const [counts, setCounts] = useState({})
  useEffect(() => {
    if (!rows) return
    Promise.all(rows.map((s) => listWhere('survey_responses', 'survey_id', s.id).then((r) => [s.id, r.length]))).then((x) =>
      setCounts(Object.fromEntries(x)),
    )
  }, [rows])

  if (!rows) return <Loading error={error} />
  const open = rows.find((s) => s.id === openId)
  if (open) return <SurveyDetail key={open.id} survey={open} ctx={ctx} onBack={() => (setOpenId(null), reload())} reloadSurveys={reload} />

  const create = async (tpl) => {
    const created = await insert('surveys', { ...tpl, status: 'draft' })
    setChoosing(false)
    await reload()
    setOpenId(created.id)
  }
  const sorted = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at))

  return (
    <div className="page">
      <div className="toolbar">
        <span className="muted">Anonymous surveys for all students. Results, comments and issues for the whole cabinet.</span>
        <span className="grow" />
        {ctx.isComms && (
          <button type="button" className="a-btn primary" onClick={() => setChoosing(true)}>
            + New survey
          </button>
        )}
      </div>

      {sorted.length === 0 && (
        <section className="card grid justify-items-start gap-4">
          <h2 className="mb-0!">Start with the student experience survey</h2>
          <p className="muted max-w-prose">
            A ready-made survey covering classes, rooms and campus, student life, university services and the Guild, with space for students
            to name the exact issue. You can edit every question before opening it.
          </p>
          {ctx.isComms ? (
            <button type="button" className="a-btn primary" onClick={() => create(campusSurveyTemplate(GUILD.term))}>
              Create it as a draft
            </button>
          ) : (
            <p className="muted text-sm">Ask the Communications team to create it.</p>
          )}
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {sorted.map((s) => {
          const st = liveStatus(s)
          const qs = s.sections.flatMap((x) => x.questions).length
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setOpenId(s.id)}
              className="card grid cursor-pointer gap-3 text-left transition-shadow duration-200 hover:shadow-lg"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                  <Icon name="clipboard" size={20} />
                </span>
                <Pill tone={STATUS[st][1]}>{STATUS[st][0]}</Pill>
              </div>
              <h2 className="mb-0! text-lg!">{s.title}</h2>
              <p className="muted text-sm">
                {counts[s.id] ?? '…'} responses · {s.sections.length} sections · {qs} questions
                {s.closes_at && ` · closes ${fmtDate(s.closes_at, { day: 'numeric', month: 'short' })}`}
              </p>
              {st === 'draft' && ctx.isComms && (
                <p className="text-sm font-semibold text-brand-700">Not open yet. Click to edit, preview and open it.</p>
              )}
            </button>
          )
        })}
      </div>

      {choosing && (
        <Modal title="New survey" onClose={() => setChoosing(false)}>
          <div className="grid gap-3">
            {[
              [
                'Student experience survey',
                `Recommended. Classes, campus, food and the lounge, student life, services, the Guild and priorities: ${campusSurveyTemplate().sections.length} sections, about ${minutesToAnswer(campusSurveyTemplate())} minutes.`,
                () => campusSurveyTemplate(GUILD.term),
              ],
              ['Blank survey', 'Start from one empty section and build your own.', blankSurvey],
            ].map(([title, text, make]) => (
              <button
                key={title}
                type="button"
                onClick={() => create(make())}
                className="grid cursor-pointer gap-1 rounded-lg border border-neutral-200 p-4 text-left transition-colors duration-150 hover:border-brand-300 hover:bg-brand-50/40"
              >
                <strong>{title}</strong>
                <span className="muted text-sm">{text}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
