import { addDays, fmtDate, fmtTime, mondayOf, nextUpdateMonday, replyHoursLeft, updateDeadline, ymd } from '../lib/dates.js'
import { Loading, Pill, useTable } from './ui.jsx'
import { Timer } from './Suggestions.jsx'

function hoursUntil(date) {
  const h = Math.round((date - new Date()) / 3600000)
  return h < 48 ? `${h} h` : `${Math.round(h / 24)} days`
}

function Stat({ value, label, tone, onClick }) {
  return (
    <button type="button" className={`stat ${tone ? `stat-${tone}` : ''}`} onClick={onClick}>
      <strong>{value}</strong>
      <span>{label}</span>
    </button>
  )
}

export default function Overview({ ctx }) {
  const { me, isComms, mName, go } = ctx
  const [subs, , e1] = useTable('submissions')
  const [suggs, , e2] = useTable('suggestions')
  const [events, , e3] = useTable('events')
  const [spots] = useTable(isComms ? 'spotlights' : 'ministries')

  if (!subs || !suggs || !events) return <Loading error={e1 || e2 || e3} />

  const monday = nextUpdateMonday()
  const deadline = updateDeadline(monday)
  const mineOnly = (r) => isComms || r.ministry_id === me.ministry_id
  const weekItems = subs.filter((s) => s.week_of === monday && mineOnly(s))
  const open = suggs.filter((s) => (s.status === 'new' || s.status === 'in_progress') && mineOnly(s))
  const late = open.filter((s) => replyHoursLeft(s.created_at) < 0)
  const today = ymd()
  const weekEnd = addDays(mondayOf(today), 7)
  const thisWeek = events
    .filter((e) => ymd(e.starts_at) >= today && ymd(e.starts_at) < addDays(today, 7))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const weekend = isComms && spots
    ? spots.filter((s) => s.publish_on && s.publish_on >= today && s.publish_on < weekEnd && s.status !== 'declined')
    : []

  return (
    <div className="page">
      <p className="hello">
        Hello {me.full_name.split(' ')[0]}. {isComms ? 'Here is the Guild this week.' : `Here is ${mName(me.ministry_id)} this week.`}
      </p>

      <div className="stats">
        <Stat
          value={isComms ? weekItems.filter((s) => s.status === 'pending').length : weekItems.length}
          label={isComms ? 'items to review for Monday' : 'items you’ve sent for Monday'}
          tone={isComms && weekItems.some((s) => s.status === 'pending') ? 'amber' : ''}
          onClick={() => go('update')}
        />
        <Stat value={hoursUntil(deadline)} label={`until the Friday 5 PM deadline`} onClick={() => go('update')} />
        <Stat value={open.length} label="open suggestions" onClick={() => go('suggestions')} />
        <Stat value={late.length} label="past the 48-hour promise" tone={late.length ? 'red' : 'green'} onClick={() => go('suggestions')} />
      </div>

      <div className="split">
        <section className="card">
          <h2>Waiting for a reply</h2>
          {open.length === 0 && <p className="muted">Nothing waiting. 🎉</p>}
          <ul className="mini">
            {open
              .sort((a, b) => a.created_at.localeCompare(b.created_at))
              .slice(0, 5)
              .map((s) => (
                <li key={s.id} onClick={() => go('suggestions')}>
                  <span className="clip">{s.message}</span>
                  <Timer s={s} />
                </li>
              ))}
          </ul>
        </section>

        <section className="card">
          <h2>Next 7 days</h2>
          {thisWeek.length === 0 && <p className="muted">No events in the calendar.</p>}
          <ul className="mini">
            {thisWeek.map((e) => (
              <li key={e.id} onClick={() => go('calendar')}>
                <span>
                  <strong>{fmtDate(e.starts_at)}</strong> {fmtTime(e.starts_at)} · {e.title}
                </span>
                {!e.public && <Pill>Guild only</Pill>}
              </li>
            ))}
          </ul>
        </section>

        {isComms && (
          <section className="card">
            <h2>This weekend’s spotlights</h2>
            {weekend.length === 0 && <p className="muted">Nobody scheduled yet. Pick on Wednesday.</p>}
            <ul className="mini">
              {weekend.map((s) => (
                <li key={s.id} onClick={() => go('spotlights')}>
                  <span>
                    <strong>{fmtDate(s.publish_on)}</strong> · {s.full_name} ({s.kind === 'project' ? 'project' : 'student'})
                  </span>
                  <Pill tone={s.status === 'approved' || s.status === 'published' ? 'green' : 'amber'}>{s.status.replace('_', ' ')}</Pill>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="card">
          <h2>The weekly rhythm</h2>
          <ul className="mini rhythm-mini">
            <li><span><strong>Fri 5 PM</strong> · items in for Monday</span></li>
            <li><span><strong>Mon</strong> · This Week at CMU-Africa</span></li>
            <li><span><strong>Wed</strong> · pick the weekend spotlights</span></li>
            <li><span><strong>Thu</strong> · reminders · drafts to students</span></li>
            <li><span><strong>Sat / Sun 10:00</strong> · Student of the Week · Project Showcase</span></li>
          </ul>
        </section>
      </div>
    </div>
  )
}
