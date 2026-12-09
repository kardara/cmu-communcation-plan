import { useEffect, useState } from 'react'
import { DEMO, currentMember, getMinistries, onAuthChange, resetDemo, signIn, signOut } from '../lib/db.js'
import { MINISTRIES } from '../lib/demoData.js'
import Overview from './Overview.jsx'
import WeeklyUpdate from './WeeklyUpdate.jsx'
import Suggestions from './Suggestions.jsx'
import Spotlights from './Spotlights.jsx'
import Magazine from './Magazine.jsx'
import Calendar from './Calendar.jsx'
import Team from './Team.jsx'
import './admin.css'
import { Avatar } from './ui.jsx'

// Sidebar pages; comms: true means only admin and comms roles see it
const PAGES = [
  ['overview', 'Overview', Overview],
  ['update', 'Monday update', WeeklyUpdate],
  ['suggestions', 'Suggestions', Suggestions],
  ['calendar', 'Calendar', Calendar],
  ['spotlights', 'Spotlights', Spotlights, { comms: true }],
  ['magazine', 'Magazine', Magazine, { comms: true }],
  ['team', 'Team', Team],
]

const ROLE_LABEL = { admin: 'Admin', comms: 'Comms team', minister: 'Minister' }

function SignIn({ notMember, onDone }) {
  const [email, setEmail] = useState('')
  const [state, setState] = useState('idle')
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setState('sending')
    setError('')
    try {
      await signIn(email)
      if (DEMO) onDone()
      else setState('sent')
    } catch (err) {
      setError(err.message)
      setState('idle')
    }
  }

  return (
    <div className="signin">
      <div className="signin-card">
        <a href="/" className="signin-brand">
          CMU-Africa Student Guild
        </a>
        <h1>Guild portal</h1>
        {notMember && (
          <p className="form-error">
            {notMember} is signed in but is not on the Guild team. Ask the Communications Minister to add you, then sign
            in again.
          </p>
        )}
        {state === 'sent' ? (
          <p className="signin-note">
            Check <strong>{email}</strong>: we sent you a sign-in link. Open it on this device.
          </p>
        ) : (
          <form onSubmit={submit}>
            <label>
              Your Andrew email
              <input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {error && <p className="form-error">{error}</p>}
            <button className="a-btn primary" disabled={state === 'sending'}>
              {DEMO ? 'Enter demo' : state === 'sending' ? 'Sending…' : 'Email me a sign-in link'}
            </button>
          </form>
        )}
        {DEMO && <DemoPicker onPick={(e) => signIn(e).then(onDone)} />}
        {notMember && (
          <button type="button" className="a-btn" onClick={() => signOut().then(onDone)}>
            Sign out
          </button>
        )}
      </div>
    </div>
  )
}

// Demo mode only: one-click sign-in as a sample member of each role
function DemoPicker({ onPick }) {
  return (
    <div className="demo-pick">
      <p>
        <strong>Demo mode.</strong> No database is connected yet, so sample data is stored in this browser only. Try a
        role:
      </p>
      <div>
        <button type="button" className="a-btn" onClick={() => onPick('abdoulaz@andrew.cmu.edu')}>
          Communications Minister (admin)
        </button>
        <button type="button" className="a-btn" onClick={() => onPick('writer@andrew.cmu.edu')}>
          Comms volunteer
        </button>
        <button type="button" className="a-btn" onClick={() => onPick('iizanyib@andrew.cmu.edu')}>
          Social Affairs minister
        </button>
      </div>
    </div>
  )
}

export default function Admin() {
  const [me, setMe] = useState(undefined) // undefined: loading
  const [ministries, setMinistries] = useState(MINISTRIES)
  const [page, setPage] = useState(() => location.hash.slice(1) || 'overview')
  const [menu, setMenu] = useState(false)

  const refresh = () => currentMember().then(setMe).catch(() => setMe(null))
  useEffect(() => {
    refresh()
    getMinistries().then(setMinistries)
    return onAuthChange(refresh)
  }, [])

  useEffect(() => {
    const onHash = () => setPage(location.hash.slice(1) || 'overview')
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    document.title = 'Guild portal · CMU-Africa Student Guild'
  }, [])

  if (me === undefined) return <p className="empty">Loading…</p>
  if (!me || me.notMember) return <SignIn notMember={me?.notMember && me.email} onDone={refresh} />

  const isAdmin = me.role === 'admin'
  const isComms = isAdmin || me.role === 'comms'
  const ctx = {
    me,
    isAdmin,
    isComms,
    ministries,
    mName: (id) => ministries.find((m) => m.id === id)?.name || '—',
    go: (p) => (location.hash = p),
    reloadMinistries: () => getMinistries().then(setMinistries),
  }
  const pages = PAGES.filter(([, , , o]) => !o?.comms || isComms)
  const [, title, Page] = pages.find(([id]) => id === page) || pages[0]

  return (
    <div className={`portal ${menu ? 'menu-open' : ''}`}>
      <aside className="side">
        <a href="/" className="side-brand">
          <span>CMU-Africa</span>
          Student Guild
        </a>
        <nav onClick={() => setMenu(false)}>
          {pages.map(([id, label]) => (
            <a key={id} href={`#${id}`} className={title === label ? 'is-active' : ''}>
              {label}
            </a>
          ))}
        </nav>
        <div className="side-me">
          <Avatar member={me} size={48} />
          <strong>{me.full_name}</strong>
          <span>
            {ctx.mName(me.ministry_id)} · {ROLE_LABEL[me.role]}
          </span>
          <button type="button" className="a-btn small" onClick={() => signOut().then(refresh)}>
            Sign out
          </button>
          {DEMO && (
            <button
              type="button"
              className="a-btn small"
              onClick={() => {
                resetDemo()
                location.reload()
              }}
            >
              Reset demo data
            </button>
          )}
        </div>
      </aside>

      <main className="main">
        <header className="main-head">
          <button type="button" className="icon-btn menu-btn" onClick={() => setMenu(!menu)} aria-label="Menu">
            ☰
          </button>
          <h1>{title}</h1>
          {DEMO && <span className="pill pill-amber">Demo mode · data stays in this browser</span>}
        </header>
        <Page ctx={ctx} />
      </main>
    </div>
  )
}
