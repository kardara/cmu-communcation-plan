import { useEffect, useState } from 'react'
import {
  BOOKING_URL,
  CHANNELS,
  COMMS_EMAIL,
  GUIDE_URL,
  MAGAZINE_NAME,
  MAGAZINE_SUBMIT_URL,
  MINISTER,
  SPOTLIGHT_FORM_URL,
} from './config.js'
import { getAnswers, getCabinet, getCurrentIssue, getMinistries, getPublicEvents, sendSuggestion } from './lib/db.js'
import { fmtDate, fmtTime } from './lib/dates.js'
import { MINISTRIES } from './lib/demoData.js'

const WEEK = [
  ['Monday', 'This Week at CMU-Africa'],
  ['Thursday', 'Reminders & last calls'],
  ['Saturday', 'Student of the Week'],
  ['Sunday', 'Project Showcase'],
]

const STEPS = [
  ['Fill the form', 'Three minutes: your program, class, interests and a few words about you.'],
  ['We prepare your feature', 'A short post for each platform, written with you. You approve it before it goes out.'],
  ['Record your project', 'Optional. Built something? We book a slot and record a short demo together.'],
  ['Published on the weekend', 'Instagram, LinkedIn, WhatsApp and X, on the same day.'],
]

const MAGAZINE_INSIDE = [
  ['Cover story', 'One student, team or idea that shaped the month.'],
  ['Student of the Month', 'Chosen from the weekly spotlights.'],
  ['Research & projects', 'What our classmates are building and discovering.'],
  ['Clubs & events', 'The month in photos, and what’s coming next.'],
  ['Careers & alumni', 'Internships, jobs and advice from those who came before.'],
  ['Voices', 'Opinions, culture and creative work from any student.'],
]

const GUIDE = [
  ['Spaces', 'How do I book a conference or meeting room?'],
  ['Tech', 'Who helps with my Andrew account, Wi-Fi or laptop?'],
  ['Academics', 'Where do I get a student letter or academic advice?'],
  ['Wellbeing', 'Who can I talk to when things feel heavy?'],
  ['Clubs', 'How does my club plan an event or request funding?'],
  ['Guild', 'Which minister handles my concern, and how do I reach them?'],
]

const NAV = [
  ['this-week', 'This week'],
  ['spotlight', 'Spotlight'],
  ['magazine', 'Magazine'],
  ['guide', 'Student Guide'],
  ['guild', 'Your Guild'],
]

// A link button; when its URL isn't set yet, clicking shows "Coming soon" instead
function LinkButton({ href, className, children }) {
  const [soon, setSoon] = useState(false)
  useEffect(() => {
    if (!soon) return
    const id = setTimeout(() => setSoon(false), 2500)
    return () => clearTimeout(id)
  }, [soon])

  if (href) {
    return (
      <a className={className} href={href} target="_blank" rel="noreferrer">
        {children}
      </a>
    )
  }
  return (
    <>
      <button type="button" className={className} onClick={() => setSoon(true)}>
        {children}
      </button>
      {soon && (
        <p className="toast" role="status">
          Coming soon. Check back shortly!
        </p>
      )}
    </>
  )
}

// Sticky nav: section links (current one highlighted), an "Ask the Guild" button, and a menu on phones
function Nav() {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState('')

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: '-45% 0px -50% 0px' }
    )
    ;[...NAV.map(([id]) => id), 'ask'].forEach((id) => {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [])

  const close = () => setOpen(false)

  return (
    <header className={`nav ${open ? 'is-open' : ''}`}>
      <a className="nav-brand" href="#top" onClick={close}>
        <span className="wm">CMU-Africa Student Guild</span>
        <span className="nav-sub">Communications</span>
      </a>
      <nav className="nav-links" aria-label="Sections">
        {NAV.map(([id, label]) => (
          <a key={id} href={`#${id}`} className={active === id ? 'is-active' : ''} onClick={close}>
            {label}
          </a>
        ))}
      </nav>
      <a className="nav-vote" href="#ask" onClick={close}>
        Ask the Guild
      </a>
      <button type="button" className="nav-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
        <span className="bars" aria-hidden="true" />
      </button>
    </header>
  )
}

