import React, { Suspense, lazy } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import EventPage, { parseEventPath } from './EventPage.jsx'
import SurveyPage, { parseSurveyPath } from './SurveyPage.jsx'
import './index.css'

// /admin is the Guild portal (loaded only when needed), /e/<event> are event pages, /s/<survey> surveys,
// everything else is the public site
const Admin = lazy(() => import('./admin/Admin.jsx'))
const path = location.pathname.replace(/\/+$/, '')
const event = parseEventPath(path)
const survey = parseSurveyPath(path)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {path === '/admin' ? (
      <Suspense fallback={null}>
        <Admin />
      </Suspense>
    ) : event ? (
      <EventPage {...event} />
    ) : survey ? (
      <SurveyPage {...survey} />
    ) : (
      <App />
    )}
  </React.StrictMode>
)
