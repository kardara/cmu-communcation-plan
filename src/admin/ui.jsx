import Icon from "../Icon.jsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { GUILD_CABINET } from "../config.js";
import { list, uploadImage } from "../lib/db.js";
import { fromLocalInput, toLocalInput } from "../lib/dates.js";

// Rows of one table, plus a reload function and the last error
export function useTable(table) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const reload = useCallback(() => {
    list(table)
      .then((r) => {
        setRows(r);
        setError("");
      })
      .catch((e) => setError(e.message));
  }, [table]);
  useEffect(reload, [reload]);
  return [rows, reload, error];
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const esc = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div
      className="modal-back"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close"
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// A form built from field specs: { k, label, type, options, required, hint, wide }
// types: text, email, url, textarea, select, date, datetime, checkbox, number, image ({ folder, shape })
export function RecordForm({
  fields,
  initial,
  onSave,
  onCancel,
  onDelete,
  saveLabel = "Save",
}) {
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSave(v);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form className="rform" onSubmit={submit}>
      {fields.map((f) => {
        const val = v[f.k] ?? "";
        const set = (x) => setV({ ...v, [f.k]: x });
        let input;
        if (f.type === "textarea") {
          input = (
            <textarea
              rows={f.rows || 4}
              required={f.required}
              value={val}
              onChange={(e) => set(e.target.value)}
            />
          );
        } else if (f.type === "select") {
          input = (
            <select
              required={f.required}
              value={val}
              disabled={f.disabled}
              onChange={(e) => set(e.target.value)}
            >
              {!f.required && <option value="">—</option>}
              {f.options.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          );
        } else if (f.type === "image") {
          return (
            <ImageField
              key={f.k}
              label={f.label}
              value={val}
              onChange={set}
              folder={f.folder}
              shape={f.shape}
            />
          );
        } else if (f.type === "checkbox") {
          return (
            <label key={f.k} className="check wide">
              <input
                type="checkbox"
                checked={!!v[f.k]}
                onChange={(e) => set(e.target.checked)}
              />
              {f.label}
            </label>
          );
        } else if (f.type === "datetime") {
          input = (
            <input
              type="datetime-local"
              required={f.required}
              value={toLocalInput(val)}
              onChange={(e) => set(fromLocalInput(e.target.value))}
            />
          );
        } else {
          input = (
            <input
              type={f.type || "text"}
              required={f.required}
              disabled={f.disabled}
              value={val}
              onChange={(e) =>
                set(
                  f.type === "number"
                    ? Number(e.target.value)
                    : f.type === "date"
                      ? e.target.value || null
                      : e.target.value,
                )
              }
            />
          );
        }
        return (
          <label
            key={f.k}
            className={f.wide || f.type === "textarea" ? "wide" : ""}
          >
            {f.label}
            {f.hint && <small>{f.hint}</small>}
            {input}
          </label>
        );
      })}
      {error && <p className="form-error wide">{error}</p>}
      <div className="rform-actions wide">
        {onDelete && (
          <button
            type="button"
            className="a-btn danger"
            onClick={async () => {
              setBusy(true);
              try {
                await onDelete();
              } catch (err) {
                setError(err.message);
                setBusy(false);
              }
            }}
            disabled={busy}
          >
            Delete
          </button>
        )}
        <span className="grow" />
        {onCancel && (
          <button type="button" className="a-btn" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button className="a-btn primary" disabled={busy}>
          {busy ? "Saving…" : saveLabel}
        </button>
      </div>
    </form>
  );
}

export function Pill({ tone = "grey", children }) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

export function Empty({ children }) {
  return <p className="empty">{children}</p>;
}

export function Loading({ error }) {
  return error ? (
    <p className="form-error">Couldn’t load: {error}</p>
  ) : (
    <p className="empty">Loading…</p>
  );
}

export function CopyButton({ text, label = "Copy" }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="a-btn primary"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
    >
      {done ? "Copied ✓" : label}
    </button>
  );
}

// A member's photo: the one saved in Team, else the official cabinet photo, else initials
export function Avatar({ member, size = 36 }) {
  const email = (member?.email || "").toLowerCase();
  const src =
    member?.photo_url || GUILD_CABINET.find((c) => c.email === email)?.photo;
  const initials = (member?.full_name || email || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return src ? (
    <img
      className="a-avatar"
      src={src}
      alt=""
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      className="a-avatar"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials}
    </span>
  );
}

// A photo: preview, upload (shrunk in the browser, stored in Supabase) and remove
export function ImageField({
  label,
  value,
  onChange,
  folder,
  shape = "portrait",
  hint = "JPEG, PNG or WebP. It is resized before upload.",
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef(null);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      onChange(await uploadImage(file, folder));
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };
  const box = shape === "wide" ? "aspect-[3/2] w-56" : "aspect-[5/6] w-28";
  return (
    <div className="wide grid gap-1.5 text-sm font-semibold">
      {label}
      <div className="flex flex-wrap items-center gap-4">
        <div
          className={`${box} shrink-0 overflow-hidden rounded-lg border border-neutral-200 bg-neutral-100`}
        >
          {value ? (
            <img
              src={value}
              alt=""
              className="size-full object-cover object-[50%_25%]"
            />
          ) : (
            <span className="grid size-full place-items-center text-xs font-normal text-neutral-400">
              No photo
            </span>
          )}
        </div>
        <div className="grid gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="a-btn"
              onClick={() => input.current.click()}
              disabled={busy}
            >
              {busy ? "Uploading…" : value ? "Replace photo" : "Upload photo"}
            </button>
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={pick}
            />
            {value && !busy && (
              <button
                type="button"
                className="a-btn danger"
                onClick={() => onChange("")}
              >
                Remove
              </button>
            )}
          </div>
          <small className="font-normal text-neutral-500">{hint}</small>
          {error && <p className="form-error">{error}</p>}
        </div>
      </div>
    </div>
  );
}