// Loads data once; keeps the fallback if the request fails
function useData(fn, fallback) {
  const [data, setData] = useState(fallback)
  useEffect(() => {
    let live = true
    fn()
      .then((d) => live && setData(d))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  return data
}

function ThisWeek() {
  const events = useData(() => getPublicEvents(new Date(Date.now() - 3600000).toISOString()), null)
  const upcoming = (events || []).slice(0, 6)

  return (
    <section id="this-week" className="wrap section">
      <p className="label">This week at CMU-Africa</p>
      <h2>What’s coming up</h2>
      {events && upcoming.length === 0 && (
        <p className="body">Nothing posted yet. The next update comes out on Monday morning.</p>
      )}
      <ul className="events">
        {upcoming.map((e) => (
          <li key={e.id}>
            <div className="event-date">
              <span>{fmtDate(e.starts_at, { weekday: 'short' })}</span>
              <strong>{fmtDate(e.starts_at, { day: 'numeric' })}</strong>
              <span>{fmtDate(e.starts_at, { month: 'short' })}</span>
            </div>
            <div>
              <h3>{e.title}</h3>
              <p className="event-meta">
                {fmtTime(e.starts_at)}
                {e.location && ` · ${e.location}`}
              </p>
              {e.description && <p className="event-desc">{e.description}</p>}
              {e.link && (
                <a className="event-link" href={e.link} target="_blank" rel="noreferrer">
                  Details →
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function AskTheGuild({ ministries }) {
  const answers = useData(getAnswers, [])
  const [form, setForm] = useState({ message: '', ministry_id: 'comms', name: '', email: '' })
  const [state, setState] = useState('idle') // idle | sending | sent | error
  const [error, setError] = useState('')
  const name = (id) => ministries.find((m) => m.id === id)?.name || ''
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setState('sending')
    try {
      await sendSuggestion({ ...form, message: form.message.trim() })
      setState('sent')
      setForm({ message: '', ministry_id: 'comms', name: '', email: '' })
    } catch (err) {
      setError(err.message)
      setState('error')
    }
  }

  return (
    <section id="ask" className="ask">
      <div className="wrap section ask-grid">
        <div>
          <p className="label">Suggestion box</p>
          <h2>Ask the Guild. We answer.</h2>
          <p className="body">
            A question, an idea or a concern: send it here and it goes straight to the right minister. You’ll hear back
            within 48 hours on weekdays. Your name is optional.
          </p>

          {state === 'sent' ? (
            <div className="sent" role="status">
              <strong>Thank you. It’s with the Guild.</strong>
              <p>If you left an email, the reply comes there. Good questions are answered publicly below, without names.</p>
              <button type="button" className="btn btn-line" onClick={() => setState('idle')}>
                Send another
              </button>
            </div>
          ) : (
            <form className="ask-form" onSubmit={submit}>
              <label>
                Your message
                <textarea required minLength={3} maxLength={2000} rows={5} value={form.message} onChange={set('message')} />
              </label>
              <label>
                Who is it for?
                <select value={form.ministry_id} onChange={set('ministry_id')}>
                  {ministries.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id === 'comms' ? 'Not sure / Communications' : m.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="two">
                <label>
                  Name <small>(optional)</small>
                  <input value={form.name} onChange={set('name')} />
                </label>
                <label>
                  Email for a reply <small>(optional)</small>
                  <input type="email" value={form.email} onChange={set('email')} />
                </label>
              </div>
              {state === 'error' && <p className="form-error">Couldn’t send: {error}</p>}
              <button className="btn btn-red" disabled={state === 'sending'}>
                {state === 'sending' ? 'Sending…' : 'Send to the Guild'}
              </button>
            </form>
          )}
        </div>

        <div>
          <p className="mag-sub">You asked, we answered</p>
          {answers.length === 0 ? (
            <p className="muted">Answers to students’ questions will appear here.</p>
          ) : (
            <ul className="answers">
              {answers.map((a) => (
                <li key={a.id}>
                  <p className="q">“{a.message}”</p>
                  <p className="a">{a.reply}</p>
                  <span>
                    {name(a.ministry_id)} · {fmtDate(a.answered_at, { day: 'numeric', month: 'short' })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}

const initials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

function Cabinet({ ministries }) {
  const cabinet = useData(getCabinet, [])
  const name = (id) => ministries.find((m) => m.id === id)?.name || ''
  if (cabinet.length === 0) return null

  return (
    <section id="guild" className="wrap section">
      <p className="label">Your Guild 2026–27</p>
      <h2>The people who represent you</h2>
      <ul className="cabinet">
        {cabinet.map((m) => (
          <li key={m.full_name + m.title}>
            {m.photo_url ? (
              <img src={m.photo_url} alt="" loading="lazy" />
            ) : (
              <span className="avatar">{initials(m.full_name)}</span>
            )}
            <strong>{m.full_name}</strong>
            <span>{m.title || name(m.ministry_id)}</span>
            {m.bio && <p>{m.bio}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function App() {
  const ministries = useData(getMinistries, MINISTRIES)
  const issue = useData(getCurrentIssue, null)
  const channels = CHANNELS.filter(([, url]) => url)

  return (
    <>
      <Nav />

      <section id="top" className="hero">
        <div className="hero-copy">
          <p className="label">CMU-Africa Student Guild · Communications</p>
          <h1>
            <span>Clear.</span>
            <span>Consistent.</span>
            <span className="red">Connected.</span>
          </h1>
          <p className="hero-lead">
            Everything happening at the Guild in one place: this week’s events, the people and projects on our campus,
            and answers to your questions.
          </p>
          <div className="actions">
            <a className="btn btn-red" href="#this-week">
              This week
            </a>
            <a className="btn btn-line" href="#ask">
              Ask the Guild
            </a>
          </div>
        </div>

        <div className="hero-visual">
          <div className="arch">
            <img src="/candidate.jpg" alt={MINISTER.name} />
          </div>
          <div className="ballot">
            <p className="ballot-head">
              <span>Your minister</span>
              <span>{MINISTER.role}</span>
            </p>
            <div className="ballot-row">
              <div>
                <strong>{MINISTER.name}</strong>
                <em>Messages answered within 48 hours</em>
              </div>
            </div>
          </div>
        </div>
      </section>

      <ThisWeek />

      <section className="rhythm">
        <div className="wrap">
          <p className="label light">Every week, you know when to look</p>
          <ol>
            {WEEK.map(([day, what]) => (
              <li key={day}>
                <span>{day}</span>
                <strong>{what}</strong>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="spotlight" className="wrap section spot">
        <div>
          <p className="label">Student spotlight</p>
          <h2>No project needed. Just you.</h2>
          <p className="body">
            Every student has a story worth sharing. Tell us who you are and you could be our Student of the Week. Built
            something? We’ll record it together.
          </p>
          <div className="actions">
            <LinkButton className="btn btn-red" href={SPOTLIGHT_FORM_URL}>
              Get featured
            </LinkButton>
            <LinkButton className="btn btn-line" href={BOOKING_URL}>
              Book a recording
            </LinkButton>
          </div>
        </div>
        <ol className="steps">
          {STEPS.map(([title, text], i) => (
            <li key={title}>
              <span className="step-num">0{i + 1}</span>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="magazine" className="magazine">
        <div className="wrap section">
          <div className="mag-head">
            <div>
              <p className="label">Monthly student magazine</p>
              <h2>{MAGAZINE_NAME}</h2>
              <p className="body">
                One magazine a month, made by students for students: the stories, projects and people behind
                CMU-Africa. Pitch a story between the 1st and the 10th; each issue comes out on the last Friday.
              </p>
              <div className="actions">
                {issue?.pdf_url && (
                  <a className="btn btn-red" href={issue.pdf_url} target="_blank" rel="noreferrer">
                    Read Issue {String(issue.number).padStart(2, '0')}
                  </a>
                )}
                <LinkButton className={`btn ${issue?.pdf_url ? 'btn-line' : 'btn-red'}`} href={MAGAZINE_SUBMIT_URL}>
                  Write for the magazine
                </LinkButton>
              </div>
            </div>
            <div className="mag-cover" aria-hidden="true">
              <span className="mag-cover-name">{MAGAZINE_NAME}</span>
              <span className="mag-cover-issue">Issue {String(issue?.number || 1).padStart(2, '0')}</span>
              <span className="mag-cover-title">{issue?.title || 'Every student has a story.'}</span>
            </div>
          </div>

          <div className="mag-grid">
            <div>
              <p className="mag-sub">Inside every issue</p>
              <ul className="mag-inside">
                {MAGAZINE_INSIDE.map(([title, text]) => (
                  <li key={title}>
                    <strong>{title}</strong>
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section id="guide" className="wrap section guide">
        <p className="label">The Student Guide</p>
        <h2>One guide. Every answer.</h2>
        <p className="body">
          No more asking around in group chats. One place with the steps, forms and contacts for the things students
          need most, checked with each office and kept up to date.
        </p>

        <div className="guide-grid">
          <div>
            <p className="mag-sub">Questions it answers</p>
            <ul className="faq">
              {GUIDE.map(([tag, q]) => (
                <li key={q}>
                  <span>{tag}</span>
                  {q}
                </li>
              ))}
            </ul>
            <div className="actions">
              <LinkButton className="btn btn-line" href={GUIDE_URL}>
                Open the Student Guide
              </LinkButton>
            </div>
          </div>
          <div>
            <p className="mag-sub">Who handles what in the Guild</p>
            <ul className="dir">
              {ministries
                .filter((m) => m.id !== 'president')
                .map((m) => (
                  <li key={m.id}>
                    <span>{m.handles}</span>
                    <strong>{m.name}</strong>
                  </li>
                ))}
            </ul>
          </div>
        </div>
      </section>

      <AskTheGuild ministries={ministries} />

      <Cabinet ministries={ministries} />

      <footer className="foot">
        <div className="foot-row">
          <span>CMU-Africa Student Guild · Ministry of Communications</span>
          {channels.map(([label, url]) => (
            <a key={label} href={url} target="_blank" rel="noreferrer">
              {label}
            </a>
          ))}
          {COMMS_EMAIL && <a href={`mailto:${COMMS_EMAIL}`}>{COMMS_EMAIL}</a>}
          <a href="/admin">Guild members: sign in</a>
        </div>
      </footer>
    </>
  )
}
