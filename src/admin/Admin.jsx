import { useEffect, useState } from "react";
import {
  authProviders,
  currentMember,
  getMinistries,
  onAuthChange,
  signIn,
  signInWithGoogle,
  signOut,
} from "../lib/db.js";
import Overview from "./Overview.jsx";
import WeeklyUpdate from "./WeeklyUpdate.jsx";
import Suggestions from "./Suggestions.jsx";
import Spotlights from "./Spotlights.jsx";
import Magazine from "./Magazine.jsx";
import Events from "./Events.jsx";
import Team from "./Team.jsx";
import "./admin.css";
import { Avatar } from "./ui.jsx";
import Icon from "../Icon.jsx";
import { Brand as GuildBrand, Ribbon } from "../Brand.jsx";

const Brand = ({ light }) => <GuildBrand light={light} sub="Guild portal" />;

// Sidebar pages; comms: true means only admin and comms roles see it
const PAGES = [
  ["overview", "Overview", Overview, { icon: "home" }],
  ["update", "Monday update", WeeklyUpdate, { icon: "send" }],
  ["suggestions", "Suggestions", Suggestions, { icon: "inbox" }],
  ["events", "Events", Events, { icon: "calendar" }],
  ["spotlights", "Spotlights", Spotlights, { comms: true, icon: "star" }],
  ["magazine", "Magazine", Magazine, { comms: true, icon: "book" }],
  ["guild", "Guild", Team, { icon: "users" }],
];

const ROLE_LABEL = {
  admin: "Admin",
  comms: "Comms team",
  minister: "Minister",
};

function SignIn({ notMember, onDone }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");
  const [google, setGoogle] = useState(false);
  const [wait, setWait] = useState(0); // seconds before another link can be sent

  useEffect(() => {
    authProviders().then((p) => setGoogle(!!p.google));
  }, []);
  useEffect(() => {
    if (!wait) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = async (e) => {
    e?.preventDefault();
    setState("sending");
    setError("");
    try {
      await signIn(email);
      setState("sent");
      setWait(60);
    } catch (err) {
      setError(err.message);
      const s = err.message.match(/in (\d+) seconds/);
      if (s) setWait(Number(s[1]));
      setState("idle");
    }
  };

  const withGoogle = async () => {
    setError("");
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="signin">
      <div className="signin-card">
        <Ribbon className="absolute inset-x-0 top-0 h-2" />
        <a href="/" className="signin-brand">
          <Brand />
        </a>
        <div>
          <h1>Sign in</h1>
          <p className="mt-1 text-neutral-600">
            For Guild ministers and the Communications team.
          </p>
        </div>
        {notMember && (
          <p className="form-error">
            {notMember} is signed in but is not on the Guild team. Ask the
            Communications Minister to add you, then sign in again.
          </p>
        )}
        {google && !notMember && (
          <>
            <button type="button" className="a-btn google" onClick={withGoogle}>
              <svg
                viewBox="0 0 48 48"
                width="18"
                height="18"
                aria-hidden="true"
              >
                <path
                  fill="#FFC107"
                  d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
                />
                <path
                  fill="#FF3D00"
                  d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
                />
                <path
                  fill="#4CAF50"
                  d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
                />
                <path
                  fill="#1976D2"
                  d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
                />
              </svg>
              Continue with Google (Andrew account)
            </button>
            <p className="signin-or">or get a link by email</p>
          </>
        )}
        {state === "sent" ? (
          <div className="grid gap-3">
            <p className="signin-note">
              Check <strong>{email}</strong>: we sent you a sign-in link. Open
              it on this device. It can take a minute, and may land in spam.
            </p>
            <button
              type="button"
              className="a-btn"
              onClick={submit}
              disabled={wait > 0}
            >
              {wait > 0 ? `Send again in ${wait}s` : "Send the link again"}
            </button>
            <button
              type="button"
              className="text-sm text-neutral-500 underline"
              onClick={() => setState("idle")}
            >
              Use another email
            </button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <label>
              Your Andrew email
              <input
                type="email"
                required
                autoFocus={!google}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            {error && <p className="form-error">{error}</p>}
            <button
              className="a-btn primary"
              disabled={state === "sending" || wait > 0}
            >
              {state === "sending"
                ? "Sending…"
                : wait > 0
                  ? `Wait ${wait}s`
                  : "Email me a sign-in link"}
            </button>
          </form>
        )}
        {state === "sent" && error && <p className="form-error">{error}</p>}
        {notMember && (
          <button
            type="button"
            className="a-btn"
            onClick={() => signOut().then(onDone)}
          >
            Sign out
          </button>
        )}
      </div>
    </div>
  );
}

export default function Admin() {
  const [me, setMe] = useState(undefined); // undefined: loading
  const [ministries, setMinistries] = useState([]);
  const [page, setPage] = useState(() => {
    const h = location.hash.slice(1);
    return { calendar: "events", team: "guild" }[h] || h || "overview";
  });
  const [menu, setMenu] = useState(false);

  const refresh = () =>
    currentMember()
      .then(setMe)
      .catch(() => setMe(null));
  useEffect(() => {
    refresh();
    getMinistries()
      .then(setMinistries)
      .catch(() => {});
    return onAuthChange(refresh);
  }, []);

  useEffect(() => {
    const onHash = () => setPage(location.hash.slice(1) || "overview");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    document.title = "Guild portal · CMU-Africa Student Guild";
  }, []);

  if (me === undefined) return <p className="empty">Loading…</p>;
  if (!me || me.notMember)
    return <SignIn notMember={me?.notMember && me.email} onDone={refresh} />;

  const isAdmin = me.role === "admin";
  const isComms = isAdmin || me.role === "comms";
  const ctx = {
    me,
    isAdmin,
    isComms,
    ministries,
    mName: (id) => ministries.find((m) => m.id === id)?.name || "—",
    go: (p) => (location.hash = p),
    reloadMinistries: () => getMinistries().then(setMinistries),
  };
  const pages = PAGES.filter(([, , , o]) => !o?.comms || isComms);
  const [, title, Page] = pages.find(([id]) => id === page) || pages[0];

  return (
    <div className={`portal ${menu ? "menu-open" : ""}`}>
      <aside className="side">
        <Ribbon className="absolute inset-x-0 top-0 h-1.5" />
        <a href="/" className="side-brand">
          <Brand light />
        </a>
        <nav onClick={() => setMenu(false)}>
          {pages.map(([id, label, , o]) => (
            <a
              key={id}
              href={`#${id}`}
              className={title === label ? "is-active" : ""}
              aria-current={title === label ? "page" : undefined}
            >
              <Icon name={o.icon} size={18} />
              {label}
            </a>
          ))}
        </nav>
        <div className="side-me">
          <div className="who">
            <Avatar member={me} size={44} />
            <div className="min-w-0">
              <strong className="block truncate">{me.full_name}</strong>
              <span>
                {ctx.mName(me.ministry_id)} · {ROLE_LABEL[me.role]}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="a-btn small"
            onClick={() => signOut().then(refresh)}
          >
            <Icon name="logout" size={14} /> Sign out
          </button>
        </div>
      </aside>

      {menu && (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-30 md:hidden"
          onClick={() => setMenu(false)}
        />
      )}
      <main className="main">
        <header className="main-head">
          <button
            type="button"
            className="icon-btn menu-btn"
            onClick={() => setMenu(!menu)}
            aria-label="Open menu"
          >
            <Icon name="menu" size={22} />
          </button>
          <h1>{title}</h1>
        </header>
        <Page ctx={ctx} />
      </main>
    </div>
  );
}
