import { useEffect, useRef, useState } from 'react'
import {
  BOOKING_URL,
  CHANNELS,
  GUIDE_URL,
  GUILD,
  GUILD_CABINET,
  MAGAZINE_NAME,
  MAGAZINE_SUBMIT_URL,
  SPOTLIGHT_FORM_URL,
} from './config.js'
import { getAnswers, getCabinet, getCurrentIssue, getMinistries, getPublicEvents, sendSuggestion } from './lib/db.js'
import { fmtDate, fmtTime } from './lib/dates.js'
import Icon from './Icon.jsx'

const NAV = [
  ['about', 'The Guild'],
  ['cabinet', 'Cabinet'],
  ['events', 'This week'],
  ['involved', 'Get involved'],
]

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

// Fades a block in the first time it scrolls into view
function Reveal({ as: Tag = 'div', className = '', delay = 0, children, ...rest }) {
  const ref = useRef(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window)) return setShown(true)
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShown(true)
          io.disconnect()
        }
      },
      { rootMargin: '0px 0px -8% 0px' }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <Tag ref={ref} className={`reveal ${shown ? 'is-in' : ''} ${className}`} style={{ '--d': `${delay}ms` }} {...rest}>
      {children}
    </Tag>
  )
}

// A link button; when its URL isn't set yet it says "Coming soon" instead of going nowhere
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
        <p
          role="status"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-xl"
        >
          Coming soon. Check back shortly.
        </p>
      )}
    </>
  )
}

function SectionHead({ eyebrow, title, children, light = false, className = '' }) {
  return (
    <Reveal className={`max-w-2xl ${className}`}>
      <p className={`eyebrow ${light ? 'text-brand-300' : ''}`}>{eyebrow}</p>
      <h2
        className={`mt-3 font-display text-4xl leading-[1.08] font-semibold tracking-tight md:text-5xl ${
          light ? 'text-white' : 'text-slate-900'
        }`}
      >
        {title}
      </h2>
      {children && (
        <p className={`mt-4 text-lg leading-relaxed ${light ? 'text-slate-300' : 'text-slate-600'}`}>{children}</p>
      )}
    </Reveal>
  )
}

function Brand({ light = false }) {
  return (
    <span className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className="grid size-10 place-items-center rounded-xl bg-brand-600 font-display text-xl font-semibold text-white"
      >
        G
      </span>
      <span className="leading-tight">
        <strong className={`block text-[15px] font-bold ${light ? 'text-white' : 'text-slate-900'}`}>Student Guild</strong>
        <small className={`block text-xs font-medium ${light ? 'text-slate-400' : 'text-slate-500'}`}>
          CMU-Africa · {GUILD.term}
        </small>
      </span>
    </span>
  )
}

// ---------- Navigation: a floating bar that turns solid once you scroll ----------
function Nav() {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [active, setActive] = useState('')

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    const io = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)), {
      rootMargin: '-45% 0px -50% 0px',
    })
    ;[...NAV.map(([id]) => id), 'ask', 'top'].forEach((id) => {
      const el = document.getElementById(id)
      if (el) io.observe(el)
    })
    return () => {
      window.removeEventListener('scroll', onScroll)
      io.disconnect()
    }
  }, [])

  const solid = scrolled || open
  const close = () => setOpen(false)

  return (
    <header className="fixed inset-x-0 top-3 z-40 px-3 md:top-4 md:px-6">
      <div
        className={`mx-auto max-w-7xl rounded-2xl border transition-colors duration-300 ${
          solid ? 'border-slate-200 bg-white/90 shadow-lg shadow-slate-900/5 backdrop-blur-md' : 'border-white/10 bg-white/5 backdrop-blur-sm'
        }`}
      >
        <div className="flex items-center gap-4 px-4 py-2.5 md:px-5">
          <a href="#top" onClick={close} className="rounded-xl">
            <Brand light={!solid} />
          </a>

          <nav aria-label="Sections" className="ml-auto hidden items-center gap-1 lg:flex">
            {NAV.map(([id, label]) => (
              <a
                key={id}
                href={`#${id}`}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors duration-200 ${
                  active === id
                    ? solid
                      ? 'bg-slate-100 text-slate-900'
                      : 'bg-white/15 text-white'
                    : solid
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-white/80 hover:text-white'
                }`}
              >
                {label}
              </a>
            ))}
          </nav>

          <a href="#ask" onClick={close} className="btn btn-red btn-sm ml-auto hidden sm:inline-flex lg:ml-2">
            Ask the Guild
          </a>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen(!open)}
            className={`ml-auto grid size-11 cursor-pointer place-items-center rounded-xl sm:ml-0 lg:hidden ${
              solid ? 'text-slate-900 hover:bg-slate-100' : 'text-white hover:bg-white/10'
            }`}
          >
            <Icon name={open ? 'close' : 'menu'} size={22} />
          </button>
        </div>

        {open && (
          <nav id="mobile-nav" aria-label="Sections" className="grid gap-1 border-t border-slate-200 p-3 lg:hidden">
            {NAV.map(([id, label]) => (
              <a key={id} href={`#${id}`} onClick={close} className="rounded-xl px-4 py-3 font-semibold text-slate-800 hover:bg-slate-100">
                {label}
              </a>
            ))}
            <a href="#ask" onClick={close} className="btn btn-red mt-2 sm:hidden">
              Ask the Guild
            </a>
          </nav>
        )}
      </div>
    </header>
  )
}

