// Date helpers. The Guild runs on Kigali time (UTC+2, no daylight saving).
const TZ = 'Africa/Kigali'

// 'YYYY-MM-DD' for a moment, in Kigali
export function ymd(d = new Date()) {
  return new Date(d).toLocaleDateString('en-CA', { timeZone: TZ })
}

export function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// Monday of the week that contains dateStr
export function mondayOf(dateStr) {
  const day = new Date(`${dateStr}T12:00:00Z`).getUTCDay() // 0 = Sunday
  return addDays(dateStr, -((day + 6) % 7))
}

// The Monday update a submission made now goes into: items in by Friday 5 PM make next Monday,
// later ones roll to the Monday after.
export function nextUpdateMonday(now = new Date()) {
  const today = ymd(now)
  const next = addDays(mondayOf(today), 7)
  return now > updateDeadline(next) ? addDays(next, 7) : next
}

// Friday 5 PM (Kigali) before a given Monday
export function updateDeadline(monday) {
  return new Date(`${addDays(monday, -3)}T17:00:00+02:00`)
}

export function fmtDate(dateStr, opts = { weekday: 'short', day: 'numeric', month: 'short' }) {
  if (!dateStr) return ''
  const d = dateStr.length === 10 ? new Date(`${dateStr}T12:00:00+02:00`) : new Date(dateStr)
  return d.toLocaleDateString('en-GB', { timeZone: TZ, ...opts })
}

export function fmtTime(iso) {
  return new Date(iso).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
}

// "3 h ago", "2 d ago"
export function ago(iso, now = new Date()) {
  const h = Math.floor((now - new Date(iso)) / 3600000)
  if (h < 1) return 'just now'
  if (h < 48) return `${h} h ago`
  return `${Math.floor(h / 24)} d ago`
}

// Hours left on the 48-hour reply promise (negative when late)
export function replyHoursLeft(iso, now = new Date()) {
  return Math.round((new Date(iso).getTime() + 48 * 3600000 - now) / 3600000)
}

// 'YYYY-MM-DDTHH:mm' (for <input type="datetime-local">) in Kigali, and back
export function toLocalInput(iso) {
  if (!iso) return ''
  return new Date(new Date(iso).getTime() + 2 * 3600000).toISOString().slice(0, 16)
}
export function fromLocalInput(value) {
  return value ? new Date(`${value}:00+02:00`).toISOString() : null
}
