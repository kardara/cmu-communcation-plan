// Sample data for demo mode (no Supabase connected). Lives only in this browser.
import { addDays, mondayOf, nextUpdateMonday, ymd } from './dates.js'

const at = (dateStr, time) => new Date(`${dateStr}T${time}:00+02:00`).toISOString()
const hoursAgo = (h) => new Date(Date.now() - h * 3600000).toISOString()

export const MINISTRIES = [
  { id: 'president', name: 'Guild President', handles: 'The Guild’s overall direction and the administration', sort: 0 },
  { id: 'academic', name: 'Academic Affairs & Research', handles: 'Courses, research and academic concerns', sort: 1 },
  { id: 'social', name: 'Social Affairs', handles: 'Events, clubs and campus life', sort: 2 },
  { id: 'finance', name: 'Finance', handles: 'Funding for student initiatives', sort: 3 },
  { id: 'sports', name: 'Sports & Wellness', handles: 'Wellbeing, sports and safety', sort: 4 },
  { id: 'intl', name: 'International Affairs', handles: 'Exchanges and international opportunities', sort: 5 },
  { id: 'comms', name: 'Communications', handles: 'Announcements, the magazine and getting featured', sort: 6 },
]

export function demoSeed() {
  const today = ymd()
  const monday = nextUpdateMonday()
  const thisMonday = mondayOf(today)
  const member = (email, full_name, title, ministry_id, role) => ({
    email, full_name, title, ministry_id, role, bio: '', photo_url: '', public: true, created_at: hoursAgo(500),
  })
  let n = 0
  const id = () => `demo-${++n}`

  return {
    ministries: MINISTRIES,
    members: [
      { ...member('abdoulaz@andrew.cmu.edu', 'Abdoulaye Zakaria Djerou', 'Communications Minister', 'comms', 'admin'),
        bio: 'Making sure every student hears about every event, talk and opportunity, on time.', photo_url: '/candidate.jpg' },
      member('president@andrew.cmu.edu', 'Guild President (sample)', 'Guild President', 'president', 'admin'),
      member('academic@andrew.cmu.edu', 'Academic Minister (sample)', 'Minister of Academic Affairs & Research', 'academic', 'minister'),
      member('social@andrew.cmu.edu', 'Social Minister (sample)', 'Minister of Social Affairs', 'social', 'minister'),
      member('finance@andrew.cmu.edu', 'Finance Minister (sample)', 'Minister of Finance', 'finance', 'minister'),
      member('sports@andrew.cmu.edu', 'Sports Minister (sample)', 'Minister of Sports & Wellness', 'sports', 'minister'),
      member('intl@andrew.cmu.edu', 'International Minister (sample)', 'Minister of International Affairs', 'intl', 'minister'),
      member('writer@andrew.cmu.edu', 'Comms Volunteer (sample)', 'Writer, The Plaid Monthly', 'comms', 'comms'),
    ],
    submissions: [
      { id: id(), created_at: hoursAgo(30), created_by: 'social@andrew.cmu.edu', ministry_id: 'social', category: 'event',
        title: 'Culture Night 2026', details: 'Food, music and performances from every country on campus. Sign-ups for performers open now.',
        happens_on: addDays(monday, 4), link: '', week_of: monday, status: 'approved', comms_note: '' },
      { id: id(), created_at: hoursAgo(20), created_by: 'academic@andrew.cmu.edu', ministry_id: 'academic', category: 'deadline',
        title: 'Course feedback survey closes', details: 'Five minutes, anonymous, and it shapes next semester’s courses.',
        happens_on: addDays(monday, 2), link: '', week_of: monday, status: 'pending', comms_note: '' },
      { id: id(), created_at: hoursAgo(8), created_by: 'intl@andrew.cmu.edu', ministry_id: 'intl', category: 'opportunity',
        title: 'Pittsburgh exchange info session', details: 'Hear from students who spent a semester in Pittsburgh.',
        happens_on: addDays(monday, 1), link: '', week_of: monday, status: 'pending', comms_note: '' },
      { id: id(), created_at: hoursAgo(4), created_by: 'finance@andrew.cmu.edu', ministry_id: 'finance', category: 'decision',
        title: 'Club funding round 2 approved', details: 'Eight clubs received funding for next term. Details sent to club leads.',
        happens_on: null, link: '', week_of: monday, status: 'pending', comms_note: '' },
      { id: id(), created_at: hoursAgo(200), created_by: 'sports@andrew.cmu.edu', ministry_id: 'sports', category: 'event',
        title: 'Saturday football', details: 'Every Saturday, 8 AM.', happens_on: addDays(thisMonday, 5), link: '',
        week_of: thisMonday, status: 'published', comms_note: '' },
    ],
    suggestions: [
      { id: id(), created_at: hoursAgo(60), name: '', email: '', ministry_id: 'academic', status: 'new', reply: '',
        message: 'Could we get the exam schedule earlier in the semester? It is hard to plan travel.', answered_at: null, answered_by: '', publish: false },
      { id: id(), created_at: hoursAgo(26), name: 'Amina', email: '', ministry_id: 'social', status: 'in_progress', reply: '',
        message: 'More events on weekends, please. Weekdays are full with classes.', answered_at: null, answered_by: '', publish: false },
      { id: id(), created_at: hoursAgo(3), name: '', email: '', ministry_id: 'comms', status: 'new', reply: '',
        message: 'Please post the weekly update on WhatsApp too, not only Instagram.', answered_at: null, answered_by: '', publish: false },
      { id: id(), created_at: hoursAgo(300), name: '', email: '', ministry_id: 'sports', status: 'answered',
        message: 'Is there a gym schedule for evenings?',
        reply: 'Yes: the gym is open until 9 PM on weekdays. The full schedule is now in the Student Guide.',
        answered_at: hoursAgo(280), answered_by: 'sports@andrew.cmu.edu', publish: true },
    ],
    spotlights: [
      { id: id(), created_at: hoursAgo(90), kind: 'student', full_name: 'Sample Student A', email: '', program: 'MSIT', class_year: '2027',
        country: 'Kenya', bio: 'Loves photography and data science.', project: '', photo_url: '', status: 'awaiting_approval',
        publish_on: addDays(thisMonday, 5), notes: 'Draft sent Thursday.' },
      { id: id(), created_at: hoursAgo(70), kind: 'project', full_name: 'Sample Student B', email: '', program: 'MS ECE', class_year: '2026',
        country: 'Nigeria', bio: '', project: 'A low-cost soil sensor for farmers.', photo_url: '', status: 'scheduled',
        publish_on: addDays(thisMonday, 6), notes: 'Recording booked.' },
      { id: id(), created_at: hoursAgo(40), kind: 'student', full_name: 'Sample Student C', email: '', program: 'MS EAI', class_year: '2027',
        country: 'Rwanda', bio: 'Runs the chess club.', project: '', photo_url: '', status: 'candidate', publish_on: null, notes: '' },
    ],
    magazine_issues: [
      { id: 'issue-1', number: 1, title: 'Meet your Guild', month: `${today.slice(0, 7)}-01`, status: 'editing', pdf_url: '', created_at: hoursAgo(300) },
    ],
    magazine_stories: [
      { id: id(), issue_id: 'issue-1', section: 'Cover story', title: 'Meet your Guild: seven ministers, one promise', author: 'Comms team', owner: 'abdoulaz@andrew.cmu.edu', stage: 'writing', notes: '', created_at: hoursAgo(200) },
      { id: id(), issue_id: 'issue-1', section: 'Student of the Month', title: 'Student of the Month', author: '', owner: 'writer@andrew.cmu.edu', stage: 'pitch', notes: 'Pick from the weekly spotlights.', created_at: hoursAgo(150) },
      { id: id(), issue_id: 'issue-1', section: 'Clubs & events', title: 'Culture Night in photos', author: 'Photography club', owner: '', stage: 'pitch', notes: '', created_at: hoursAgo(100) },
    ],
    events: [
      { id: id(), created_at: hoursAgo(100), created_by: 'social@andrew.cmu.edu', ministry_id: 'social', title: 'Culture Night 2026',
        starts_at: at(addDays(monday, 4), '18:00'), ends_at: at(addDays(monday, 4), '21:00'), location: 'Main atrium',
        description: 'Food, music and performances from every country on campus.', link: '', public: true },
      { id: id(), created_at: hoursAgo(100), created_by: 'intl@andrew.cmu.edu', ministry_id: 'intl', title: 'Pittsburgh exchange info session',
        starts_at: at(addDays(monday, 1), '13:00'), ends_at: null, location: 'Room B201', description: '', link: '', public: true },
      { id: id(), created_at: hoursAgo(100), created_by: 'abdoulaz@andrew.cmu.edu', ministry_id: 'president', title: 'Guild cabinet meeting',
        starts_at: at(addDays(today, 2), '17:30'), ends_at: null, location: 'Guild office', description: 'Ministers only.', link: '', public: false },
      { id: id(), created_at: hoursAgo(100), created_by: 'sports@andrew.cmu.edu', ministry_id: 'sports', title: 'Saturday football',
        starts_at: at(addDays(thisMonday, 5), '08:00'), ends_at: null, location: 'Sports field', description: '', link: '', public: true },
    ],
  }
}
