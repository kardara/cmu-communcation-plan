// /s/<survey>: an anonymous Guild survey, one section at a time
import { useEffect, useMemo, useRef, useState } from 'react'
import { Brand, Ribbon } from './Brand.jsx'
import Icon from './Icon.jsx'
import { fmtDate } from './lib/dates.js'
import { getMySurveyAnswers, getSurveyBySlug, submitSurvey } from './lib/db.js'
import { NA, SCALES, cleanCode, formatCode, isVisible, minutesToAnswer, newReturnCode } from './surveys.js'

export function parseSurveyPath(pathname = location.pathname) {
  const m = pathname.match(/^\/s\/([a-z0-9-]+)$/)
  return m ? { slug: m[1] } : null
}

const isAnswered = (q, a) => {
  if (q.type === 'grid') return (q.rows || []).every((r) => a?.[r] !== undefined)
  if (q.type === 'multi') return Array.isArray(a) && a.length > 0
  if (q.type === 'rating') return a !== undefined
  return typeof a === 'string' ? a.trim() !== '' : a !== undefined && a !== null
}

// ---------- Inputs ----------
function ScaleButtons({ name, value, onChange, scale, allowNa = true }) {
  const labels = SCALES[scale] || SCALES.satisfaction
  return (
    <div role="radiogroup" aria-label={name} className="flex flex-wrap gap-1.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n}: ${labels[n - 1]}`}
          title={labels[n - 1]}
          onClick={() => onChange(n)}
          className={`grid size-11 cursor-pointer place-items-center rounded-md border text-[15px] font-semibold transition-colors duration-150 focus-visible:ring-4 focus-visible:ring-brand-100 focus-visible:outline-none ${
            value === n
              ? 'border-brand-600 bg-brand-600 text-white'
              : 'border-neutral-300 bg-white text-neutral-700 hover:border-brand-400 hover:bg-brand-50'
          }`}
        >
          {n}
        </button>
      ))}
      {allowNa && (
        <button
          type="button"
          role="radio"
          aria-checked={value === NA}
          onClick={() => onChange(NA)}
          className={`h-11 cursor-pointer rounded-md border px-3 text-sm font-semibold transition-colors duration-150 focus-visible:ring-4 focus-visible:ring-brand-100 focus-visible:outline-none ${
            value === NA
              ? 'border-neutral-700 bg-neutral-700 text-white'
              : 'border-neutral-300 bg-white text-neutral-500 hover:bg-neutral-50'
          }`}
        >
          N/A
        </button>
      )}
    </div>
  )
}

function ScaleLegend({ scale }) {
  const labels = SCALES[scale] || SCALES.satisfaction
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500">
      <span>
        <strong className="text-neutral-700">1</strong> {labels[0]}
      </span>
      <span>
        <strong className="text-neutral-700">3</strong> {labels[2]}
      </span>
      <span>
        <strong className="text-neutral-700">5</strong> {labels[4]}
      </span>
      <span>
        <strong className="text-neutral-700">N/A</strong> Doesn’t apply to me
      </span>
    </p>
  )
}

