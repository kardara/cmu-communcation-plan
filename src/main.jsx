import React, { Suspense, lazy } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import EventPage, { parseEventPath } from './EventPage.jsx'
import './index.css'

// /admin is the Guild portal (loaded only when needed), /e/<event> are event pages,
// everything else is the public site
const Admin = lazy(() => import('./admin/Admin.jsx'))
const path = location.pathname.replace(/\/+$/, '')
const event = parseEventPath(path)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {path === '/admin' ? (
      <Suspense fallback={null}>
        <Admin />
      </Suspense>
    ) : event ? (
      <EventPage {...event} />
    ) : (
      <App />
    )}
  </React.StrictMode>
)
