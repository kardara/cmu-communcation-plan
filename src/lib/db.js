// One data layer for the whole site, backed by Supabase. The database enforces who may do what.
import { createClient } from '@supabase/supabase-js'

const URL = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
if (!URL || !KEY) throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see .env.example).')
const sb = createClient(URL, KEY)

// Primary key of each table
const KEYS = { members: 'email', ministries: 'id' }
const keyOf = (table) => KEYS[table] || 'id'

function check({ data, error }) {
  if (error) throw new Error(error.message)
  return data
}

// ---------- Generic table access (the admin portal) ----------
export async function list(table) {
  return check(await sb.from(table).select('*'))
}

export async function insert(table, row) {
  return check(await sb.from(table).insert(row).select().single())
}

export async function update(table, key, patch) {
  return check(await sb.from(table).update(patch).eq(keyOf(table), key).select().single())
}

export async function remove(table, key) {
  return check(await sb.from(table).delete().eq(keyOf(table), key))
}

// ---------- Public site ----------
export async function getMinistries() {
  return check(await sb.from('ministries').select('*').order('sort'))
}

export async function getPublicEvents(fromIso) {
  return check(await sb.from('events').select('*').eq('public', true).gte('starts_at', fromIso).order('starts_at').limit(12))
}

export async function getCabinet() {
  return check(await sb.from('public_cabinet').select('*').order('sort'))
}

export async function getAnswers() {
  return check(await sb.from('public_answers').select('*').order('answered_at', { ascending: false }).limit(6))
}

export async function getCurrentIssue() {
  const rows = check(await sb.from('magazine_issues').select('*').eq('status', 'published').order('number', { ascending: false }).limit(1))
  return rows[0] || null
}

// Anyone can send a suggestion, signed in or not. No .select(): the public cannot read suggestions back.
export async function sendSuggestion({ name, email, message, ministry_id }) {
  return check(await sb.from('suggestions').insert({ name, email, message, ministry_id }))
}

// ---------- Sign-in ----------
// Returns the members row of whoever is signed in, null when signed out,
// and { email, notMember: true } when signed in with an address that is not on the team.
export async function currentMember() {
  const { data } = await sb.auth.getSession()
  const email = data.session?.user?.email?.toLowerCase()
  if (!email) return null
  const rows = check(await sb.from('members').select('*').eq('email', email))
  return rows[0] || { email, notMember: true }
}

export function onAuthChange(cb) {
  const { data } = sb.auth.onAuthStateChange(() => cb())
  return () => data.subscription.unsubscribe()
}

// Emails a sign-in link that brings the person back to the portal
export async function signIn(email) {
  email = email.trim().toLowerCase()
  check(await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/admin` } }))
}

export async function signOut() {
  await sb.auth.signOut()
}

// ---------- Events hub ----------
// Rows of a table where column = value (the portal's per-event views)
export async function listWhere(table, column, value) {
  return check(await sb.from(table).select('*').eq(column, value))
}

// The check-in code for an event (only the team can read it)
export async function getCheckinCode(eventId) {
  const rows = check(await sb.from('event_checkin').select('code').eq('event_id', eventId))
  return rows[0]?.code || ''
}

export async function newCheckinCode(eventId) {
  const code = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
  check(await sb.from('event_checkin').update({ code }).eq('event_id', eventId))
  return code
}

// Public event pages
export async function getEventBySlug(slug) {
  return check(await sb.rpc('public_event', { p_slug: slug }))
}

export async function registerForEvent(slug, { email, name, program, answers }) {
  return check(
    await sb.rpc('register_for_event', { p_slug: slug, p_email: email, p_name: name, p_program: program, p_answers: answers })
  )
}

export async function checkInToEvent(slug, code, { email, name }) {
  return check(await sb.rpc('check_in', { p_slug: slug, p_code: code, p_email: email, p_name: name }))
}

export async function sendFeedback(slug, { email, rating, would_return, liked, improve }) {
  return check(
    await sb.rpc('submit_feedback', {
      p_slug: slug,
      p_email: email,
      p_rating: rating,
      p_return: would_return,
      p_liked: liked,
      p_improve: improve,
    })
  )
}
