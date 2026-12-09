// Shared survey definitions: answer scales, question types, results maths and the campus survey template.

export const SCALES = {
  satisfaction: ['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied'],
  agreement: ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree'],
  quality: ['Very poor', 'Poor', 'Fair', 'Good', 'Excellent'],
  price: ['Far too expensive', 'Too expensive', 'About right', 'Good value', 'Very good value'],
}
export const SCALE_NAMES = [
  ['satisfaction', 'Satisfaction'],
  ['quality', 'Quality (very poor → excellent)'],
  ['agreement', 'Agreement'],
  ['price', 'Price (too expensive → good value)'],
]
export const NA = 0 // “Doesn’t apply to me” in a rating grid

export const QUESTION_TYPES = [
  ['grid', 'Rating grid (1–5 per item)'],
  ['rating', 'Single rating (1–5)'],
  ['choice', 'One choice'],
  ['multi', 'Several choices'],
  ['short', 'Short answer'],
  ['long', 'Paragraph'],
]

// Rough minutes to answer: a few seconds per rated item, more for written answers
export function minutesToAnswer(survey) {
  let m = 0
  for (const sec of survey.sections || [])
    for (const q of sec.questions || [])
      if (!q.showIf?.q)
        // follow-up questions only some students see
        m +=
          q.type === 'grid' ? (q.rows || []).length * 0.1 : { rating: 0.1, choice: 0.2, multi: 0.3, short: 0.3, long: 0.6 }[q.type] || 0.3
  return Math.max(2, Math.round(m))
}

// A question with showIf { q, in: [...] } only appears when that earlier one-choice answer is one of the listed options
export const isVisible = (question, answers) => !question.showIf?.q || (question.showIf.in || []).includes(answers?.[question.showIf.q])

// A random return code: 16 characters without look-alikes (0/O, 1/I), shown as XXXX-XXXX-XXXX-XXXX
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function newReturnCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => CODE_CHARS[b % 32]).join('')
}
export const formatCode = (c) => (c || '').match(/.{1,4}/g)?.join('-') || ''
export const cleanCode = (c) => (c || '').toUpperCase().replace(/[^A-Z0-9]/g, '')

export const uid = () => crypto.randomUUID().slice(0, 8)

// Every rating item of a survey, as { key, sectionId, sectionTitle, question, label, ministry_id }.
// key is the answers path: `${question.id}` for a single rating, `${question.id}:${row}` for a grid row.
export function ratingItems(survey) {
  const out = []
  for (const s of survey.sections || []) {
    for (const q of s.questions || []) {
      if (q.type === 'rating')
        out.push({
          key: q.id,
          sectionId: s.id,
          sectionTitle: s.title,
          question: q,
          label: q.label,
          ministry_id: q.ministry_id,
        })
      if (q.type === 'grid')
        for (const row of q.rows || [])
          out.push({
            key: `${q.id}:${row}`,
            sectionId: s.id,
            sectionTitle: s.title,
            question: q,
            label: row,
            ministry_id: q.ministry_id,
          })
    }
  }
  return out
}

export const answerAt = (answers, key) => {
  const [qid, row] = key.split(/:(.*)/s)
  const a = answers?.[qid]
  return row === undefined ? a : a?.[row]
}

// Score of one rating item over some responses: average, share satisfied (4–5), counts per value
export function score(responses, key) {
  const counts = [0, 0, 0, 0, 0]
  let na = 0
  for (const r of responses) {
    const v = answerAt(r.answers, key)
    if (v === NA) na++
    else if (v >= 1 && v <= 5) counts[v - 1]++
  }
  const n = counts.reduce((a, b) => a + b, 0)
  const avg = n ? counts.reduce((a, c, i) => a + c * (i + 1), 0) / n : null
  const top = n ? (counts[3] + counts[4]) / n : null
  return { n, na, avg, top, counts }
}

const q = (type, label, extra = {}) => ({
  id: uid(),
  type,
  label,
  help: '',
  required: false,
  ...extra,
})
const section = (title, description, questions) => ({
  id: uid(),
  title,
  description,
  questions,
})

