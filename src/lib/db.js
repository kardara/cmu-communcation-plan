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
  return check(await sb.from('public_cabinet').select('*').order('sort').order('full_name'))
}

// The Guild's own details (name, term, contact, group photo), edited in /admin → Guild
export async function getGuild() {
  return check(await sb.from('guild_settings').select('*').eq('id', 1).maybeSingle())
}

export async function saveGuild(patch) {
  return check(await sb.from('guild_settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', 1).select().single())
}

// Shrinks a photo in the browser (long side at most `max` px, JPEG), uploads it to the public
// "guild" bucket and returns its public link.
export async function uploadImage(file, folder = 'misc', max = 1600) {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file (JPEG, PNG or WebP).')
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.86))
  const path = `${folder}/${crypto.randomUUID()}.jpg`
  check(await sb.storage.from('guild').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }))
  return sb.storage.from('guild').getPublicUrl(path).data.publicUrl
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

// Supabase's sign-in errors, in plain words
function authError(error) {
  const m = error.message || ''
  const wait = m.match(/after (\d+) seconds?/)
  if (wait) return new Error(`A link was just sent. You can ask for another in ${wait[1]} seconds.`)
  if (error.status === 429 || /rate limit/i.test(m))
    return new Error('Too many sign-in emails were sent in the last hour. Use “Continue with Google” if you can, or try again later.')
  if (/provider is not enabled/i.test(m)) return new Error('Google sign-in is not switched on yet. Use the email link for now.')
  return new Error(m)
}

// Emails a sign-in link that brings the person back to the portal
export async function signIn(email) {
  email = email.trim().toLowerCase()
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/admin` } })
  if (error) throw authError(error)
}

// Andrew accounts are Google accounts: signing in with Google sends no email, so it has no email limit.
export async function signInWithGoogle() {
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${location.origin}/admin`, queryParams: { hd: 'andrew.cmu.edu', prompt: 'select_account' } },
  })
  if (error) throw authError(error)
}

// Which sign-in methods are switched on in Supabase (Authentication → Providers)
export async function authProviders() {
  try {
    const r = await fetch(`${URL}/auth/v1/settings`, { headers: { apikey: KEY } })
    return (await r.json()).external || {}
  } catch {
    return {}
  }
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

// ---------- Surveys ----------
// A survey as students see it (open or closed). Team members can also preview drafts.
export async function getSurveyBySlug(slug) {
  const pub = check(await sb.rpc('public_survey', { p_slug: slug }))
  if (pub) return pub
  const { data } = await sb.from('surveys').select('*').eq('slug', slug).maybeSingle()
  return data ? { ...data, preview: true } : null
}

// Sends answers. With the student's return code, later sends replace their earlier answers.
export async function submitSurvey(slug, email, answers, token) {
  return check(await sb.rpc('submit_survey', { p_slug: slug, p_email: email || '', p_answers: answers, p_token: token }))
}

// The answers saved under a return code (continuing on another device), or null
export async function getMySurveyAnswers(slug, token) {
  return check(await sb.rpc('my_survey_answers', { p_slug: slug, p_token: token }))
}
