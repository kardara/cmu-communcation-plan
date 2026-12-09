import { useEffect, useState } from 'react'
import { currentMember, getMinistries, onAuthChange, signIn, signOut } from '../lib/db.js'
import Overview from './Overview.jsx'
import WeeklyUpdate from './WeeklyUpdate.jsx'
import Suggestions from './Suggestions.jsx'
import Spotlights from './Spotlights.jsx'
import Magazine from './Magazine.jsx'
import Calendar from './Calendar.jsx'
import Team from './Team.jsx'
import './admin.css'
import { Avatar } from './ui.jsx'
import Icon from '../Icon.jsx'

// Sidebar pages; comms: true means only admin and comms roles see it
const PAGES = [
  ['overview', 'Overview', Overview, { icon: 'home' }],
  ['update', 'Monday update', WeeklyUpdate, { icon: 'send' }],
  ['suggestions', 'Suggestions', Suggestions, { icon: 'inbox' }],
  ['calendar', 'Calendar', Calendar, { icon: 'calendar' }],
  ['spotlights', 'Spotlights', Spotlights, { comms: true, icon: 'star' }],
  ['magazine', 'Magazine', Magazine, { comms: true, icon: 'book' }],
  ['team', 'Team', Team, { icon: 'users' }],
]

function Brand({ light }) {
  return (
    <span className="flex items-center gap-3">
      <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-brand-600 font-display text-xl font-semibold text-white">
        G
      </span>
      <span className="leading-tight">
        <strong className={`block text-[15px] font-bold ${light ? 'text-white' : 'text-slate-900'}`}>Student Guild</strong>
        <small className={`block text-xs ${light ? 'text-slate-400' : 'text-slate-500'}`}>Guild portal</small>
      </span>
    </span>
  )
}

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
      setState('sent')
    } catch (err) {
      setError(err.message)
      setState('idle')
    }
  }

  return (
    <div className="signin">
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 -right-40 size-[36rem] rounded-full bg-brand-600/25 blur-3xl" />
      <div className="signin-card">
        <a href="/" className="signin-brand">
          <Brand />
        </a>
        <div>
          <h1>Sign in</h1>
          <p className="mt-1 text-slate-600">For Guild ministers and the Communications team.</p>
        </div>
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
              {state === 'sending' ? 'Sending…' : 'Email me a sign-in link'}
            </button>
          </form>
        )}
        {notMember && (
          <button type="button" className="a-btn" onClick={() => signOut().then(onDone)}>
            Sign out
          </button>
        )}
      </div>
    </div>
  )
}

export default function Admin() {
  const [me, setMe] = useState(undefined) // undefined: loading
  const [ministries, setMinistries] = useState([])
  const [page, setPage] = useState(() => location.hash.slice(1) || 'overview')
  const [menu, setMenu] = useState(false)

  const refresh = () => currentMember().then(setMe).catch(() => setMe(null))
  useEffect(() => {
    refresh()
    getMinistries().then(setMinistries).catch(() => {})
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
          <Brand light />
        </a>
        <nav onClick={() => setMenu(false)}>
          {pages.map(([id, label, , o]) => (
            <a key={id} href={`#${id}`} className={title === label ? 'is-active' : ''} aria-current={title === label ? 'page' : undefined}>
              <Icon name={o.icon} size={18} />
              {label}
            </a>
          ))}
        </nav>
        <div className="side-me">
          <div className="who">
            <Avatar member={me} size={44} />
            <div className="min-w-0">
              <strong className="block truncate">{me.full_name}</strong>
              <span>
                {ctx.mName(me.ministry_id)} · {ROLE_LABEL[me.role]}
              </span>
            </div>
          </div>
          <button type="button" className="a-btn small" onClick={() => signOut().then(refresh)}>
            <Icon name="logout" size={14} /> Sign out
          </button>
        </div>
      </aside>

      {menu && <button type="button" aria-label="Close menu" className="fixed inset-0 z-30 md:hidden" onClick={() => setMenu(false)} />}
      <main className="main">
        <header className="main-head">
          <button type="button" className="icon-btn menu-btn" onClick={() => setMenu(!menu)} aria-label="Open menu">
            <Icon name="menu" size={22} />
          </button>
          <h1>{title}</h1>
        </header>
        <Page ctx={ctx} />
      </main>
    </div>
  )
}
