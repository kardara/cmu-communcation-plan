// Events: the Guild calendar, and for each event its registrations, door check-in, feedback and links
import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import Icon from '../Icon.jsx'
import { PROGRAMS } from '../EventPage.jsx'
import { getCheckinCode, insert, listWhere, newCheckinCode, remove, update } from '../lib/db.js'
import { addDays, fmtDate, fmtTime, mondayOf, nextUpdateMonday, ymd } from '../lib/dates.js'
import { CopyButton, Empty, Loading, Modal, Pill, RecordForm, useTable } from './ui.jsx'

const STATUS = {
  registered: ['Registered', 'blue'],
  waitlist: ['Waitlist', 'amber'],
  walk_in: ['Walk-in', 'grey'],
  cancelled: ['Cancelled', 'grey'],
}

const QUESTION_TYPES = [
  ['short', 'Short answer'],
  ['long', 'Paragraph'],
  ['choice', 'Multiple choice'],
  ['yesno', 'Yes / No'],
]

const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const eventUrl = (e, page = '') => `${location.origin}/e/${e.slug}${page}`

// Download rows as a CSV file (opens in Excel / Google Sheets)
function downloadCsv(name, columns, rows) {
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const text = [columns.map(([, label]) => cell(label)).join(','), ...rows.map((r) => columns.map(([k]) => cell(typeof k === 'function' ? k(r) : r[k])).join(','))].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([`﻿${text}`], { type: 'text/csv;charset=utf-8' }))
  a.download = `${name}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

function useQr(text, size = 640) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (!text) return setSrc('')
    QRCode.toDataURL(text, { width: size, margin: 1, color: { dark: '#231f20', light: '#ffffff' } }).then(setSrc)
  }, [text, size])
  return src
}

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

// ---------- Registrations ----------
function Registrations({ event, regs, reload }) {
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const shown = regs
    .filter((r) => `${r.full_name} ${r.email} ${r.program}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  const questions = event.questions || []

  const act = async (r, patch) => {
    await update('registrations', r.id, patch)
    reload()
  }

  const exportCsv = () =>
    downloadCsv(`${event.slug}-registrations`, [
      ['full_name', 'Name'],
      ['email', 'Email'],
      ['program', 'Programme'],
      [(r) => STATUS[r.status]?.[0], 'Status'],
      [(r) => (r.checked_in_at ? fmtTime(r.checked_in_at) : ''), 'Checked in'],
      [(r) => fmtDate(r.created_at, { day: 'numeric', month: 'short' }), 'Signed up'],
      ...questions.map((x) => [(r) => r.answers?.[x.id] ?? '', x.label]),
    ], shown)

  return (
    <section className="card">
      <div className="toolbar mb-4">
        <input
          type="search"
          placeholder="Search name, email or programme"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="min-h-10 w-full max-w-xs rounded-md border border-neutral-300 px-3 text-sm focus:border-brand-600 focus:ring-4 focus:ring-brand-100 focus:outline-none"
          aria-label="Search registrations"
        />
        <span className="grow" />
        <button type="button" className="a-btn" onClick={() => setAdding(true)}>
          + Add someone
        </button>
        <button type="button" className="a-btn" onClick={exportCsv} disabled={!shown.length}>
          Export CSV
        </button>
      </div>

      {shown.length === 0 ? (
        <Empty>{regs.length ? 'No match.' : 'No registrations yet. Share the registration link from the Share tab.'}</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Status</th>
                <th>Email</th>
                <th>Check-in</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="static">
                  <td>
                    <strong>{r.full_name || '—'}</strong>
                    <div className="muted">
                      {r.program}
                      {questions.length > 0 &&
                        questions
                          .map((x) => r.answers?.[x.id])
                          .filter(Boolean)
                          .map((a) => ` · ${a}`)
                          .join('')}
                    </div>
                  </td>
                  <td>
                    <Pill tone={STATUS[r.status]?.[1]}>{STATUS[r.status]?.[0]}</Pill>
                  </td>
                  <td>{r.email}</td>
                  <td>{r.checked_in_at ? <Pill tone="green">In · {fmtTime(r.checked_in_at)}</Pill> : <span className="muted">—</span>}</td>
                  <td>
                    <div className="item-actions justify-end">
                      {r.checked_in_at ? (
                        <button type="button" className="a-btn small" onClick={() => act(r, { checked_in_at: null })}>
                          Undo check-in
                        </button>
                      ) : (
                        <button type="button" className="a-btn small good" onClick={() => act(r, { checked_in_at: new Date().toISOString() })}>
                          Check in
                        </button>
                      )}
                      {r.status === 'waitlist' && (
                        <button type="button" className="a-btn small" onClick={() => act(r, { status: 'registered' })}>
                          Give a place
                        </button>
                      )}
                      {r.status !== 'cancelled' && !r.checked_in_at && (
                        <button type="button" className="a-btn small danger" onClick={() => act(r, { status: 'cancelled' })}>
                          Cancel
                        </button>
                      )}
                      {r.status === 'cancelled' && (
                        <button type="button" className="a-btn small" onClick={() => act(r, { status: 'registered' })}>
                          Restore
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adding && (
        <Modal title="Add someone" onClose={() => setAdding(false)}>
          <RecordForm
            fields={[
              { k: 'full_name', label: 'Full name', required: true },
              { k: 'email', label: 'Andrew email', type: 'email', required: true },
              { k: 'program', label: 'Programme', type: 'select', options: PROGRAMS.map((p) => [p, p]) },
              { k: 'status', label: 'Status', type: 'select', required: true, options: Object.entries(STATUS).map(([k, [l]]) => [k, l]) },
            ]}
            initial={{ status: 'registered' }}
            onSave={async (v) => {
              await insert('registrations', { ...v, email: v.email.trim().toLowerCase(), event_id: event.id })
              setAdding(false)
              reload()
            }}
            onCancel={() => setAdding(false)}
          />
        </Modal>
      )}
    </section>
  )
}

// ---------- Check-in at the door ----------
function CheckIn({ event, regs, reload }) {
  const [code, setCode] = useState('')
  const [present, setPresent] = useState(false)
  const [q, setQ] = useState('')
  useEffect(() => {
    getCheckinCode(event.id).then(setCode)
  }, [event.id])
  const url = code ? `${eventUrl(event, '/checkin')}?c=${code}` : ''
  const qr = useQr(url, 900)

  useEffect(() => {
    if (!present) return
    const esc = (e) => e.key === 'Escape' && setPresent(false)
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [present])

  const waiting = regs
    .filter((r) => !r.checked_in_at && r.status !== 'cancelled')
    .filter((r) => q && `${r.full_name} ${r.email}`.toLowerCase().includes(q.toLowerCase()))
    .slice(0, 8)

  return (
    <div className="split">
      <section className="card">
        <h2>Door QR code</h2>
        <p className="muted mb-4">Project or print it at the entrance. Students scan it, enter their Andrew email and they’re in. Walk-ins are added automatically.</p>
        {qr ? <img src={qr} alt="Check-in QR code" className="mx-auto w-full max-w-72 rounded-lg border border-steel" /> : <div className="mx-auto aspect-square w-full max-w-72 animate-pulse rounded-lg bg-neutral-100" />}
        <div className="item-actions mt-4 justify-center">
          <button type="button" className="a-btn primary" onClick={() => setPresent(true)} disabled={!qr}>
            Show full screen
          </button>
          {qr && (
            <a className="a-btn" href={qr} download={`${event.slug}-checkin-qr.png`}>
              Download PNG
            </a>
          )}
          {url && <CopyButton text={url} label="Copy link" />}
        </div>
        <p className="small-print muted text-center">
          Works from 3 hours before the start until 6 hours after the end.{' '}
          <button
            type="button"
            className="cursor-pointer font-semibold underline"
            onClick={async () => setCode(await newCheckinCode(event.id))}
          >
            New code
          </button>{' '}
          (the old QR stops working).
        </p>
      </section>

      <section className="card">
        <h2>Quick manual check-in</h2>
        <input
          type="search"
          autoFocus
          placeholder="Type a name or email"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="field"
          aria-label="Find a registered person"
        />
        <ul className="mini rhythm-mini mt-3">
          {waiting.map((r) => (
            <li key={r.id}>
              <span>
                <strong>{r.full_name}</strong> <span className="muted">{r.email}</span>
              </span>
              <button
                type="button"
                className="a-btn small good"
                onClick={async () => {
                  await update('registrations', r.id, { checked_in_at: new Date().toISOString() })
                  setQ('')
                  reload()
                }}
              >
                Check in
              </button>
            </li>
          ))}
          {q && waiting.length === 0 && <li className="muted">Nobody waiting with that name. Add walk-ins from the Registrations tab.</li>}
        </ul>
      </section>

      {present && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-white p-6 text-center" role="dialog" aria-label="Check-in QR code">
          <button type="button" className="icon-btn absolute top-4 right-4" onClick={() => setPresent(false)} aria-label="Close">
            <Icon name="close" size={24} />
          </button>
          <p className="eyebrow">Check in</p>
          <h2 className="font-display text-4xl font-semibold md:text-5xl">{event.title}</h2>
          <img src={qr} alt="Check-in QR code" className="w-[min(70vh,90vw)]" />
          <p className="text-lg text-neutral-600">Scan with your phone camera and enter your Andrew email.</p>
        </div>
      )}
    </div>
  )
}

// ---------- Feedback ----------
function FeedbackTab({ event, fb, regs }) {
  const ratings = fb.map((f) => f.rating)
  const attended = regs.filter((r) => r.checked_in_at).length
  const ret = (v) => fb.filter((f) => f.would_return === v).length
  const answered = fb.filter((f) => f.would_return).length
  const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0)

  if (!fb.length) {
    return (
      <section className="card">
        <Empty>No feedback yet. After the event, send the feedback link from the Share tab: the day after works best.</Empty>
      </section>
    )
  }

  return (
    <div className="page">
      <div className="stats">
        <Stat label="Average rating" value={`${avg(ratings).toFixed(1)} / 5`} tone="stat-red" />
        <Stat label="Responses" value={fb.length} sub={attended ? `${pct(fb.filter((f) => f.attended).length, attended)}% of those who checked in answered` : ''} />
        <Stat label="Would come again" value={`${pct(ret('yes'), answered)}%`} sub={`${ret('maybe')} maybe · ${ret('no')} no`} tone="stat-green" />
        <Stat label="From attendees" value={fb.filter((f) => f.attended).length} sub="checked in at the door" />
      </div>

      <section className="card">
        <h2>Ratings</h2>
        <ul className="grid gap-2">
          {[5, 4, 3, 2, 1].map((n) => {
            const c = ratings.filter((r) => r === n).length
            return (
              <li key={n} className="flex items-center gap-3 text-sm">
                <span className="w-10 font-semibold">{n} ★</span>
                <span className="h-3 flex-1 overflow-hidden rounded-full bg-neutral-100">
                  <span className="block h-full rounded-full bg-brand-600" style={{ width: `${pct(c, ratings.length)}%` }} />
                </span>
                <span className="w-16 text-right text-neutral-500">
                  {c} · {pct(c, ratings.length)}%
                </span>
              </li>
            )
          })}
        </ul>
      </section>

      <div className="split">
        {[
          ['liked', 'What people liked'],
          ['improve', 'What to improve'],
        ].map(([k, title]) => (
          <section key={k} className="card">
            <h2>{title}</h2>
            <ul className="items">
              {fb
                .filter((f) => f[k])
                .map((f) => (
                  <li key={f.id}>
                    <p className="text-neutral-800!">{f[k]}</p>
                    <span className="muted text-xs">
                      {f.rating} ★ · {fmtDate(f.created_at, { day: 'numeric', month: 'short' })}
                    </span>
                  </li>
                ))}
              {!fb.some((f) => f[k]) && <Empty>No comments.</Empty>}
            </ul>
          </section>
        ))}
      </div>

      <div>
        <button
          type="button"
          className="a-btn"
          onClick={() =>
            downloadCsv(`${event.slug}-feedback`, [
              ['rating', 'Rating'],
              ['would_return', 'Would come again'],
              ['liked', 'Liked'],
              ['improve', 'Improve'],
              [(f) => (f.attended ? 'yes' : 'no'), 'Checked in'],
              [(f) => fmtDate(f.created_at, { day: 'numeric', month: 'short' }), 'Date'],
            ], fb)
          }
        >
          Export CSV
        </button>
      </div>
    </div>
  )
}

// ---------- Share ----------
function Share({ event }) {
  const reg = eventUrl(event)
  const fbUrl = eventUrl(event, '/feedback')
  const regQr = useQr(reg)
  const when = `${fmtDate(event.starts_at, { weekday: 'long', day: 'numeric', month: 'long' })}, ${fmtTime(event.starts_at)}${event.location ? `, ${event.location}` : ''}`
  const invite = `*${event.title}*\n${when}\n\n${event.description ? `${event.description}\n\n` : ''}Register here: ${reg}`
  const thanks = `Thank you for coming to *${event.title}*! 🙏\n\nHow was it? One minute, anonymous: ${fbUrl}`

  const Block = ({ title, text, link }) => (
    <section className="card">
      <h2>{title}</h2>
      <p className="mb-3 break-all">
        <a href={link} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 underline">
          {link}
        </a>
      </p>
      <textarea className="post" rows={6} readOnly value={text} />
      <div className="item-actions">
        <CopyButton text={text} label="Copy message" />
        <CopyButton text={link} label="Copy link" />
        <a className="a-btn" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          Share on WhatsApp
        </a>
      </div>
    </section>
  )

  return (
    <div className="page">
      {!event.public && <p className="note">This event is Guild-only, so its public page is hidden. Tick “Show on the public site” in Settings to share it.</p>}
      {event.public && !event.registration_open && <p className="note">Registration is off. Turn it on in Settings so students can sign up.</p>}
      <div className="split">
        <Block title="Before: invitation" text={invite} link={reg} />
        <Block title="After: feedback request (send the next day)" text={thanks} link={fbUrl} />
      </div>
      <section className="card">
        <h2>QR code for posters</h2>
        <div className="flex flex-wrap items-center gap-5">
          {regQr && <img src={regQr} alt="Registration QR code" className="w-40 rounded-lg border border-steel" />}
          <div>
            <p className="muted mb-3">Points to the registration page. Put it on flyers and slides.</p>
            {regQr && (
              <a className="a-btn" href={regQr} download={`${event.slug}-register-qr.png`}>
                Download PNG
              </a>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}

// ---------- Settings (event details, registration, custom questions) ----------
function QuestionsEditor({ value, onChange }) {
  const qs = value || []
  const set = (i, patch) => onChange(qs.map((q, j) => (j === i ? { ...q, ...patch } : q)))
  return (
    <div className="grid gap-3">
      {qs.map((q, i) => (
        <div key={q.id} className="grid gap-2 rounded-lg border border-neutral-200 p-3 sm:grid-cols-[1fr_170px_auto]">
          <input
            aria-label="Question"
            placeholder="Question, e.g. Any dietary needs?"
            value={q.label}
            onChange={(e) => set(i, { label: e.target.value })}
            className="field py-2!"
            required
          />
          <select aria-label="Answer type" value={q.type} onChange={(e) => set(i, { type: e.target.value })} className="field cursor-pointer py-2!">
            {QUESTION_TYPES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <button type="button" className="a-btn small danger self-center" onClick={() => onChange(qs.filter((_, j) => j !== i))}>
            Remove
          </button>
          {q.type === 'choice' && (
            <input
              aria-label="Options"
              placeholder="Options, separated by commas"
              value={(q.options || []).join(', ')}
              onChange={(e) => set(i, { options: e.target.value.split(',').map((o) => o.trim()).filter(Boolean) })}
              className="field py-2! sm:col-span-3"
            />
          )}
          <label className="check sm:col-span-3">
            <input type="checkbox" checked={!!q.required} onChange={(e) => set(i, { required: e.target.checked })} />
            Required
          </label>
        </div>
      ))}
      <button
        type="button"
        className="a-btn justify-self-start"
        onClick={() => onChange([...qs, { id: crypto.randomUUID().slice(0, 8), label: '', type: 'short', required: false }])}
      >
        + Add a question
      </button>
    </div>
  )
}

function eventFields(isComms, ministries) {
  return [
    { k: 'title', label: 'Title', required: true, wide: true },
    { k: 'starts_at', label: 'Starts', type: 'datetime', required: true },
    { k: 'ends_at', label: 'Ends', type: 'datetime' },
    { k: 'location', label: 'Where' },
    {
      k: 'ministry_id', label: 'Ministry', type: 'select', required: true, disabled: !isComms,
      options: ministries.map((m) => [m.id, m.name]),
    },
    { k: 'description', label: 'Description', type: 'textarea', rows: 3 },
    { k: 'link', label: 'Link (optional)', type: 'url', wide: true },
    { k: 'public', label: 'Show on the public site (untick for Guild-only meetings)', type: 'checkbox' },
  ]
}

function Settings({ event, ctx, onSaved, onDeleted }) {
  const [v, setV] = useState({
    registration_open: event.registration_open,
    capacity: event.capacity || '',
    feedback_open: event.feedback_open,
    questions: event.questions || [],
  })
  const [msg, setMsg] = useState('')

  const saveRegistration = async (e) => {
    e.preventDefault()
    await update('events', event.id, {
      ...v,
      capacity: Number(v.capacity) > 0 ? Number(v.capacity) : null,
      questions: v.questions.filter((q) => q.label.trim()),
    })
    setMsg('Saved.')
    setTimeout(() => setMsg(''), 2000)
    onSaved()
  }

  return (
    <div className="split">
      <section className="card">
        <h2>Registration and feedback</h2>
        <form onSubmit={saveRegistration} className="grid gap-4">
          <label className="check">
            <input type="checkbox" checked={v.registration_open} onChange={(e) => setV({ ...v, registration_open: e.target.checked })} />
            <span>
              <strong>Registration open.</strong> Students can sign up at the event page.
            </span>
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            Places (leave empty for no limit)
            <input
              type="number"
              min="1"
              value={v.capacity}
              onChange={(e) => setV({ ...v, capacity: e.target.value })}
              className="field max-w-40"
            />
            <span className="font-normal text-neutral-500">When it’s full, new sign-ups join a waitlist.</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={v.feedback_open} onChange={(e) => setV({ ...v, feedback_open: e.target.checked })} />
            <span>
              <strong>Feedback open.</strong> The feedback form works once the event has started.
            </span>
          </label>
          <div>
            <p className="mb-2 text-sm font-semibold">Extra questions on the sign-up form</p>
            <p className="muted mb-3 text-sm">Name, Andrew email and programme are always asked.</p>
            <QuestionsEditor value={v.questions} onChange={(questions) => setV({ ...v, questions })} />
          </div>
          <div className="item-actions items-center">
            <button className="a-btn primary">Save</button>
            {msg && <Pill tone="green">{msg}</Pill>}
          </div>
        </form>
      </section>

      <section className="card">
        <h2>Event details</h2>
        <RecordForm
          fields={eventFields(ctx.isComms, ctx.ministries)}
          initial={event}
          onSave={async (row) => {
            const { title, starts_at, ends_at, location, ministry_id, description, link } = row
            await update('events', event.id, { title, starts_at, ends_at, location, ministry_id, description, link, public: !!row.public })
            onSaved()
          }}
          onDelete={async () => {
            await remove('events', event.id)
            onDeleted()
          }}
        />
      </section>
    </div>
  )
}

// ---------- One event ----------
const TABS = [
  ['registrations', 'Registrations'],
  ['checkin', 'Check-in'],
  ['feedback', 'Feedback'],
  ['share', 'Share'],
  ['settings', 'Settings'],
]

function EventDetail({ event, ctx, onBack, reloadEvents }) {
  const [tab, setTab] = useState('registrations')
  const [regs, setRegs] = useState(null)
  const [fb, setFb] = useState(null)
  const [error, setError] = useState('')

  const load = () => {
    listWhere('registrations', 'event_id', event.id).then(setRegs).catch((e) => setError(e.message))
    listWhere('feedback', 'event_id', event.id).then(setFb).catch((e) => setError(e.message))
  }
  useEffect(load, [event.id])

  if (!regs || !fb) return <Loading error={error} />

  const active = regs.filter((r) => r.status === 'registered' || r.status === 'walk_in')
  const inCount = regs.filter((r) => r.checked_in_at).length

  return (
    <div className="page">
      <div className="toolbar">
        <button type="button" className="a-btn" onClick={onBack}>
          <Icon name="back" size={16} /> All events
        </button>
      </div>

      <section className="card flex flex-wrap items-center gap-5">
        <div className="event-date">
          <span>{fmtDate(event.starts_at, { month: 'short' })}</span>
          <strong>{fmtDate(event.starts_at, { day: 'numeric' })}</strong>
          <span>{fmtDate(event.starts_at, { weekday: 'short' })}</span>
        </div>
        <div className="grow">
          <h2 className="mb-1! font-display text-2xl! font-semibold!">{event.title}</h2>
          <p className="muted text-sm">
            {fmtTime(event.starts_at)}
            {event.ends_at && `–${fmtTime(event.ends_at)}`}
            {event.location && ` · ${event.location}`} · {ctx.mName(event.ministry_id)}
          </p>
        </div>
        <div className="item-actions">
          {!event.public && <Pill>Guild only</Pill>}
          {event.public && <Pill tone={event.registration_open ? 'green' : 'grey'}>{event.registration_open ? 'Registration open' : 'Registration off'}</Pill>}
          {event.public && (
            <a className="a-btn small" href={`/e/${event.slug}`} target="_blank" rel="noreferrer">
              View page <Icon name="external" size={14} />
            </a>
          )}
        </div>
      </section>

      <div className="stats">
        <Stat label="Registered" value={event.capacity ? `${active.length} / ${event.capacity}` : active.length} />
        <Stat label="Waitlist" value={regs.filter((r) => r.status === 'waitlist').length} tone="stat-amber" />
        <Stat label="Checked in" value={inCount} sub={active.length ? `${Math.round((inCount / active.length) * 100)}% turnout` : ''} tone="stat-green" />
        <Stat label="Feedback" value={fb.length ? `${avg(fb.map((f) => f.rating)).toFixed(1)} ★` : '—'} sub={`${fb.length} responses`} tone="stat-red" />
      </div>

      <div className="tabs max-w-full justify-self-start overflow-x-auto" role="tablist">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'is-active' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'registrations' && <Registrations event={event} regs={regs} reload={load} />}
      {tab === 'checkin' && <CheckIn event={event} regs={regs} reload={load} />}
      {tab === 'feedback' && <FeedbackTab event={event} fb={fb} regs={regs} />}
      {tab === 'share' && <Share event={event} />}
      {tab === 'settings' && <Settings event={event} ctx={ctx} onSaved={reloadEvents} onDeleted={onBack} />}
    </div>
  )
}

// ---------- All events ----------
export default function Events({ ctx }) {
  const { me, isComms, ministries, mName } = ctx
  const [rows, reload, error] = useTable('events')
  const [regs] = useTable('registrations')
  const [fb] = useTable('feedback')
  const [openId, setOpenId] = useState(null)
  const [adding, setAdding] = useState(null)
  const [past, setPast] = useState(false)
  const [note, setNote] = useState('')

  const stats = useMemo(() => {
    const s = {}
    for (const r of regs || []) {
      const x = (s[r.event_id] ||= { reg: 0, in: 0, ratings: [] })
      if (r.status === 'registered' || r.status === 'walk_in') x.reg++
      if (r.checked_in_at) x.in++
    }
    for (const f of fb || []) (s[f.event_id] ||= { reg: 0, in: 0, ratings: [] }).ratings.push(f.rating)
    return s
  }, [regs, fb])

  if (!rows) return <Loading error={error} />

  const open = rows.find((e) => e.id === openId)
  if (open) return <EventDetail key={open.id} event={open} ctx={ctx} onBack={() => (setOpenId(null), reload())} reloadEvents={reload} />

  const today = ymd()
  const canEdit = (e) => isComms || e.ministry_id === me.ministry_id
  const shown = rows
    .filter((e) => (past ? ymd(e.starts_at) < today : ymd(e.starts_at) >= today))
    .sort((a, b) => (past ? b.starts_at.localeCompare(a.starts_at) : a.starts_at.localeCompare(b.starts_at)))

  const weeks = []
  for (const e of shown) {
    const w = mondayOf(ymd(e.starts_at))
    if (weeks.at(-1)?.[0] !== w) weeks.push([w, []])
    weeks.at(-1)[1].push(e)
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
      link: e.registration_open && e.slug ? `${location.origin}/e/${e.slug}` : e.link || '',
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
            setAdding({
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
            {events.map((e) => {
              const s = stats[e.id] || { reg: 0, in: 0, ratings: [] }
              return (
                <li key={e.id}>
                  <div className="event-date">
                    <span>{fmtDate(e.starts_at, { weekday: 'short' })}</span>
                    <strong>{fmtDate(e.starts_at, { day: 'numeric' })}</strong>
                  </div>
                  <div className="grow min-w-0">
                    <strong>{e.title}</strong>
                    <p className="muted">
                      {fmtTime(e.starts_at)}
                      {e.ends_at && `–${fmtTime(e.ends_at)}`}
                      {e.location && ` · ${e.location}`} · {mName(e.ministry_id)}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {!e.public && <Pill>Guild only</Pill>}
                      {e.registration_open && <Pill tone="blue">{e.capacity ? `${s.reg} / ${e.capacity} registered` : `${s.reg} registered`}</Pill>}
                      {s.in > 0 && <Pill tone="green">{s.in} checked in</Pill>}
                      {s.ratings.length > 0 && (
                        <Pill tone="red">
                          {avg(s.ratings).toFixed(1)} ★ · {s.ratings.length}
                        </Pill>
                      )}
                    </div>
                  </div>
                  {canEdit(e) && (
                    <div className="item-actions">
                      {e.public && !past && (
                        <button type="button" className="a-btn small" onClick={() => toUpdate(e)}>
                          Add to Monday update
                        </button>
                      )}
                      <button type="button" className="a-btn small primary" onClick={() => setOpenId(e.id)}>
                        Manage
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      {adding && (
        <Modal title="Add an event" onClose={() => setAdding(null)}>
          <RecordForm
            fields={[
              ...eventFields(isComms, ministries),
              { k: 'registration_open', label: 'Open registration (students sign up on the event page)', type: 'checkbox' },
            ]}
            initial={adding}
            onSave={async (v) => {
              const created = await insert('events', { ...v, created_by: me.email })
              setAdding(null)
              reload()
              if (created?.id) setOpenId(created.id)
            }}
            onCancel={() => setAdding(null)}
          />
        </Modal>
      )}
    </div>
  )
}
