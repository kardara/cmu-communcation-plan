// One data layer for the whole site. With VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY set it talks to
// Supabase (the database enforces who may do what); without them it runs a demo stored in this browser.
import { createClient } from '@supabase/supabase-js'
import { MINISTRIES, demoSeed } from './demoData.js'

const URL = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const sb = URL && KEY ? createClient(URL, KEY) : null

export const DEMO = !sb

// Primary key of each table
const KEYS = { members: 'email', ministries: 'id' }
const keyOf = (table) => KEYS[table] || 'id'

function check({ data, error }) {
  if (error) throw new Error(error.message)
  return data
}

// ---------- Demo store ----------
const STORE = 'guild-demo-v1'
const SESSION = 'guild-demo-session'

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE))
    if (saved) return saved
  } catch {}
  const seed = demoSeed()
  localStorage.setItem(STORE, JSON.stringify(seed))
  return seed
}
const save = (data) => localStorage.setItem(STORE, JSON.stringify(data))
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()))

export function resetDemo() {
  localStorage.removeItem(STORE)
  load()
}

// ---------- Generic table access (the admin portal) ----------
export async function list(table) {
  if (sb) return check(await sb.from(table).select('*'))
  return load()[table] || []
}

export async function insert(table, row) {
  if (sb) return check(await sb.from(table).insert(row).select().single())
  const data = load()
  const full = { id: newId(), created_at: new Date().toISOString(), ...row }
  data[table] = [...(data[table] || []), full]
  save(data)
  return full
}

export async function update(table, key, patch) {
  const k = keyOf(table)
  if (sb) return check(await sb.from(table).update(patch).eq(k, key).select().single())
  const data = load()
  let out
  data[table] = data[table].map((r) => (r[k] === key ? (out = { ...r, ...patch }) : r))
  save(data)
  return out
}

export async function remove(table, key) {
  const k = keyOf(table)
  if (sb) return check(await sb.from(table).delete().eq(k, key))
  const data = load()
  data[table] = data[table].filter((r) => r[k] !== key)
  save(data)
}

// ---------- Public site ----------
export async function getMinistries() {
  try {
    const rows = sb ? check(await sb.from('ministries').select('*')) : load().ministries
    return [...rows].sort((a, b) => a.sort - b.sort)
  } catch {
    return MINISTRIES
  }
}

export async function getPublicEvents(fromIso) {
  if (sb) {
    return check(await sb.from('events').select('*').eq('public', true).gte('starts_at', fromIso).order('starts_at').limit(12))
  }
  return load().events.filter((e) => e.public && e.starts_at >= fromIso).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
}

export async function getCabinet() {
  if (sb) return check(await sb.from('public_cabinet').select('*').order('sort'))
  const order = Object.fromEntries(MINISTRIES.map((m) => [m.id, m.sort]))
  return load().members.filter((m) => m.public).sort((a, b) => (order[a.ministry_id] ?? 99) - (order[b.ministry_id] ?? 99))
}

export async function getAnswers() {
  if (sb) return check(await sb.from('public_answers').select('*').order('answered_at', { ascending: false }).limit(6))
  return load().suggestions.filter((s) => s.publish && s.status === 'answered' && s.reply)
}

export async function getCurrentIssue() {
  if (sb) {
    return check(await sb.from('magazine_issues').select('*').eq('status', 'published').order('number', { ascending: false }).limit(1))[0] || null
  }
  return load().magazine_issues.filter((i) => i.status === 'published').sort((a, b) => b.number - a.number)[0] || null
}

// Anyone can send a suggestion, signed in or not. No .select(): the public cannot read suggestions back.
export async function sendSuggestion({ name, email, message, ministry_id }) {
  const row = { name, email, message, ministry_id }
  if (sb) return check(await sb.from('suggestions').insert(row))
  await insert('suggestions', { ...row, status: 'new', reply: '', answered_at: null, answered_by: '', publish: false })
}

// ---------- Sign-in ----------
// Returns the members row of whoever is signed in, null when signed out,
// and { email, notMember: true } when signed in with an address that is not on the team.
export async function currentMember() {
  if (!sb) {
    const email = localStorage.getItem(SESSION)
    return email ? load().members.find((m) => m.email === email) || null : null
  }
  const { data } = await sb.auth.getSession()
  const email = data.session?.user?.email?.toLowerCase()
  if (!email) return null
  const rows = check(await sb.from('members').select('*').eq('email', email))
  return rows[0] || { email, notMember: true }
}

export function onAuthChange(cb) {
  if (!sb) return () => {}
  const { data } = sb.auth.onAuthStateChange(() => cb())
  return () => data.subscription.unsubscribe()
}

// Real mode: emails a sign-in link. Demo mode: signs in as that team member straight away.
export async function signIn(email) {
  email = email.trim().toLowerCase()
  if (!sb) {
    if (!load().members.some((m) => m.email === email)) throw new Error('That email is not on the Guild team.')
    localStorage.setItem(SESSION, email)
    return
  }
  check(await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/admin` } }))
}

export async function signOut() {
  if (sb) await sb.auth.signOut()
  localStorage.removeItem(SESSION)
}