// ---------- Hero ----------
function Hero() {
  const stats = [
    ['9', 'elected ministers'],
    ['3', 'programmes represented'],
    ['48h', 'reply time on weekdays'],
  ]
  return (
    <section id="top" className="relative overflow-hidden bg-night text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -right-40 size-[38rem] rounded-full bg-brand-600/25 blur-3xl"
      />
      <div className="container-site relative grid items-center gap-12 pt-32 pb-20 md:pt-40 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pb-28">
        <div>
          <p className="eyebrow text-brand-300">
            {GUILD.name} · {GUILD.term}
          </p>
          <h1 className="mt-5 font-display text-5xl leading-[1.02] font-semibold tracking-tight md:text-6xl xl:text-7xl">
            The student voice of <em className="font-normal text-brand-300">CMU-Africa.</em>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-300">
            Nine students, elected by you, working with the university on everything from courses to campus life. Meet
            them, see what’s on, and tell us what you need.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a href="#ask" className="btn btn-red">
              Ask the Guild <Icon name="arrow" size={18} />
            </a>
            <a href="#cabinet" className="btn btn-outline-light">
              Meet the cabinet
            </a>
          </div>
          <dl className="mt-12 grid max-w-lg grid-cols-3 gap-6 border-t border-white/10 pt-8">
            {stats.map(([n, label]) => (
              <div key={label}>
                <dt className="sr-only">{label}</dt>
                <dd>
                  <span className="block font-display text-4xl font-semibold text-white">{n}</span>
                  <span className="mt-1 block text-sm leading-snug text-slate-400">{label}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <figure className="relative">
          <div className="overflow-hidden rounded-[2rem] ring-1 ring-white/10">
            <img
              src={GUILD.photo}
              alt={GUILD.photoCaption}
              fetchPriority="high"
              width="1367"
              height="896"
              className="aspect-[3/2] w-full object-cover"
            />
          </div>
          <figcaption className="mt-4 flex items-center gap-2 text-sm text-slate-400">
            <span className="size-1.5 rounded-full bg-brand-500" aria-hidden="true" />
            {GUILD.photoCaption}
          </figcaption>
        </figure>
      </div>
    </section>
  )
}

// ---------- What the Guild does ----------
function About({ ministries }) {
  return (
    <section id="about" className="py-24 md:py-32">
      <div className="container-site">
        <SectionHead eyebrow="What the Guild does" title="Who to talk to, for what.">
          Every part of student life has a minister responsible for it. Not sure who? Send it through Ask the Guild and
          we route it for you.
        </SectionHead>
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {!ministries &&
            Array.from({ length: 6 }, (_, i) => <div key={i} className="h-40 animate-pulse rounded-2xl bg-slate-100" />)}
          {ministries?.map((m, i) => (
            <Reveal
              as="article"
              key={m.id}
              delay={(i % 3) * 70}
              className="group rounded-2xl border border-slate-200 bg-white p-6 transition-colors duration-200 hover:border-brand-200 hover:bg-brand-50/40"
            >
              <span className="grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-600 transition-colors duration-200 group-hover:bg-brand-600 group-hover:text-white">
                <Icon name={m.id} size={22} />
              </span>
              <h3 className="mt-5 text-lg font-bold text-slate-900">{m.name}</h3>
              <p className="mt-1.5 leading-relaxed text-slate-600">{m.handles}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

// ---------- Cabinet ----------
// Same person if two words of their names match (the roster uses short names)
const samePerson = (a, b) => {
  const words = (n) => new Set(n.toLowerCase().split(/\s+/).filter((w) => w.length > 2))
  const wa = words(a)
  return [...words(b)].filter((w) => wa.has(w)).length >= 2
}

function Cabinet() {
  const saved = useData(getCabinet, [])
  const cabinet = GUILD_CABINET.map((c) => {
    const s = saved.find((m) => samePerson(m.full_name, c.name))
    return { ...c, bio: s?.bio || c.bio, photo: s?.photo_url || c.photo }
  })

  return (
    <section id="cabinet" className="bg-slate-50 py-24 md:py-32">
      <div className="container-site">
        <SectionHead eyebrow={`The cabinet · ${GUILD.term}`} title="The people who represent you.">
          Elected in the 2026 Guild elections. Each of them is one email away.
        </SectionHead>
        <ul className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {cabinet.map((m, i) => (
            <Reveal
              as="li"
              key={m.name}
              delay={(i % 3) * 70}
              className="group flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white"
            >
              <div className="aspect-[5/6] overflow-hidden bg-slate-100">
                <img
                  src={m.photo}
                  alt={m.name}
                  loading="lazy"
                  width="600"
                  height="720"
                  className="size-full object-cover object-[50%_25%] transition-transform duration-500 ease-out-expo group-hover:scale-[1.03]"
                />
              </div>
              <div className="flex flex-1 flex-col p-6">
                <p className="text-xs font-bold tracking-[0.14em] text-brand-600 uppercase">{m.title}</p>
                <h3 className="mt-2 font-display text-2xl font-semibold text-slate-900">{m.name}</h3>
                <p className="mt-1 text-sm text-slate-500">{m.program}</p>
                {m.bio ? (
                  <p className="mt-4 leading-relaxed text-slate-600">{m.bio}</p>
                ) : (
                  <p className="mt-4 text-slate-600 italic">“{m.words}”</p>
                )}
                <a
                  href={`mailto:${m.email}`}
                  className="mt-auto inline-flex min-h-11 items-center gap-2 pt-5 text-sm font-semibold text-slate-900 underline-offset-4 hover:text-brand-600 hover:underline"
                >
                  <Icon name="mail" size={16} />
                  <span className="break-all">{m.email}</span>
                </a>
              </div>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  )
}

// ---------- Events ----------
function Events() {
  const events = useData(() => getPublicEvents(new Date(Date.now() - 3600000).toISOString()).catch(() => []), null)
  const upcoming = (events || []).slice(0, 6)

  return (
    <section id="events" className="py-24 md:py-32">
      <div className="container-site">
        <SectionHead eyebrow="This week at CMU-Africa" title="What’s coming up." />

        {events === null && (
          <div className="mt-12 grid gap-4 md:grid-cols-2">
            {[0, 1].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-2xl bg-slate-100" />
            ))}
          </div>
        )}

        {events && upcoming.length === 0 && (
          <Reveal className="mt-12 flex items-center gap-4 rounded-2xl border border-dashed border-slate-300 p-6 text-slate-600">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500">
              <Icon name="calendar" size={20} />
            </span>
            Nothing posted yet. The weekly update comes out every Monday morning.
          </Reveal>
        )}

        {upcoming.length > 0 && (
          <ul className="mt-12 grid gap-4 md:grid-cols-2">
            {upcoming.map((e, i) => (
              <Reveal as="li" key={e.id} delay={(i % 2) * 70} className="flex gap-5 rounded-2xl border border-slate-200 p-5 md:p-6">
                <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-50 py-3 text-brand-700">
                  <span className="text-xs font-bold uppercase">{fmtDate(e.starts_at, { month: 'short' })}</span>
                  <strong className="font-display text-3xl leading-none font-semibold">{fmtDate(e.starts_at, { day: 'numeric' })}</strong>
                  <span className="text-xs font-semibold">{fmtDate(e.starts_at, { weekday: 'short' })}</span>
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-slate-900">{e.title}</h3>
                  <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <Icon name="clock" size={15} />
                      {fmtTime(e.starts_at)}
                    </span>
                    {e.location && (
                      <span className="inline-flex items-center gap-1.5">
                        <Icon name="pin" size={15} />
                        {e.location}
                      </span>
                    )}
                  </p>
                  {e.description && <p className="mt-3 leading-relaxed text-slate-600">{e.description}</p>}
                  {e.link && (
                    <a
                      href={e.link}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-800"
                    >
                      Details <Icon name="arrow" size={15} />
                    </a>
                  )}
                </div>
              </Reveal>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

// ---------- Get involved ----------
function Involved() {
  const issue = useData(getCurrentIssue, null)
  const card = 'flex flex-col rounded-3xl border border-slate-200 bg-white p-7 md:p-8'
  const iconBox = 'grid size-12 place-items-center rounded-xl bg-slate-900 text-white'

  return (
    <section id="involved" className="bg-slate-50 py-24 md:py-32">
      <div className="container-site">
        <SectionHead eyebrow="Get involved" title="Your stories, on our channels.">
          The Guild is more than its cabinet. Share what you’re working on, write for the magazine, or find your way around
          campus.
        </SectionHead>
        <div className="mt-14 grid gap-5 lg:grid-cols-3">
          <Reveal as="article" className={card}>
            <span className={iconBox}>
              <Icon name="star" size={22} />
            </span>
            <h3 className="mt-6 font-display text-2xl font-semibold">Student Spotlight</h3>
            <p className="mt-2 leading-relaxed text-slate-600">
              Tell us who you are and you could be our Student of the Week. Built something? We’ll record a short demo with
              you.
            </p>
            <div className="mt-auto flex flex-wrap gap-2 pt-7">
              <LinkButton className="btn btn-red btn-sm" href={SPOTLIGHT_FORM_URL}>
                Get featured
              </LinkButton>
              <LinkButton className="btn btn-outline btn-sm" href={BOOKING_URL}>
                Book a recording
              </LinkButton>
            </div>
          </Reveal>

          <Reveal as="article" delay={70} className={card}>
            <span className={iconBox}>
              <Icon name="book" size={22} />
            </span>
            <h3 className="mt-6 font-display text-2xl font-semibold">{MAGAZINE_NAME}</h3>
            <p className="mt-2 leading-relaxed text-slate-600">
              A monthly magazine by students, for students.{' '}
              {issue?.title ? `Latest: “${issue.title}”.` : 'Pitch a story between the 1st and the 10th of each month.'}
            </p>
            <div className="mt-auto flex flex-wrap gap-2 pt-7">
              {issue?.pdf_url && (
                <a className="btn btn-red btn-sm" href={issue.pdf_url} target="_blank" rel="noreferrer">
                  Read issue {String(issue.number).padStart(2, '0')}
                </a>
              )}
              <LinkButton className={`btn btn-sm ${issue?.pdf_url ? 'btn-outline' : 'btn-red'}`} href={MAGAZINE_SUBMIT_URL}>
                Write for us
              </LinkButton>
            </div>
          </Reveal>

          <Reveal as="article" delay={140} className={card}>
            <span className={iconBox}>
              <Icon name="compass" size={22} />
            </span>
            <h3 className="mt-6 font-display text-2xl font-semibold">Student Guide</h3>
            <p className="mt-2 leading-relaxed text-slate-600">
              Booking rooms, IT help, student letters, wellbeing and club funding: the steps and contacts in one place.
            </p>
            <div className="mt-auto flex flex-wrap gap-2 pt-7">
              <LinkButton className="btn btn-red btn-sm" href={GUIDE_URL}>
                Open the guide
              </LinkButton>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}

// ---------- Ask the Guild ----------
function Ask({ ministries }) {
  const answers = useData(getAnswers, [])
  const blank = { message: '', ministry_id: 'comms', name: '', email: '' }
  const [form, setForm] = useState(blank)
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
      setForm(blank)
    } catch (err) {
      setError(err.message)
      setState('error')
    }
  }

  return (
    <section id="ask" className="relative overflow-hidden bg-night py-24 text-white md:py-32">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-48 -left-40 size-[34rem] rounded-full bg-brand-600/20 blur-3xl"
      />
      <div className="container-site relative grid gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <SectionHead eyebrow="Ask the Guild" title="A question, an idea, a concern?" light>
            It goes straight to the right minister, and you hear back within 48 hours on weekdays. Your name is optional.
          </SectionHead>

          {answers.length > 0 && (
            <div className="mt-12">
              <p className="text-sm font-bold tracking-[0.14em] text-slate-400 uppercase">You asked, we answered</p>
              <ul className="mt-5 grid gap-4">
                {answers.slice(0, 3).map((a) => (
                  <li key={a.id} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                    <p className="font-display text-lg text-white italic">“{a.message}”</p>
                    <p className="mt-2 leading-relaxed text-slate-300">{a.reply}</p>
                    <p className="mt-3 text-xs font-semibold text-slate-500">
                      {name(a.ministry_id)} · {fmtDate(a.answered_at, { day: 'numeric', month: 'short' })}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <Reveal className="rounded-3xl bg-white p-6 text-slate-900 shadow-2xl shadow-black/30 md:p-8">
          {state === 'sent' ? (
            <div role="status" className="flex flex-col items-start py-6">
              <span className="grid size-14 place-items-center rounded-full bg-emerald-50 text-emerald-600">
                <Icon name="check" size={28} />
              </span>
              <h3 className="mt-5 font-display text-3xl font-semibold">Thank you. It’s with the Guild.</h3>
              <p className="mt-3 leading-relaxed text-slate-600">
                If you left an email, the reply comes there. Good questions are answered on this page, without names.
              </p>
              <button type="button" className="btn btn-outline mt-7" onClick={() => setState('idle')}>
                Send another
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="grid gap-5">
              <div>
                <label htmlFor="ask-message" className="field-label">
                  Your message
                </label>
                <textarea
                  id="ask-message"
                  required
                  minLength={3}
                  maxLength={2000}
                  rows={5}
                  value={form.message}
                  onChange={set('message')}
                  className="field resize-y"
                />
              </div>
              <div>
                <label htmlFor="ask-to" className="field-label">
                  Who is it for?
                </label>
                <select id="ask-to" value={form.ministry_id} onChange={set('ministry_id')} className="field cursor-pointer">
                  {ministries.length === 0 && <option value="comms">Not sure / Communications</option>}
                  {ministries.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id === 'comms' ? 'Not sure / Communications' : m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="ask-name" className="field-label">
                    Name <span className="font-normal text-slate-500">(optional)</span>
                  </label>
                  <input id="ask-name" autoComplete="name" value={form.name} onChange={set('name')} className="field" />
                </div>
                <div>
                  <label htmlFor="ask-email" className="field-label">
                    Email for a reply <span className="font-normal text-slate-500">(optional)</span>
                  </label>
                  <input
                    id="ask-email"
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={set('email')}
                    className="field"
                  />
                </div>
              </div>
              {state === 'error' && (
                <p role="alert" className="rounded-xl bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-800">
                  Couldn’t send: {error}
                </p>
              )}
              <button className="btn btn-red w-full" disabled={state === 'sending'}>
                {state === 'sending' ? 'Sending…' : 'Send to the Guild'}
              </button>
            </form>
          )}
        </Reveal>
      </div>
    </section>
  )
}

// ---------- Footer ----------
function Footer() {
  const channels = CHANNELS.filter(([, url]) => url)
  return (
    <footer className="border-t border-white/10 bg-night text-slate-400">
      <div className="container-site flex flex-col gap-10 py-14 md:flex-row md:items-start md:justify-between">
        <div className="max-w-sm">
          <Brand light />
          <p className="mt-5 leading-relaxed">The elected student government of Carnegie Mellon University Africa, Kigali.</p>
        </div>
        <div className="flex flex-col gap-3 text-sm font-semibold md:items-end">
          <a href={`mailto:${GUILD.email}`} className="inline-flex min-h-11 items-center gap-2 text-white hover:text-brand-300">
            <Icon name="mail" size={16} />
            {GUILD.email}
          </a>
          {channels.map(([label, url]) => (
            <a key={label} href={url} target="_blank" rel="noreferrer" className="hover:text-white">
              {label}
            </a>
          ))}
        </div>
      </div>
      <div className="container-site flex flex-col gap-3 border-t border-white/10 py-6 text-sm sm:flex-row sm:justify-between">
        <span>
          © {new Date().getFullYear()} {GUILD.name}
        </span>
        <a href="/admin" className="font-semibold hover:text-white">
          Guild members: sign in
        </a>
      </div>
    </footer>
  )
}

export default function App() {
  // null while loading, [] if it can't load
  const ministries = useData(() => getMinistries().catch(() => []), null)

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:bg-white focus:px-5 focus:py-3 focus:font-semibold"
      >
        Skip to content
      </a>
      <Nav />
      <main id="main">
        <Hero />
        {ministries?.length !== 0 && <About ministries={ministries} />}
        <Cabinet />
        <Events />
        <Involved />
        <Ask ministries={ministries || []} />
      </main>
      <Footer />
    </>
  )
}
