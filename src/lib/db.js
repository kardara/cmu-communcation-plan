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