function Question({ q, value, onChange, missing }) {
  const head = (
    <div className="mb-4">
      <h3 className="text-[17px] leading-snug font-semibold text-neutral-900">
        {q.label}
        {q.required && (
          <span className="ml-1 text-brand-600" aria-label="required">
            *
          </span>
        )}
      </h3>
      {q.help && <p className="mt-1 text-sm text-neutral-500">{q.help}</p>}
    </div>
  )
  let body
  if (q.type === 'grid') {
    body = (
      <>
        <ScaleLegend scale={q.scale} />
        <ul className="mt-3 divide-y divide-neutral-100 border-y border-neutral-100">
          {(q.rows || []).map((row) => (
            <li key={row} className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between md:gap-6">
              <span className="text-[15px] text-neutral-800 md:max-w-[46%]">{row}</span>
              <ScaleButtons name={row} scale={q.scale} value={value?.[row]} onChange={(v) => onChange({ ...(value || {}), [row]: v })} />
            </li>
          ))}
        </ul>
      </>
    )
  } else if (q.type === 'rating') {
    body = (
      <>
        <ScaleLegend scale={q.scale} />
        <div className="mt-3">
          <ScaleButtons name={q.label} scale={q.scale} value={value} onChange={onChange} />
        </div>
      </>
    )
  } else if (q.type === 'choice' || q.type === 'multi') {
    const multi = q.type === 'multi'
    const chosen = multi ? value || [] : value
    const full = multi && q.max && chosen.length >= q.max
    body = (
      <div className="grid gap-2 sm:grid-cols-2">
        {(q.options || []).map((o) => {
          const on = multi ? chosen.includes(o) : chosen === o
          return (
            <label
              key={o}
              className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-4 py-2.5 text-[15px] transition-colors duration-150 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-brand-100 ${
                on ? 'border-brand-600 bg-brand-50 font-semibold text-neutral-900' : 'border-neutral-300 bg-white hover:bg-neutral-50'
              } ${full && !on ? 'opacity-50' : ''}`}
            >
              <input
                type={multi ? 'checkbox' : 'radio'}
                name={q.id}
                value={o}
                checked={on}
                disabled={full && !on}
                onChange={() => onChange(multi ? (on ? chosen.filter((x) => x !== o) : [...chosen, o]) : o)}
                className="size-4 accent-brand-600"
              />
              {o}
            </label>
          )
        })}
        {multi && q.max && (
          <p className="text-sm text-neutral-500 sm:col-span-2">
            {chosen.length} of {q.max} chosen
          </p>
        )}
      </div>
    )
  } else if (q.type === 'short') {
    body = <input className="field" maxLength={300} value={value || ''} onChange={(e) => onChange(e.target.value)} aria-label={q.label} />
  } else {
    body = (
      <>
        <textarea
          className="field min-h-32"
          rows={4}
          maxLength={3000}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          aria-label={q.label}
        />
        <p className="mt-1 text-right text-xs text-neutral-400">{(value || '').length} / 3000</p>
      </>
    )
  }
  return (
    <fieldset id={`q-${q.id}`} className={`scroll-mt-28 rounded-lg ${missing ? 'bg-brand-50/60 p-4 ring-1 ring-brand-200 md:-mx-4' : ''}`}>
      {head}
      {body}
      {missing && <p className="mt-3 text-sm font-semibold text-brand-700">Please answer this question.</p>}
    </fieldset>
  )
}

// ---------- Page ----------
export default function SurveyPage({ slug }) {
  const [survey, setSurvey] = useState(undefined)
  const [error, setError] = useState('')
  const store = `guild-survey:${slug}`
  // Kept on this device: answers in progress, the return code and what was last sent
  const saved = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem(store)) || {}
    } catch {
      return {}
    }
  }, [store])
  const [answers, setAnswers] = useState(saved.answers || {})
  const [code, setCode] = useState(saved.code || '')
  const [sentJson, setSentJson] = useState(saved.sentJson || '') // the answers as last sent ('' = never sent)
  const [step, setStep] = useState(-1) // -1: intro, 0…n-1: sections, n: email (first send only), 'done'
  const [missing, setMissing] = useState([])
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sendError, setSendError] = useState('')
  const [codeInput, setCodeInput] = useState('')
  const [codeOpen, setCodeOpen] = useState(false)
  const [codeMsg, setCodeMsg] = useState('')
  const [copied, setCopied] = useState(false)
  const top = useRef(null)
  const preview = survey?.preview || new URLSearchParams(location.search).has('preview')

  useEffect(() => {
    getSurveyBySlug(slug)
      .then((s) => setSurvey(s || null))
      .catch((e) => {
        setError(e.message)
        setSurvey(null)
      })
  }, [slug])
  useEffect(() => {
    if (survey) document.title = `${survey.title} · CMU-Africa Student Guild`
  }, [survey])
  useEffect(() => {
    if (!preview) localStorage.setItem(store, JSON.stringify({ answers, code, sentJson }))
  }, [answers, code, sentJson, preview, store])

  const sections = survey?.sections || []
  const total = sections.length
  const shownQs = sections.flatMap((s) => s.questions).filter((q) => isVisible(q, answers))
  const answeredCount = shownQs.filter((q) => isAnswered(q, answers[q.id])).length
  const questionCount = shownQs.length
  // only answers to questions the student can still see are sent
  const payload = Object.fromEntries(Object.entries(answers).filter(([k]) => shownQs.some((q) => q.id === k && isAnswered(q, answers[k]))))
  const sent = sentJson !== ''
  const changed = JSON.stringify(payload) !== sentJson
  const closed = survey && survey.status === 'closed'
  const firstOpen = Math.max(
    0,
    sections.findIndex((s) => s.questions.some((q) => isVisible(q, answers) && !isAnswered(q, answers[q.id]))),
  )

  const go = (n) => {
    setStep(n)
    setMissing([])
    setSendError('')
    top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const next = () => {
    const miss = sections[step].questions
      .filter((q) => isVisible(q, answers) && q.required && !isAnswered(q, answers[q.id]))
      .map((q) => q.id)
    if (miss.length) {
      setMissing(miss)
      document.getElementById(`q-${miss[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    go(step + 1 === total && sent ? 'done-confirm' : step + 1)
  }

  const send = async (withEmail) => {
    if (preview) return
    if (!answeredCount) {
      setSendError('Answer at least one question first.')
      return
    }
    setBusy(true)
    setSendError('')
    const c = code || newReturnCode()
    try {
      await submitSurvey(slug, withEmail ? email : '', payload, c)
      setCode(c)
      setSentJson(JSON.stringify(payload))
      go('done')
    } catch (err) {
      setSendError(err.message)
      // their code is unknown here (e.g. cleared): ask for the email again
      if (/return code was not found/i.test(err.message)) setSentJson('')
    }
    setBusy(false)
  }
  // "Send my answers": the first time we need the Andrew email; after that, the return code is enough
  const sendNow = () => (sent ? send(false) : go(total))

  const applyCode = async (e) => {
    e.preventDefault()
    setCodeMsg('')
    const c = cleanCode(codeInput)
    try {
      const a = await getMySurveyAnswers(slug, c)
      if (!a) return setCodeMsg('This code was not found. Check it and try again.')
      setAnswers(a)
      setCode(c)
      setSentJson(JSON.stringify(a))
      setCodeOpen(false)
      go(0)
    } catch (err) {
      setCodeMsg(err.message)
    }
  }

  const card = 'overflow-hidden rounded-xl border border-steel bg-white shadow-xl shadow-black/5'
  const inSection = typeof step === 'number' && step >= 0 && step < total

  return (
    <div className="min-h-screen bg-paper">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur">
        <Ribbon />
        <div className="mx-auto flex h-[68px] max-w-3xl items-center justify-between gap-4 border-b border-steel px-5">
          <a href="/" className="rounded-md">
            <Brand />
          </a>
          {survey && inSection && (
            <span className="text-sm font-semibold text-neutral-500">
              {answeredCount} answered · {step + 1} / {total}
            </span>
          )}
        </div>
        {survey && inSection && (
          <div className="h-1 bg-neutral-100" aria-hidden="true">
            <div className="h-full bg-brand-600 transition-[width] duration-500" style={{ width: `${((step + 1) / total) * 100}%` }} />
          </div>
        )}
      </header>

      <main ref={top} className="mx-auto max-w-3xl scroll-mt-24 px-5 py-10 md:py-14">
        {preview && (
          <p className="mb-6 flex items-center gap-2 rounded-md bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
            <Icon name="star" size={16} /> Preview: answers are not sent
            {survey?.status === 'draft' ? ' (this survey is still a draft)' : ''}.
          </p>
        )}

        {survey === undefined && <div className="h-96 animate-pulse rounded-xl bg-neutral-200/60" />}

        {survey === null && (
          <div className="rounded-xl border border-steel bg-white p-8">
            <h1 className="font-display text-3xl font-semibold">Survey not found</h1>
            <p className="mt-2 text-neutral-600">{error || 'The link may be wrong, or the survey is not open yet.'}</p>
            <a href="/" className="btn btn-outline mt-6">
              Go to the Guild site
            </a>
          </div>
        )}

        {/* ---------- Sent ---------- */}
        {survey && (step === 'done' || step === 'done-confirm') && (
          <div className={card}>
            <Ribbon />
            <div className="grid gap-6 p-7 md:p-12">
              {step === 'done' ? (
                <div>
                  <span className="grid size-14 place-items-center rounded-full bg-emerald-50 text-emerald-600">
                    <Icon name="check" size={28} />
                  </span>
                  <h1 className="mt-6 font-display text-4xl font-semibold">Thank you.</h1>
                  <p className="mt-4 max-w-prose text-lg leading-relaxed text-neutral-600">
                    {survey.thank_you || 'Your answers go straight to the Guild.'}
                  </p>
                </div>
              ) : (
                <div>
                  <h1 className="font-display text-4xl font-semibold">You reached the end.</h1>
                  <p className="mt-3 text-lg text-neutral-600">
                    {changed ? 'You have changes that are not sent yet.' : 'Everything is sent.'}
                  </p>
                </div>
              )}

              <div className="rounded-lg border border-neutral-200 bg-paper p-5">
                <p className="font-semibold text-neutral-900">
                  You answered {answeredCount} of {questionCount} questions.
                </p>
                <p className="mt-1 text-sm text-neutral-600">
                  {answeredCount < questionCount
                    ? 'Come back whenever you like to add more or change an answer, then send again.'
                    : 'You can still change an answer and send again while the survey is open.'}
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  {step === 'done-confirm' && changed && (
                    <button type="button" className="btn btn-red" onClick={() => send(false)} disabled={busy || preview}>
                      {busy ? 'Sending…' : 'Send my changes'}
                    </button>
                  )}
                  {!closed && (
                    <button type="button" className="btn btn-outline" onClick={() => go(firstOpen)}>
                      {answeredCount < questionCount ? 'Answer more questions' : 'Review my answers'} <Icon name="arrow" size={18} />
                    </button>
                  )}
                </div>
                {sendError && <p className="mt-3 text-sm font-semibold text-brand-700">{sendError}</p>}
              </div>

              {code && (
                <div className="rounded-lg border border-dashed border-neutral-300 p-5">
                  <p className="flex items-center gap-2 font-semibold text-neutral-900">
                    <Icon name="lock" size={18} className="text-brand-600" /> Your return code
                  </p>
                  <p className="mt-1 text-sm text-neutral-600">
                    This device remembers it. To continue on another phone or laptop, keep this code. Only you have it, and it does not say
                    who you are.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <code className="rounded-md bg-neutral-100 px-4 py-2 font-mono text-lg font-semibold tracking-wider text-neutral-900">
                      {formatCode(code)}
                    </code>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={async () => {
                        await navigator.clipboard.writeText(formatCode(code))
                        setCopied(true)
                        setTimeout(() => setCopied(false), 1800)
                      }}
                    >
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}

              <a href="/" className="justify-self-start text-sm font-semibold text-neutral-600 underline-offset-4 hover:underline">
                Back to the Guild site
              </a>
            </div>
          </div>
        )}

        {/* ---------- Intro ---------- */}
        {survey && step === -1 && (
          <div className={card}>
            <Ribbon />
            <div className="p-7 md:p-12">
              <p className="eyebrow">Student Guild survey</p>
              <h1 className="mt-4 font-display text-4xl leading-tight font-semibold md:text-5xl">{survey.title}</h1>

              {sent && !closed && (
                <div className="mt-6 rounded-lg bg-emerald-50 p-5 text-emerald-900">
                  <p className="font-semibold">Welcome back. Your answers are sent{answeredCount ? ` (${answeredCount} so far)` : ''}.</p>
                  <p className="mt-1 text-sm">Add more or change any answer, then press “Send my answers” again.</p>
                </div>
              )}

              {survey.intro && (
                <p className="mt-5 max-w-prose text-lg leading-relaxed whitespace-pre-line text-neutral-600">{survey.intro}</p>
              )}
              <ul className="mt-8 grid gap-3 text-[15px] text-neutral-700 sm:grid-cols-2">
                <li className="flex items-center gap-3">
                  <Icon name="clock" size={20} className="text-brand-600" /> Up to {minutesToAnswer(survey)} minutes · {total} short
                  sections
                </li>
                <li className="flex items-center gap-3">
                  <Icon name="check" size={20} className="text-brand-600" /> Every question is optional
                </li>
                <li className="flex items-center gap-3">
                  <Icon name="lock" size={20} className="text-brand-600" /> Anonymous
                </li>
                <li className="flex items-center gap-3">
                  <Icon name="send" size={20} className="text-brand-600" /> Send anytime, come back to add more
                </li>
                {survey.closes_at && (
                  <li className="flex items-center gap-3">
                    <Icon name="calendar" size={20} className="text-brand-600" /> Open until{' '}
                    {fmtDate(survey.closes_at, { weekday: 'long', day: 'numeric', month: 'long' })}
                  </li>
                )}
                {survey.responses > 0 && (
                  <li className="flex items-center gap-3">
                    <Icon name="users" size={20} className="text-brand-600" /> {survey.responses}{' '}
                    {survey.responses === 1 ? 'student has' : 'students have'} answered
                  </li>
                )}
              </ul>

              <div className="mt-8 rounded-lg border border-neutral-200 bg-paper p-5">
                <h2 className="flex items-center gap-2 font-semibold text-neutral-900">
                  <Icon name="lock" size={18} className="text-brand-600" /> How we keep it anonymous
                </h2>
                <ul className="mt-3 grid gap-2 text-sm leading-relaxed text-neutral-600">
                  <li>· Your Andrew email is asked once, only so each student answers once. It is never saved.</li>
                  <li>
                    · We keep a scrambled code instead, stored apart from your answers, so no one can link the two. Not even Guild admins.
                  </li>
                  <li>· To come back later you get a random return code. It is kept on your device and says nothing about who you are.</li>
                  <li>· Results by programme or year are only shown for groups of 5 or more.</li>
                </ul>
              </div>

              {closed ? (
                <p className="mt-8 rounded-md bg-neutral-100 px-4 py-3 font-semibold text-neutral-700">
                  This survey is closed. Thank you for your interest.
                </p>
              ) : (
                <>
                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    <button type="button" className="btn btn-red" onClick={() => go(sent || answeredCount ? firstOpen : 0)}>
                      {sent ? 'Add more answers' : answeredCount ? 'Continue where you left off' : 'Start the survey'}{' '}
                      <Icon name="arrow" size={18} />
                    </button>
                    {!sent && answeredCount > 0 && (
                      <span className="text-sm text-neutral-500">Your answers so far are saved on this device.</span>
                    )}
                  </div>
                  {!sent && (
                    <div className="mt-6 text-sm">
                      {codeOpen ? (
                        <form onSubmit={applyCode} className="flex flex-wrap items-end gap-3">
                          <label className="grid gap-1.5">
                            <span className="font-semibold text-neutral-700">Your return code</span>
                            <input
                              className="field w-64 font-mono uppercase"
                              placeholder="XXXX-XXXX-XXXX-XXXX"
                              value={codeInput}
                              onChange={(e) => setCodeInput(e.target.value)}
                              autoFocus
                            />
                          </label>
                          <button className="btn btn-outline">Continue</button>
                          {codeMsg && <p className="w-full font-semibold text-brand-700">{codeMsg}</p>}
                        </form>
                      ) : (
                        <button
                          type="button"
                          className="font-semibold text-neutral-600 underline underline-offset-4"
                          onClick={() => setCodeOpen(true)}
                        >
                          Already answered on another device? Use your return code
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* ---------- A section ---------- */}
        {survey && inSection && (
          <section className={card}>
            <div className="p-7 md:p-10">
              <p className="eyebrow">
                Section {step + 1} of {total}
              </p>
              <h2 className="mt-3 font-display text-3xl font-semibold md:text-4xl">{sections[step].title}</h2>
              {sections[step].description && <p className="mt-2 text-neutral-600">{sections[step].description}</p>}
              <p className="mt-2 text-sm text-neutral-500">Skip anything you prefer not to answer.</p>
              <div className="mt-8 grid gap-10">
                {sections[step].questions
                  .filter((q) => isVisible(q, answers))
                  .map((q) => {
                    const item = (
                      <Question
                        key={q.id}
                        q={q}
                        value={answers[q.id]}
                        missing={missing.includes(q.id)}
                        onChange={(v) => {
                          setAnswers((a) => ({ ...a, [q.id]: v }))
                          setMissing((m) => m.filter((x) => x !== q.id))
                        }}
                      />
                    )
                    // follow-up questions sit indented under the answer that opened them
                    return q.showIf?.q ? (
                      <div key={q.id} className="survey-followup -mt-4 border-l-2 border-brand-200 pl-5">
                        {item}
                      </div>
                    ) : (
                      item
                    )
                  })}
              </div>
            </div>
            <div className="grid gap-3 border-t border-neutral-100 bg-neutral-50/70 px-7 py-5 md:px-10">
              {sendError && (
                <p role="alert" className="rounded-md bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-800">
                  {sendError}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button type="button" className="btn btn-outline" onClick={() => go(step - 1)}>
                  <Icon name="back" size={18} /> Back
                </button>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={sendNow}
                    disabled={busy || preview || !answeredCount || (sent && !changed)}
                    title={!answeredCount ? 'Answer at least one question first' : sent && !changed ? 'Everything is already sent' : ''}
                  >
                    {busy ? 'Sending…' : sent ? (changed ? 'Send my changes' : 'All sent') : 'Send my answers'}
                  </button>
                  <button type="button" className="btn btn-red" onClick={next}>
                    {step === total - 1 ? 'Finish' : 'Next'} <Icon name="arrow" size={18} />
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ---------- First send: Andrew email ---------- */}
        {survey && step === total && (
          <section className={card}>
            <Ribbon />
            <form
              onSubmit={(e) => {
                e.preventDefault()
                send(true)
              }}
              className="grid gap-6 p-7 md:p-10"
            >
              <div>
                <p className="eyebrow">Send</p>
                <h2 className="mt-3 font-display text-3xl font-semibold md:text-4xl">Send your answers</h2>
                <p className="mt-2 text-neutral-600">
                  You answered {answeredCount} of {questionCount} questions. That is fine: you can come back later to add more.
                </p>
              </div>
              <div>
                <label htmlFor="survey-email" className="field-label">
                  Your Andrew email
                </label>
                <input
                  id="survey-email"
                  type="email"
                  required
                  className="field"
                  placeholder="yourid@andrew.cmu.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
                <p className="mt-2 flex items-start gap-2 text-sm text-neutral-500">
                  <Icon name="lock" size={16} className="mt-0.5" /> Asked only this once, so each student answers once. It is never saved or
                  shown to anyone.
                </p>
              </div>
              {sendError && (
                <p role="alert" className="rounded-md bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-800">
                  {sendError}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button type="button" className="btn btn-outline" onClick={() => go(total - 1)}>
                  <Icon name="back" size={18} /> Back to the questions
                </button>
                <button className="btn btn-red" disabled={busy || preview || !answeredCount}>
                  {preview ? 'Preview: not sent' : busy ? 'Sending…' : 'Send my answers'}
                </button>
              </div>
            </form>
          </section>
        )}
      </main>
    </div>
  )
}
