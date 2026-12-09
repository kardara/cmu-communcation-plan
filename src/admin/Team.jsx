// Guild: the Guild's public profile, the cabinet and team (with photos) and the ministries
import { useEffect, useState } from "react";
import { GUILD } from "../config.js";
import { getGuild, insert, remove, saveGuild, update } from "../lib/db.js";
import { Avatar, Loading, Modal, Pill, RecordForm, useTable } from "./ui.jsx";

const ROLES = [
  ["minister", "Minister: own ministry’s items, suggestions and events"],
  ["comms", "Comms team: Monday update, spotlights, magazine, Guild profile"],
  ["admin", "Admin: everything, including this team list"],
];

const PROFILE_FIELDS = [
  "full_name",
  "title",
  "program",
  "words",
  "bio",
  "photo_url",
  "public",
];

function GuildProfile({ canEdit }) {
  const [g, setG] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    getGuild()
      .then((row) =>
        setG(
          row || {
            ...GUILD,
            photo_url: GUILD.photo,
            photo_caption: GUILD.photoCaption,
            missing: true,
          },
        ),
      )
      .catch((e) => setError(e.message));
  }, []);

  if (!g) return <Loading error={error} />;

  return (
    <section className="card">
      <div className="flex flex-wrap items-start gap-6">
        <img
          src={g.photo_url}
          alt=""
          className="aspect-[3/2] w-full max-w-64 rounded-lg border border-neutral-200 object-cover"
        />
        <div className="grid min-w-60 flex-1 gap-1">
          <p className="eyebrow">Guild profile</p>
          <h2 className="mb-0! font-display text-2xl! font-semibold!">
            {g.name}
          </h2>
          <p className="muted">
            Term {g.term} · <a href={`mailto:${g.email}`}>{g.email}</a>
          </p>
          <p className="mt-2 text-sm text-neutral-600">
            Group photo caption: “{g.photo_caption}”
          </p>
          {g.missing && (
            <p className="note mt-3">
              Run supabase/migrations/002_guild_profile.sql in Supabase to make
              this editable.
            </p>
          )}
        </div>
        {canEdit && !g.missing && (
          <button
            type="button"
            className="a-btn primary"
            onClick={() => setEditing(true)}
          >
            Edit Guild profile
          </button>
        )}
      </div>

      {editing && (
        <Modal title="Guild profile" onClose={() => setEditing(false)}>
          <RecordForm
            fields={[
              { k: "name", label: "Name", required: true, wide: true },
              {
                k: "term",
                label: "Term",
                required: true,
                hint: " (e.g. 2026–2027)",
              },
              {
                k: "email",
                label: "Contact email",
                type: "email",
                required: true,
              },
              {
                k: "photo_url",
                label: "Group photo (home page)",
                type: "image",
                folder: "guild",
                shape: "wide",
              },
              { k: "photo_caption", label: "Photo caption", wide: true },
            ]}
            initial={g}
            onSave={async ({ name, term, email, photo_url, photo_caption }) => {
              setG(
                await saveGuild({
                  name,
                  term,
                  email,
                  photo_url,
                  photo_caption,
                }),
              );
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        </Modal>
      )}
    </section>
  );
}

export default function Team({ ctx }) {
  const { me, isAdmin, isComms, ministries, mName, reloadMinistries } = ctx;
  const [rows, reload, error] = useTable("members");
  const [editing, setEditing] = useState(null); // { type: 'member' | 'ministry', row }

  if (!rows) return <Loading error={error} />;

  const order = Object.fromEntries(ministries.map((m) => [m.id, m.sort]));
  const rank = (m) => m.sort ?? order[m.ministry_id] ?? 99;
  const sorted = [...rows].sort(
    (a, b) => rank(a) - rank(b) || a.full_name.localeCompare(b.full_name),
  );
  const editingSelf =
    editing?.type === "member" && editing.row.email === me.email && !isAdmin;

  const memberFields = [
    {
      k: "photo_url",
      label: "Photo (public site)",
      type: "image",
      folder: "people",
    },
    { k: "full_name", label: "Full name", required: true },
    {
      k: "email",
      label: "Andrew email (used to sign in)",
      type: "email",
      required: true,
      disabled: !!editing?.row?.created_at,
    },
    { k: "title", label: "Title", hint: " (e.g. Minister of Finance)" },
    { k: "program", label: "Programme", hint: " (e.g. MS IT ’28)" },
    ...(editingSelf
      ? []
      : [
          {
            k: "ministry_id",
            label: "Ministry",
            type: "select",
            required: true,
            options: ministries.map((m) => [m.id, m.name]),
          },
          {
            k: "role",
            label: "Portal access",
            type: "select",
            required: true,
            options: ROLES,
          },
          {
            k: "sort",
            label: "Order on the site",
            type: "number",
            hint: " (empty: by ministry)",
          },
        ]),
    {
      k: "words",
      label: "Three words",
      hint: " (shown when there is no bio)",
      wide: true,
    },
    { k: "bio", label: "Short bio (public)", type: "textarea", rows: 3 },
    {
      k: "public",
      label: "Show in “The cabinet” on the public site",
      type: "checkbox",
    },
  ];
  const ministryFields = [
    { k: "name", label: "Name", required: true, wide: true },
    {
      k: "handles",
      label: "Who handles what: the line students see",
      wide: true,
    },
    { k: "sort", label: "Order", type: "number" },
  ];

  const save = async (v) => {
    if (editing.type === "ministry") {
      const { id, ...row } = v;
      await update("ministries", id, row);
      reloadMinistries();
    } else if (editing.row.created_at) {
      const { email, created_at, ...row } = v;
      if (!row.sort) row.sort = null;
      await update(
        "members",
        email,
        editingSelf
          ? Object.fromEntries(PROFILE_FIELDS.map((k) => [k, row[k]]))
          : row,
      );
    } else {
      await insert("members", {
        ...v,
        email: v.email.trim().toLowerCase(),
        sort: v.sort || null,
      });
    }
    setEditing(null);
    reload();
  };

  return (
    <div className="page">
      <GuildProfile canEdit={isComms} />

      <div className="toolbar">
        <span className="muted">
          {isAdmin
            ? "Click someone to edit their profile, photo or access. Changes show on the public site straight away."
            : "The Guild team. Click your own row to edit your profile and photo; ask an admin to change access."}
        </span>
        <span className="grow" />
        {isAdmin && (
          <button
            type="button"
            className="a-btn primary"
            onClick={() =>
              setEditing({
                type: "member",
                row: { role: "minister", public: true, ministry_id: "comms" },
              })
            }
          >
            + Add a member
          </button>
        )}
      </div>

      <section className="card">
        <h2>Cabinet and team</h2>
        <div className="overflow-x-auto">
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
              {sorted.map((m) => {
                const click =
                  isAdmin || m.email === me.email
                    ? () => setEditing({ type: "member", row: m })
                    : undefined;
                return (
                  <tr
                    key={m.email}
                    onClick={click}
                    className={click ? "" : "static"}
                  >
                    <td>
                      <div className="a-person">
                        <Avatar member={m} size={44} />
                        <div>
                          <strong>{m.full_name}</strong>
                          <div className="muted">
                            {m.title}
                            {m.program && ` · ${m.program}`}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>{mName(m.ministry_id)}</td>
                    <td>
                      <a
                        href={`mailto:${m.email}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {m.email}
                      </a>
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        <Pill
                          tone={
                            m.role === "admin"
                              ? "red"
                              : m.role === "comms"
                                ? "blue"
                                : "grey"
                          }
                        >
                          {m.role}
                        </Pill>
                        {!m.public && <Pill>Hidden from site</Pill>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Ministries · “who handles what”</h2>
        <ul className="dir-admin">
          {ministries.map((m) => (
            <li key={m.id}>
              <strong>{m.name}</strong>
              <span className="muted">{m.handles}</span>
              {isAdmin && (
                <button
                  type="button"
                  className="a-btn small"
                  onClick={() => setEditing({ type: "ministry", row: m })}
                >
                  Edit
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {editing && (
        <Modal
          title={
            editing.type === "ministry"
              ? "Ministry"
              : editing.row.full_name || "Add a member"
          }
          onClose={() => setEditing(null)}
        >
          <RecordForm
            fields={editing.type === "ministry" ? ministryFields : memberFields}
            initial={editing.row}
            onSave={save}
            onCancel={() => setEditing(null)}
            onDelete={
              isAdmin &&
              editing.type === "member" &&
              editing.row.created_at &&
              editing.row.email !== me.email
                ? async () => {
                    await remove("members", editing.row.email);
                    setEditing(null);
                    reload();
                  }
                : null
            }
          />
        </Modal>
      )}
    </div>
  );
}