// The CMU-Africa campus life survey: one pass over everything that shapes a student's semester.
export function campusSurveyTemplate(term = '2026–2027') {
  const lost = ['Yes, once', 'Yes, more than once']
  const fridge = q('choice', 'Has your food ever gone missing or been taken from the shared fridge?', {
    ministry_id: 'social',
    options: [...lost, 'No', 'I don’t use the fridge'],
  })
  return {
    title: `CMU-Africa Student Experience Survey ${term}`,
    intro:
      'The Student Guild wants to hear about your whole experience at CMU-Africa: classes, campus, food and the lounge, student life, services and the Guild itself. ' +
      'Answer only what matters to you: every question is optional, you can send your answers at any point and come back later to add more. ' +
      'It is anonymous: no one, not even the Guild, can see who said what. ' +
      'We will share what we heard and what we are doing about it.',
    thank_you:
      'Thank you! Your answers go straight to the Guild cabinet. We will publish a summary of the results and the actions we take, ' +
      'and follow up with the university on the issues you raised.',
    sections: [
      section('About you', 'Optional. Used only to compare groups of at least 5 people, never to identify anyone.', [
        q('choice', 'Your programme', {
          options: ['MS IT', 'MS ECE', 'MS EAI', 'Other'],
          segment: true,
        }),
        q('choice', 'Your year', {
          options: ['First year', 'Second year', 'Other'],
          segment: true,
        }),
        q('choice', 'How do you usually get to campus?', {
          options: ['CMU-Africa shuttle', 'Bus', 'Moto or taxi', 'Own car or motorbike', 'Walk or bicycle', 'Other'],
        }),
      ]),
      section('Classes and teaching', 'Think about this semester’s courses as a whole.', [
        q('grid', 'How satisfied are you with…', {
          scale: 'satisfaction',
          ministry_id: 'academic',
          rows: [
            'Quality of teaching',
            'Relevance of course content to industry and careers',
            'Workload and pace',
            'Support from TAs and office hours',
            'Speed and usefulness of feedback on assignments',
            'Courses taught remotely from Pittsburgh',
            'Course registration and class schedule',
            'Access to software, cloud credits and course tools',
          ],
        }),
        q('long', 'Is there a course, class or academic process we should look into? What is the problem?', {
          help: 'You can name the course. Please describe the issue rather than criticise individuals.',
          ministry_id: 'academic',
        }),
      ]),
      section('Campus, rooms and spaces', 'The building at Kigali Innovation City and getting there.', [
        q('grid', 'How would you rate…', {
          scale: 'quality',
          ministry_id: 'vp',
          rows: [
            'Classrooms (comfort, temperature, projectors, sound)',
            'Labs and equipment',
            'Quiet study spaces',
            'Group work and meeting rooms',
            'Wi-Fi and internet',
            'Printing and IT support',
            'Cleanliness and restrooms',
            'Shuttle service (routes, times, reliability)',
            'Safety and security',
            'Accessibility for students with disabilities',
          ],
        }),
        q('long', 'Which room, space or facility needs attention, and what is wrong with it?', {
          help: 'Be specific, e.g. the room number, the time of day, what happens.',
          ministry_id: 'vp',
        }),
      ]),
      section('Food, the lounge and the kitchen', 'Lunch, buffets, the vending machine, the student lounge and the shared fridge.', [
        q('choice', 'How often do you buy food on campus (lunch, vending machine, café)?', {
          ministry_id: 'social',
          options: ['Every day', 'A few times a week', 'Rarely', 'Never: I bring my own food'],
        }),
        q('grid', 'How would you rate the quality of…', {
          scale: 'quality',
          ministry_id: 'social',
          rows: [
            'Lunch (taste, freshness, portions)',
            'Variety of lunch options (vegetarian, halal, other diets)',
            'Buffets at events',
            'Vending machine food and drinks',
            'Coffee, tea and drinks',
          ],
        }),
        q('grid', 'How do you find the prices of…', {
          scale: 'price',
          ministry_id: 'social',
          rows: ['Lunch', 'Buffets at events', 'Vending machine items', 'Coffee, tea and drinks'],
        }),
        q('grid', 'How would you rate the student lounge and kitchen?', {
          scale: 'quality',
          ministry_id: 'social',
          rows: [
            'Lounge comfort and seating',
            'Lounge cleanliness',
            'Microwaves (number and condition)',
            'Space in the shared fridge',
            'Fridge cleanliness',
          ],
        }),
        fridge,
        q('long', 'What kind of food was it?', {
          help: 'e.g. a packed lunch, leftovers, drinks, fruit.',
          ministry_id: 'social',
          showIf: { q: fridge.id, in: lost },
        }),
        q('choice', 'When did it last happen?', {
          ministry_id: 'social',
          options: ['This week', 'This month', 'Earlier this semester', 'Last semester or before'],
          showIf: { q: fridge.id, in: lost },
        }),
        q('choice', 'How long had your food been in the fridge when it went missing?', {
          ministry_id: 'social',
          options: ['Less than 2 hours', 'A few hours (same day)', 'Overnight', 'More than a day'],
          showIf: { q: fridge.id, in: lost },
        }),
        q('choice', 'Was your food labelled with your name?', {
          ministry_id: 'social',
          options: ['Yes', 'No'],
          showIf: { q: fridge.id, in: lost },
        }),
        q('long', 'Anything else about what happened?', {
          ministry_id: 'social',
          showIf: { q: fridge.id, in: lost },
        }),
        q('multi', 'What would help most? Choose up to 3.', {
          max: 3,
          ministry_id: 'social',
          options: [
            'Cheaper lunch options',
            'More variety at lunch',
            'Healthier vending machine options',
            'Clear fridge rules and a weekly clean-out',
            'Name labels and dated containers',
            'Personal or lockable fridge space',
            'More fridge space',
            'More microwaves',
            'A more comfortable lounge',
          ],
        }),
        q('long', 'What do you suggest for food, lunch, the vending machine or the lounge?', { ministry_id: 'social' }),
      ]),
      section('Student life and wellbeing', 'Events, clubs, sports and how you are doing.', [
        q('grid', 'How satisfied are you with…', {
          scale: 'satisfaction',
          ministry_id: 'social',
          rows: [
            'Guild events and activities',
            'Clubs and student organisations',
            'Sports and fitness opportunities',
            'Feeling part of the CMU-Africa community',
            'Wellness and counselling services',
            'Inclusion of international students',
            'Balance between studies and personal life',
          ],
        }),
        q('multi', 'What would you like more of? Choose up to 3.', {
          max: 3,
          ministry_id: 'social',
          options: [
            'Social and cultural nights',
            'Sports tournaments',
            'Trips outside Kigali',
            'Career and industry events',
            'Hackathons and tech workshops',
            'Wellness and mental health sessions',
            'Community service',
            'Talks with alumni',
            'Game and movie nights',
          ],
        }),
        q('long', 'What would make student life better for you?', {
          ministry_id: 'social',
        }),
      ]),
      section('Services and support', 'The university offices and processes you deal with.', [
        q('grid', 'How satisfied are you with…', {
          scale: 'satisfaction',
          ministry_id: 'president',
          rows: [
            'Student Services office',
            'Career services and internship or practicum support',
            'Financial aid, scholarship and stipend processes',
            'Health insurance and medical support',
            'Visa and residence permit support',
            'Help finding housing',
            'Communication from the university',
          ],
        }),
        q('long', 'Which service or process should be improved, and how?', {
          ministry_id: 'president',
        }),
      ]),
      section('The Student Guild', 'Be honest: this is how we get better.', [
        q('grid', 'How much do you agree?', {
          scale: 'agreement',
          ministry_id: 'comms',
          rows: [
            'The Guild represents my interests',
            'I know who to contact in the Guild for a problem',
            'The Guild keeps me informed (WhatsApp, emails, Monday update)',
            'The Guild follows up on the issues students raise',
          ],
        }),
        q('long', 'What should the Guild do differently?', {
          ministry_id: 'comms',
        }),
      ]),
      section('Priorities', 'Help us decide where to start.', [
        q('multi', 'Which areas should the Guild focus on this semester? Choose up to 3.', {
          max: 3,
          options: [
            'Teaching and courses',
            'Workload',
            'Classrooms and study spaces',
            'Wi-Fi and IT',
            'Food, lunch and the lounge',
            'Shuttle and transport',
            'Events and social life',
            'Sports',
            'Wellbeing and mental health',
            'Careers and internships',
            'Financial matters',
            'Support for international students',
            'Communication',
          ],
        }),
        q('long', 'If the Guild could fix one thing this semester, what should it be?'),
        q('long', 'Anything else you want to tell us?'),
      ]),
    ],
  }
}

// The template's sections, for adding one to an existing survey (Edit → Add a section from the template)
export const templateSections = (term) => campusSurveyTemplate(term).sections

export function blankSurvey() {
  return {
    title: 'New survey',
    intro: '',
    thank_you: 'Thank you! Your answers go straight to the Guild.',
    sections: [section('Section 1', '', [q('long', 'Your question')])],
  }
}
