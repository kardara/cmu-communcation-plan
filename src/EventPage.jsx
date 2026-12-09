// Public event pages: /e/<slug> (register), /e/<slug>/checkin?c=<code> (door QR), /e/<slug>/feedback
import { useEffect, useState } from 'react'
import { Brand, Ribbon } from './Brand.jsx'
import Icon from './Icon.jsx'
import { checkInToEvent, getEventBySlug, registerForEvent, sendFeedback } from './lib/db.js'
import { fmtDate, fmtTime } from './lib/dates.js'

export const PROGRAMS = ['MS IT', 'MS ECE', 'MS EAI', 'Other']

// Which page and event the URL asks for, or null when it is not an event URL
export function parseEventPath(pathname = location.pathname) {
  const m = pathname.replace(/\/+$/, '').match(/^\/e\/([a-z0-9-]+)(?:\/(checkin|feedback))?$/i)
  return m ? { slug: m[1].toLowerCase(), mode: m[2] || 'register' } : null
}

// An .ics file so students can add the event to their calendar
function icsHref(e) {
  const stamp = (iso) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const end = e.ends_at || new Date(new Date(e.starts_at).getTime() + 2 * 3600000).toISOString()
  const esc = (t = '') => t.replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')
  const body = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CMU-Africa Student Guild//Events//EN',
    'BEGIN:VEVENT',
    `UID:${e.id}@cmu-africa-guild`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(e.starts_at)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(e.title)}`,
    `LOCATION:${esc(e.location)}`,
    `DESCRIPTION:${esc(`${e.description || ''}\n${location.origin}/e/${e.slug}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(body)}`
}

function Field({ id, label, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-sm text-neutral-500">{hint}</p>}
    </div>
  )
}

function Done({ icon = 'check', tone = 'green', title, children }) {
  const tones = { green: 'bg-emerald-50 text-emerald-600', amber: 'bg-amber-50 text-amber-600' }
  return (
    <div role="status" className="py-4">
      <span className={`grid size-14 place-items-center rounded-full ${tones[tone]}`}>
        <Icon name={icon} size={28} />
      </span>
      <h2 className="mt-5 font-display text-3xl font-semibold">{title}</h2>
      <div className="mt-3 leading-relaxed text-neutral-600">{children}</div>
    </div>
  )
}

function ErrorNote({ children }) {
  return (
    <p role="alert" className="rounded-md bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-800">
      {children}
    </p>
  )
}

// ---------- Register ----------
function Register({ event }) {
  const [form, setForm] = useState({ name: '', email: '', program: '', answers: {} })
  const [state, setState] = useState({ step: 'form' })
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const setAnswer = (id, v) => setForm({ ...form, answers: { ...form.answers, [id]: v } })
  const full = event.capacity && event.taken >= event.capacity
  const past = new Date(event.starts_at) < new Date(Date.now() - 2 * 3600000)

  if (!event.registration_open || past) {
    return (
      <Done icon="calendar" tone="amber" title={past ? 'This event has taken place.' : 'Registration is not open.'}>
        {past ? (
          <p>
            Were you there?{' '}
            <a className="font-semibold text-brand-600 underline" href={`/e/${event.slug}/feedback`}>
              Tell us how it went
            </a>
            .
          </p>
        ) : (
          <p>No sign-up is needed, or it opens soon. Check back on the Guild site.</p>
        )}
      </Done>
    )
  }

  if (state.step === 'done') {
    const wait = state.status === 'waitlist'
    return (
      <Done icon={wait ? 'clock' : 'check'} tone={wait ? 'amber' : 'green'} title={wait ? 'You’re on the waitlist.' : 'You’re registered!'}>
        <p>
          {state.already ? 'You had already signed up with this email. ' : ''}
          {wait
            ? 'The event is full. If a place opens up, the organisers will let you know.'
            : 'See you there. At the event, scan the QR code at the door to check in.'}
        </p>
        <a className="btn btn-outline mt-6" href={icsHref(event)} download={`${event.slug}.ics`}>
          <Icon name="calendar" size={18} /> Add to my calendar
        </a>
      </Done>
    )
  }

  const submit = async (e) => {
    e.preventDefault()
    setState({ step: 'sending' })
    try {
      const r = await registerForEvent(event.slug, form)
      setState({ step: 'done', ...r })
    } catch (err) {
      setState({ step: 'form', error: err.message })
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5">
      <h2 className="font-display text-2xl font-semibold">{full ? 'Join the waitlist' : 'Register'}</h2>
      <Field id="r-name" label="Full name">
        <input id="r-name" required autoComplete="name" value={form.name} onChange={set('name')} className="field" />
      </Field>
      <Field id="r-email" label="Andrew email">
        <input
          id="r-email"
          type="email"
          required
          autoComplete="email"
          placeholder="yourid@andrew.cmu.edu"
          value={form.email}
          onChange={set('email')}
          className="field"
        />
      </Field>
      <Field id="r-program" label="Programme">
        <select id="r-program" required value={form.program} onChange={set('program')} className="field cursor-pointer">
          <option value="" disabled>
            Choose…
          </option>
          {PROGRAMS.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </Field>

      {(event.questions || []).map((q) => {
        const id = `q-${q.id}`
        const val = form.answers[q.id] ?? ''
        if (q.type === 'long')
          return (
            <Field key={q.id} id={id} label={q.label}>
              <textarea id={id} rows={3} required={q.required} value={val} onChange={(e) => setAnswer(q.id, e.target.value)} className="field" />
            </Field>
          )
        if (q.type === 'choice' || q.type === 'yesno') {
          const options = q.type === 'yesno' ? ['Yes', 'No'] : q.options || []
          return (
            <fieldset key={q.id}>
              <legend className="field-label">{q.label}</legend>
              <div className="flex flex-wrap gap-2">
                {options.map((o) => (
                  <label
                    key={o}
                    className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors duration-200 ${
                      val === o ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-neutral-300 hover:border-neutral-500'
                    }`}
                  >
                    <input
                      type="radio"
                      name={id}
                      value={o}
                      required={q.required}
                      checked={val === o}
                      onChange={() => setAnswer(q.id, o)}
                      className="accent-brand-600"
                    />
                    {o}
                  </label>
                ))}
              </div>
            </fieldset>
          )
        }
        return (
          <Field key={q.id} id={id} label={q.label}>
            <input id={id} required={q.required} value={val} onChange={(e) => setAnswer(q.id, e.target.value)} className="field" />
          </Field>
        )
      })}

      {state.error && <ErrorNote>{state.error}</ErrorNote>}
      <button className="btn btn-red w-full" disabled={state.step === 'sending'}>
        {state.step === 'sending' ? 'Sending…' : full ? 'Join the waitlist' : 'Register'}
      </button>
    </form>
  )
}

// ---------- Check in ----------
function CheckIn({ event }) {
  const code = new URLSearchParams(location.search).get('c') || ''
  const [form, setForm] = useState({ email: '', name: '' })
  const [state, setState] = useState({ step: 'form' })
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  if (state.step === 'done') {
    return (
      <Done title={`Welcome${state.name ? `, ${state.name.split(' ')[0]}` : ''}!`}>
        <p>You’re checked in to {event.title}. Enjoy the event.</p>
        <p className="mt-3 text-sm">Tomorrow, we’ll ask how it went. It takes one minute.</p>
      </Done>
    )
  }

  const submit = async (e) => {
    e.preventDefault()
    setState({ step: 'sending' })
    try {
      const r = await checkInToEvent(event.slug, code, form)
      setState({ step: 'done', ...r })
    } catch (err) {
      setState({ step: 'form', error: err.message })
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5">
      <h2 className="font-display text-2xl font-semibold">Check in</h2>
      {!code && <ErrorNote>Scan the QR code at the event to check in.</ErrorNote>}
      <Field id="c-email" label="Andrew email">
        <input id="c-email" type="email" required autoComplete="email" placeholder="yourid@andrew.cmu.edu" value={form.email} onChange={set('email')} className="field" />
      </Field>
      <Field id="c-name" label="Full name" hint="Needed only if you didn’t register beforehand.">
        <input id="c-name" autoComplete="name" value={form.name} onChange={set('name')} className="field" />
      </Field>
      {state.error && <ErrorNote>{state.error}</ErrorNote>}
      <button className="btn btn-red w-full" disabled={!code || state.step === 'sending'}>
        {state.step === 'sending' ? 'Checking in…' : 'Check in'}
      </button>
    </form>
  )
}

// ---------- Feedback ----------
const RETURN = [
  ['yes', 'Yes'],
  ['maybe', 'Maybe'],
  ['no', 'No'],
]

function Feedback({ event }) {
  const [form, setForm] = useState({ email: '', rating: 0, would_return: '', liked: '', improve: '' })
  const [state, setState] = useState({ step: 'form' })
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  if (!event.feedback_open || new Date(event.starts_at) > new Date()) {
    return (
      <Done icon="clock" tone="amber" title={event.feedback_open ? 'Feedback opens after the event.' : 'Feedback is closed.'}>
        <p>Thank you for your interest.</p>
      </Done>
    )
  }

  if (state.step === 'done') {
    return (
      <Done title="Thank you!">
        <p>Your feedback goes to the organisers without your name. It shapes the next event.</p>
      </Done>
    )
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!form.rating) return setState({ step: 'form', error: 'Please choose a rating.' })
    setState({ step: 'sending' })
    try {
      await sendFeedback(event.slug, form)
      setState({ step: 'done' })
    } catch (err) {
      setState({ step: 'form', error: err.message })
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-6">
      <div>
        <h2 className="font-display text-2xl font-semibold">How was it?</h2>
        <p className="mt-1 text-neutral-600">One minute, and anonymous.</p>
      </div>

      <fieldset>
        <legend className="field-label">Overall, how would you rate the event?</legend>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={form.rating === n}
              aria-label={`${n} out of 5`}
              onClick={() => setForm({ ...form, rating: n })}
              className={`grid size-12 cursor-pointer place-items-center rounded-md border transition-colors duration-200 ${
                form.rating >= n ? 'border-brand-600 bg-brand-600 text-white' : 'border-neutral-300 text-neutral-400 hover:border-brand-600 hover:text-brand-600'
              }`}
            >
              <Icon name="star" size={22} />
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="field-label">Would you come to a similar event again?</legend>
        <div className="flex flex-wrap gap-2">
          {RETURN.map(([v, label]) => (
            <label
              key={v}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors duration-200 ${
                form.would_return === v ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-neutral-300 hover:border-neutral-500'
              }`}
            >
              <input type="radio" name="return" checked={form.would_return === v} onChange={() => setForm({ ...form, would_return: v })} className="accent-brand-600" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <Field id="f-liked" label="What did you like most?">
        <textarea id="f-liked" rows={3} value={form.liked} onChange={set('liked')} className="field" />
      </Field>
      <Field id="f-improve" label="One thing we should improve">
        <textarea id="f-improve" rows={3} value={form.improve} onChange={set('improve')} className="field" />
      </Field>
      <Field id="f-email" label="Andrew email" hint="Only used so each person answers once. The organisers never see it.">
        <input id="f-email" type="email" required autoComplete="email" placeholder="yourid@andrew.cmu.edu" value={form.email} onChange={set('email')} className="field" />
      </Field>

      {state.error && <ErrorNote>{state.error}</ErrorNote>}
      <button className="btn btn-red w-full" disabled={state.step === 'sending'}>
        {state.step === 'sending' ? 'Sending…' : 'Send feedback'}
      </button>
    </form>
  )
}

export default function EventPage({ slug, mode }) {
  const [event, setEvent] = useState(undefined) // undefined: loading, null: not found
  const [error, setError] = useState('')

  useEffect(() => {
    getEventBySlug(slug)
      .then((e) => setEvent(e || null))
      .catch((err) => {
        setError(err.message)
        setEvent(null)
      })
  }, [slug])

  useEffect(() => {
    if (event) document.title = `${event.title} · CMU-Africa Student Guild`
  }, [event])

  const spots = event?.capacity ? Math.max(event.capacity - event.taken, 0) : null
  const Body = { register: Register, checkin: CheckIn, feedback: Feedback }[mode]

  return (
    <div className="min-h-screen bg-paper">
      <header className="bg-white">
        <Ribbon />
        <div className="mx-auto flex h-[72px] max-w-5xl items-center border-b border-steel px-5">
          <a href="/" className="rounded-md">
            <Brand />
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-10 md:py-16">
        {event === undefined && <div className="h-80 animate-pulse rounded-xl bg-neutral-200/60" />}

        {event === null && (
          <div className="rounded-xl border border-steel bg-white p-8">
            <h1 className="font-display text-3xl font-semibold">Event not found</h1>
            <p className="mt-2 text-neutral-600">{error || 'The link may be wrong, or the event is no longer listed.'}</p>
            <a href="/#events" className="btn btn-outline mt-6">
              See what’s on
            </a>
          </div>
        )}

        {event && (
          <div className="grid items-start gap-8 lg:grid-cols-[1fr_440px]">
            <section>
              <p className="eyebrow">{event.ministry || 'Student Guild'}</p>
              <h1 className="mt-3 font-display text-4xl leading-tight font-semibold md:text-5xl">{event.title}</h1>
              <ul className="mt-6 grid gap-3 text-neutral-700">
                <li className="flex items-center gap-3">
                  <Icon name="calendar" size={20} className="text-brand-600" />
                  {fmtDate(event.starts_at, { weekday: 'long', day: 'numeric', month: 'long' })}
                </li>
                <li className="flex items-center gap-3">
                  <Icon name="clock" size={20} className="text-brand-600" />
                  {fmtTime(event.starts_at)}
                  {event.ends_at && ` – ${fmtTime(event.ends_at)}`}
                </li>
                {event.location && (
                  <li className="flex items-center gap-3">
                    <Icon name="pin" size={20} className="text-brand-600" />
                    {event.location}
                  </li>
                )}
                {spots !== null && mode === 'register' && event.registration_open && (
                  <li className="flex items-center gap-3">
                    <Icon name="users" size={20} className="text-brand-600" />
                    {spots > 0 ? `${spots} of ${event.capacity} places left` : 'Full: waitlist open'}
                  </li>
                )}
              </ul>
              {event.description && <p className="mt-6 max-w-prose leading-relaxed whitespace-pre-line text-neutral-700">{event.description}</p>}
              {event.link && (
                <a href={event.link} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 font-semibold text-brand-600 hover:text-brand-800">
                  More details <Icon name="external" size={16} />
                </a>
              )}
            </section>

            <section className="overflow-hidden rounded-xl border border-steel bg-white shadow-xl shadow-black/5">
              <Ribbon />
              <div className="p-6 md:p-8">
                <Body event={event} />
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  )
}
