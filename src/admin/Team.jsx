import { useState } from 'react'
import { insert, remove, update } from '../lib/db.js'
import { Avatar, Loading, Modal, Pill, RecordForm, useTable } from './ui.jsx'

const ROLES = [
  ['minister', 'Minister: own ministry’s items, suggestions and events'],
  ['comms', 'Comms team: Monday update, spotlights, magazine'],
  ['admin', 'Admin: everything, including this team list'],
]

export default function Team({ ctx }) {
  const { me, isAdmin, ministries, mName, reloadMinistries } = ctx
  const [rows, reload, error] = useTable('members')
  const [editing, setEditing] = useState(null) // { type: 'member' | 'ministry', row }

  if (!rows) return <Loading error={error} />

  const order = Object.fromEntries(ministries.map((m) => [m.id, m.sort]))
  const sorted = [...rows].sort((a, b) => (order[a.ministry_id] ?? 99) - (order[b.ministry_id] ?? 99) || a.full_name.localeCompare(b.full_name))
  const editingSelf = editing?.type === 'member' && editing.row.email === me.email && !isAdmin

  const memberFields = [
    { k: 'full_name', label: 'Full name', required: true },
    { k: 'email', label: 'Andrew email (used to sign in)', type: 'email', required: true, disabled: !!editing?.row?.created_at },
    { k: 'title', label: 'Title', hint: ' (e.g. Minister of Finance)' },
    ...(editingSelf
      ? []
      : [
          { k: 'ministry_id', label: 'Ministry', type: 'select', required: true, options: ministries.map((m) => [m.id, m.name]) },
          { k: 'role', label: 'Access', type: 'select', required: true, options: ROLES, wide: true },
        ]),
    { k: 'bio', label: 'Short bio (public)', type: 'textarea', rows: 2 },
    { k: 'photo_url', label: 'Photo link', type: 'url', wide: true },
    { k: 'public', label: 'Show in “Your Guild” on the public site', type: 'checkbox' },
  ]
  const ministryFields = [
    { k: 'name', label: 'Name', required: true, wide: true },
    { k: 'handles', label: 'Who handles what: the line students see', wide: true },
    { k: 'sort', label: 'Order', type: 'number' },
  ]

  const save = async (v) => {
    if (editing.type === 'ministry') {
      const { id, ...row } = v
      await update('ministries', id, row)
      reloadMinistries()
    } else if (editing.row.created_at) {
      const { email, created_at, ...row } = v
      await update('members', email, editingSelf ? { full_name: row.full_name, title: row.title, bio: row.bio, photo_url: row.photo_url, public: row.public } : row)
    } else {
      await insert('members', { ...v, email: v.email.trim().toLowerCase() })
    }
    setEditing(null)
    reload()
  }

  return (
    <div className="page">
      <div className="toolbar">
        <span className="muted">
          {isAdmin
            ? 'Add each minister with their Andrew email. They sign in with a link sent to that address.'
            : 'The Guild team. Ask an admin to change access.'}
        </span>
        <span className="grow" />
        {!isAdmin && (
          <button type="button" className="a-btn" onClick={() => setEditing({ type: 'member', row: me })}>
            Edit my profile
          </button>
        )}
        {isAdmin && (
          <button
            type="button"
            className="a-btn primary"
            onClick={() => setEditing({ type: 'member', row: { role: 'minister', public: true, ministry_id: 'comms' } })}
          >
            + Add a member
          </button>
        )}
      </div>

      <section className="card">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Ministry</th>
              <th>Email</th>
              <th>Access</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((m) => (
              <tr key={m.email} onClick={isAdmin ? () => setEditing({ type: 'member', row: m }) : undefined} className={isAdmin ? '' : 'static'}>
                <td>
                  <div className="a-person">
                    <Avatar member={m} />
                    <div>
                      <strong>{m.full_name}</strong>
                      <div className="muted">{m.title}</div>
                    </div>
                  </div>
                </td>
                <td>{mName(m.ministry_id)}</td>
                <td>
                  <a href={`mailto:${m.email}`} onClick={(e) => e.stopPropagation()}>
                    {m.email}
                  </a>
                </td>
                <td>
                  <Pill tone={m.role === 'admin' ? 'red' : m.role === 'comms' ? 'blue' : 'grey'}>{m.role}</Pill>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card">
        <h2>Ministries · “who handles what”</h2>
        <ul className="dir-admin">
          {ministries.map((m) => (
            <li key={m.id}>
              <strong>{m.name}</strong>
              <span className="muted">{m.handles}</span>
              {isAdmin && (
                <button type="button" className="a-btn small" onClick={() => setEditing({ type: 'ministry', row: m })}>
                  Edit
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {editing && (
        <Modal title={editing.type === 'ministry' ? 'Ministry' : editing.row.full_name || 'Add a member'} onClose={() => setEditing(null)}>
          <RecordForm
            fields={editing.type === 'ministry' ? ministryFields : memberFields}
            initial={editing.row}
            onSave={save}
            onCancel={() => setEditing(null)}
            onDelete={
              isAdmin && editing.type === 'member' && editing.row.created_at && editing.row.email !== me.email
                ? async () => {
                    await remove('members', editing.row.email)
                    setEditing(null)
                    reload()
                  }
                : null
            }
          />
        </Modal>
      )}
    </div>
  )
}
