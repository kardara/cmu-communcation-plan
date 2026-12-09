import { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  BOOKING_URL,
  CHANNELS,
  GUIDE_URL,
  GUILD,
  GUILD_CABINET,
  MAGAZINE_NAME,
  MAGAZINE_SUBMIT_URL,
  SPOTLIGHT_FORM_URL,
} from "./config.js";
import {
  getAnswers,
  getCabinet,
  getCurrentIssue,
  getGuild,
  getMinistries,
  getPublicEvents,
  sendSuggestion,
} from "./lib/db.js";
import { fmtDate, fmtTime } from "./lib/dates.js";
import Icon from "./Icon.jsx";
import { Brand, Ribbon } from "./Brand.jsx";

const NAV = [
  ["about", "The Guild"],
  ["cabinet", "Cabinet"],
  ["events", "This week"],
  ["involved", "Get involved"],
];

// Loads data once; keeps the fallback if the request fails
function useData(fn, fallback) {
  const [data, setData] = useState(fallback);
  useEffect(() => {
    let live = true;
    fn()
      .then((d) => live && setData(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return data;
}

// The Guild's details: edited in /admin → Guild, with config.js as the fallback. `ready` is false while loading.
const GuildContext = createContext({ ...GUILD, ready: false });
const useGuild = () => useContext(GuildContext);
function fromRow(row) {
  if (!row) return { ...GUILD, ready: true };
  return {
    name: row.name,
    term: row.term,
    email: row.email,
    photo: row.photo_url,
    photoCaption: row.photo_caption,
    ready: true,
  };
}

// Fades a block in the first time it scrolls into view
function Reveal({
  as: Tag = "div",
  className = "",
  delay = 0,
  children,
  ...rest
}) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) return setShown(true);
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag
      ref={ref}
      className={`reveal ${shown ? "is-in" : ""} ${className}`}
      style={{ "--d": `${delay}ms` }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

// A link button; when its URL isn't set yet it says "Coming soon" instead of going nowhere
function LinkButton({ href, className, children }) {
  const [soon, setSoon] = useState(false);
  useEffect(() => {
    if (!soon) return;
    const id = setTimeout(() => setSoon(false), 2500);
    return () => clearTimeout(id);
  }, [soon]);

  if (href) {
    return (
      <a className={className} href={href} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  }
  return (
    <>
      <button type="button" className={className} onClick={() => setSoon(true)}>
        {children}
      </button>
      {soon && (
        <p
          role="status"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-neutral-900 px-5 py-3 text-sm font-semibold text-white shadow-xl"
        >
          Coming soon. Check back shortly.
        </p>
      )}
    </>
  );
}

function SectionHead({
  eyebrow,
  title,
  children,
  light = false,
  className = "",
}) {
  return (
    <Reveal className={`max-w-2xl ${className}`}>
      <p className={`eyebrow ${light ? "text-white/80" : ""}`}>{eyebrow}</p>
      <h2
        className={`mt-3 font-display text-4xl leading-[1.08] font-semibold tracking-tight md:text-5xl ${
          light ? "text-white" : "text-neutral-900"
        }`}
      >
        {title}
      </h2>
      {children && (
        <p
          className={`mt-4 text-lg leading-relaxed ${light ? "text-white/85" : "text-neutral-600"}`}
        >
          {children}
        </p>
      )}
    </Reveal>
  );
}

// ---------- Navigation: a white CMU-style header with a tartan ribbon on top ----------
function Nav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState("");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      {
        rootMargin: "-45% 0px -50% 0px",
      },
    );
    [...NAV.map(([id]) => id), "ask", "top"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => {
      window.removeEventListener("scroll", onScroll);
      io.disconnect();
    };
  }, []);

  const close = () => setOpen(false);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 bg-white transition-shadow duration-200 ${scrolled || open ? "shadow-md shadow-black/5" : ""}`}
    >
      <Ribbon />
      <div className="container-site flex h-[72px] items-center gap-4 border-b border-steel">
        <a href="#top" onClick={close} className="rounded-md">
          <Brand />
        </a>

        <nav
          aria-label="Sections"
          className="ml-auto hidden h-full items-stretch lg:flex"
        >
          {NAV.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className={`flex items-center border-b-2 px-4 text-sm font-semibold transition-colors duration-200 ${
                active === id
                  ? "border-brand-600 text-neutral-900"
                  : "border-transparent text-neutral-600 hover:text-brand-600"
              }`}
            >
              {label}
            </a>
          ))}
        </nav>

        <a
          href="#ask"
          onClick={close}
          className="btn btn-red btn-sm ml-auto hidden sm:inline-flex lg:ml-4"
        >
          Ask the Guild
        </a>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen(!open)}
          className="ml-auto grid size-11 cursor-pointer place-items-center rounded-md text-neutral-900 hover:bg-neutral-100 sm:ml-0 lg:hidden"
        >
          <Icon name={open ? "close" : "menu"} size={22} />
        </button>
      </div>

      {open && (
        <nav
          id="mobile-nav"
          aria-label="Sections"
          className="container-site grid gap-1 border-b border-steel py-3 lg:hidden"
        >
          {NAV.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              onClick={close}
              className="rounded-md px-3 py-3 font-semibold text-neutral-800 hover:bg-neutral-100"
            >
              {label}
            </a>
          ))}
          <a href="#ask" onClick={close} className="btn btn-red mt-2 sm:hidden">
            Ask the Guild
          </a>
        </nav>
      )}
    </header>
  );
}

// ---------- Hero ----------
function Hero() {
  const GUILD = useGuild();
  const stats = [
    ["9", "elected ministers"],
    ["3", "programmes represented"],
    ["48h", "reply time on weekdays"],
  ];
  return (
    <section id="top" className="bg-paper">
      <div className="container-site grid items-center gap-14 pt-36 pb-20 md:pt-40 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:pb-28">
        <div>
          <p className="eyebrow">
            {GUILD.name} · {GUILD.term}
          </p>
          <h1 className="mt-5 font-display text-5xl leading-[1.04] font-semibold tracking-tight text-neutral-900 md:text-6xl">
            The student voice of{" "}
            <span className="text-brand-600">CMU-Africa.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-neutral-600">
            Nine students, elected by you, working with the university on
            everything from courses to campus life. Meet them, see what’s on,
            and tell us what you need.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a href="#ask" className="btn btn-red">
              Ask the Guild <Icon name="arrow" size={18} />
            </a>
            <a href="#cabinet" className="btn btn-outline">
              Meet the cabinet
            </a>
          </div>
          <dl className="mt-12 grid max-w-lg grid-cols-3 divide-x divide-steel border-t border-steel pt-7">
            {stats.map(([n, label]) => (
              <div key={label} className="px-5 first:pl-0">
                <dt className="sr-only">{label}</dt>
                <dd>
                  <span className="block font-display text-4xl font-semibold text-brand-600">
                    {n}
                  </span>
                  <span className="mt-1 block text-sm leading-snug text-iron">
                    {label}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <figure>
          <div className="relative">
            <div
              aria-hidden="true"
              className="tartan absolute -right-3 -bottom-3 h-2/3 w-2/3 rounded-lg md:-right-5 md:-bottom-5"
            />
            <div className="relative overflow-hidden rounded-lg bg-white p-2 shadow-xl shadow-black/10">
              {GUILD.ready ? (
                <img
                  src={GUILD.photo}
                  alt={GUILD.photoCaption}
                  fetchPriority="high"
                  width="1367"
                  height="896"
                  className="aspect-[3/2] w-full rounded-md object-cover"
                />
              ) : (
                <div className="aspect-[3/2] w-full animate-pulse rounded-md bg-neutral-100" />
              )}
            </div>
          </div>
          <figcaption className="mt-7 text-sm text-iron md:mt-9">
            {GUILD.photoCaption}
          </figcaption>
        </figure>
      </div>
      <Ribbon className="h-2" />
    </section>
  );
}

// ---------- What the Guild does ----------
function About({ ministries }) {
  return (
    <section id="about" className="py-24 md:py-32">
      <div className="container-site">
        <SectionHead
          eyebrow="What the Guild does"
          title="Who to talk to, for what."
        >
          Every part of student life has a minister responsible for it. Not sure
          who? Send it through Ask the Guild and we route it for you.
        </SectionHead>
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {!ministries &&
            Array.from({ length: 6 }, (_, i) => (
              <div
                key={i}
                className="h-40 animate-pulse rounded-lg bg-neutral-100"
              />
            ))}
          {ministries?.map((m, i) => (
            <Reveal
              as="article"
              key={m.id}
              delay={(i % 3) * 70}
              className="group rounded-lg border border-neutral-200 bg-white p-6 transition-colors duration-200 hover:border-brand-200 hover:bg-brand-50/40"
            >
              <span className="grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-600 transition-colors duration-200 group-hover:bg-brand-600 group-hover:text-white">
                <Icon name={m.id} size={22} />
              </span>
              <h3 className="mt-5 text-lg font-bold text-neutral-900">
                {m.name}
              </h3>
              <p className="mt-1.5 leading-relaxed text-neutral-600">
                {m.handles}
              </p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

// ---------- Cabinet ----------
// The cabinet as edited in /admin → Guild; the roster in config.js until the database has it
function Cabinet() {
  const GUILD = useGuild();
  const saved = useData(() => getCabinet().catch(() => []), null);
  const cabinet =
    saved === null
      ? null
      : saved.length && 'program' in saved[0] // older database (before migration 002): use the roster
        ? saved.map((m) => ({
            name: m.full_name,
            title: m.title,
            program: m.program,
            words: m.words,
            bio: m.bio,
            photo: m.photo_url,
            email: m.email,
          }))
        : GUILD_CABINET;

  return (
    <section id="cabinet" className="bg-paper py-24 md:py-32">
      <div className="container-site">
        <SectionHead
          eyebrow={`The cabinet · ${GUILD.term}`}
          title="The people who represent you."
        >
          Elected in the 2026 Guild elections. Each of them is one email away.
        </SectionHead>
        <ul className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {!cabinet &&
            Array.from({ length: 6 }, (_, i) => (
              <li
                key={i}
                className="aspect-[5/8] animate-pulse rounded-xl bg-neutral-100"
              />
            ))}
          {cabinet?.map((m, i) => (
            <Reveal
              as="li"
              key={m.name}
              delay={(i % 3) * 70}
              className="group flex flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white"
            >
              <div className="aspect-[5/6] overflow-hidden bg-neutral-100">
                {m.photo ? (
                  <img
                    src={m.photo}
                    alt={m.name}
                    loading="lazy"
                    width="600"
                    height="720"
                    className="size-full object-cover object-[50%_25%] transition-transform duration-500 ease-out-expo group-hover:scale-[1.03]"
                  />
                ) : (
                  <span
                    className="grid size-full place-items-center font-display text-6xl font-semibold text-neutral-300"
                    aria-hidden="true"
                  >
                    {m.name
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join("")}
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col p-6">
                <p className="text-xs font-bold tracking-[0.14em] text-brand-600 uppercase">
                  {m.title}
                </p>
                <h3 className="mt-2 font-display text-2xl font-semibold text-neutral-900">
                  {m.name}
                </h3>
                <p className="mt-1 text-sm text-neutral-500">{m.program}</p>
                {m.bio ? (
                  <p className="mt-4 leading-relaxed text-neutral-600">
                    {m.bio}
                  </p>
                ) : (
                  m.words && (
                    <p className="mt-4 text-neutral-600 italic">“{m.words}”</p>
                  )
                )}
                <a
                  href={`mailto:${m.email}`}
                  className="mt-auto inline-flex min-h-11 items-center gap-2 pt-5 text-sm font-semibold text-neutral-900 underline-offset-4 hover:text-brand-600 hover:underline"
                >
                  <Icon name="mail" size={16} />
                  <span className="break-all">{m.email}</span>
                </a>
              </div>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---------- Events ----------
function Events() {
  const events = useData(
    () =>
      getPublicEvents(new Date(Date.now() - 3600000).toISOString()).catch(
        () => [],
      ),
    null,
  );
  const upcoming = (events || []).slice(0, 6);

  return (
    <section id="events" className="py-24 md:py-32">
      <div className="container-site">
        <SectionHead
          eyebrow="This week at CMU-Africa"
          title="What’s coming up."
        />

        {events === null && (
          <div className="mt-12 grid gap-4 md:grid-cols-2">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-lg bg-neutral-100"
              />
            ))}
          </div>
        )}

        {events && upcoming.length === 0 && (
          <Reveal className="mt-12 flex items-center gap-4 rounded-lg border border-dashed border-neutral-300 p-6 text-neutral-600">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-neutral-100 text-neutral-500">
              <Icon name="calendar" size={20} />
            </span>
            Nothing posted yet. The weekly update comes out every Monday
            morning.
          </Reveal>
        )}

        {upcoming.length > 0 && (
          <ul className="mt-12 grid gap-4 md:grid-cols-2">
            {upcoming.map((e, i) => (
              <Reveal
                as="li"
                key={e.id}
                delay={(i % 2) * 70}
                className="flex gap-5 rounded-lg border border-neutral-200 p-5 md:p-6"
              >
                <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-50 py-3 text-brand-700">
                  <span className="text-xs font-bold uppercase">
                    {fmtDate(e.starts_at, { month: "short" })}
                  </span>
                  <strong className="font-display text-3xl leading-none font-semibold">
                    {fmtDate(e.starts_at, { day: "numeric" })}
                  </strong>
                  <span className="text-xs font-semibold">
                    {fmtDate(e.starts_at, { weekday: "short" })}
                  </span>
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-neutral-900">
                    {e.title}
                  </h3>
                  <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-500">
                    <span className="inline-flex items-center gap-1.5">
                      <Icon name="clock" size={15} />
                      {fmtTime(e.starts_at)}
                    </span>
                    {e.location && (
                      <span className="inline-flex items-center gap-1.5">
                        <Icon name="pin" size={15} />
                        {e.location}
                      </span>
                    )}
                  </p>
                  {e.description && (
                    <p className="mt-3 leading-relaxed text-neutral-600">
                      {e.description}
                    </p>
                  )}
                  {e.registration_open && e.slug && (
                    <a
                      href={`/e/${e.slug}`}
                      className="btn btn-red btn-sm mt-4 mr-3"
                    >
                      Register
                    </a>
                  )}
                  {e.link && (
                    <a
                      href={e.link}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-800"
                    >
                      Details <Icon name="arrow" size={15} />
                    </a>
                  )}
                </div>
              </Reveal>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

// ---------- Get involved ----------
function Involved() {
  const issue = useData(getCurrentIssue, null);
  const card =
    "flex flex-col rounded-xl border border-neutral-200 bg-white p-7 md:p-8";
  const iconBox =
    "grid size-12 place-items-center rounded-md bg-brand-600 text-white";

  return (
    <section id="involved" className="bg-paper py-24 md:py-32">
      <div className="container-site">
        <SectionHead
          eyebrow="Get involved"
          title="Your stories, on our channels."
        >
          The Guild is more than its cabinet. Share what you’re working on,
          write for the magazine, or find your way around campus.
        </SectionHead>
        <div className="mt-14 grid gap-5 lg:grid-cols-3">
          <Reveal as="article" className={card}>
            <span className={iconBox}>
              <Icon name="star" size={22} />
            </span>
            <h3 className="mt-6 font-display text-2xl font-semibold">
              Student Spotlight
            </h3>
            <p className="mt-2 leading-relaxed text-neutral-600">
              Tell us who you are and you could be our Student of the Week.
              Built something? We’ll record a short demo with you.
            </p>
            <div className="mt-auto flex flex-wrap gap-2 pt-7">
              <LinkButton
                className="btn btn-red btn-sm"
                href={SPOTLIGHT_FORM_URL}
              >
                Get featured
              </LinkButton>
              <LinkButton className="btn btn-outline btn-sm" href={BOOKING_URL}>
                Book a recording
              </LinkButton>
            </div>
          </Reveal>

          <Reveal as="article" delay={70} className={card}>
            <span className={iconBox}>
              <Icon name="book" size={22} />
            </span>
            <h3 className="mt-6 font-display text-2xl font-semibold">
              {MAGAZINE_NAME}
            </h3>
            <p className="mt-2 leading-relaxed text-neutral-600">
              A monthly magazine by students, for students.{" "}
              {issue?.title
                ? `Latest: “${issue.title}”.`
                : "Pitch a story between the 1st and the 10th of each month."}
            </p>
            <div className="mt-auto flex flex-wrap gap-2 pt-7">
              {issue?.pdf_url && (
                <a
                  className="btn btn-red btn-sm"
                  href={issue.pdf_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Read issue {String(issue.number).padStart(2, "0")}
                </a>
              )}
              <LinkButton
                className={`btn btn-sm ${issue?.pdf_url ? "btn-outline" : "btn-red"}`}
                href={MAGAZINE_SUBMIT_URL}
              >
                Write for us
              </LinkButton>
            </div>
          </Reveal>

          <Reveal as="article" delay={140} className={card}>
            <span className={iconBox}>
              <Icon name="compass" size={22} />
            </span>
            <h3 className="mt-6 font-display text-2xl font-semibold">
              Student Guide
            </h3>
            <p className="mt-2 leading-relaxed text-neutral-600">
              Booking rooms, IT help, student letters, wellbeing and club
              funding: the steps and contacts in one place.
            </p>
            <div className="mt-auto flex flex-wrap gap-2 pt-7">
              <LinkButton className="btn btn-red btn-sm" href={GUIDE_URL}>
                Open the guide
              </LinkButton>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

// ---------- Ask the Guild ----------
function Ask({ ministries }) {
  const answers = useData(getAnswers, []);
  const blank = { message: "", ministry_id: "comms", name: "", email: "" };
  const [form, setForm] = useState(blank);
  const [state, setState] = useState("idle"); // idle | sending | sent | error
  const [error, setError] = useState("");
  const name = (id) => ministries.find((m) => m.id === id)?.name || "";
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setState("sending");
    try {
      await sendSuggestion({ ...form, message: form.message.trim() });
      setState("sent");
      setForm(blank);
    } catch (err) {
      setError(err.message);
      setState("error");
    }
  };

  return (
    <section
      id="ask"
      className="relative bg-brand-600 py-24 text-white md:py-32"
    >
      <div className="container-site relative grid gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <SectionHead
            eyebrow="Ask the Guild"
            title="A question, an idea, a concern?"
            light
          >
            It goes straight to the right minister, and you hear back within 48
            hours on weekdays. Your name is optional.
          </SectionHead>

          {answers.length > 0 && (
            <div className="mt-12">
              <p className="text-sm font-bold tracking-[0.14em] text-white/75 uppercase">
                You asked, we answered
              </p>
              <ul className="mt-5 grid gap-4">
                {answers.slice(0, 3).map((a) => (
                  <li
                    key={a.id}
                    className="rounded-lg border border-white/20 bg-white/10 p-5"
                  >
                    <p className="font-display text-lg text-white italic">
                      “{a.message}”
                    </p>
                    <p className="mt-2 leading-relaxed text-white/85">
                      {a.reply}
                    </p>
                    <p className="mt-3 text-xs font-semibold text-white/70">
                      {name(a.ministry_id)} ·{" "}
                      {fmtDate(a.answered_at, {
                        day: "numeric",
                        month: "short",
                      })}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <Reveal className="rounded-xl bg-white p-6 text-neutral-900 shadow-2xl shadow-black/25 md:p-8">
          {state === "sent" ? (
            <div role="status" className="flex flex-col items-start py-6">
              <span className="grid size-14 place-items-center rounded-full bg-emerald-50 text-emerald-600">
                <Icon name="check" size={28} />
              </span>
              <h3 className="mt-5 font-display text-3xl font-semibold">
                Thank you. It’s with the Guild.
              </h3>
              <p className="mt-3 leading-relaxed text-neutral-600">
                If you left an email, the reply comes there. Good questions are
                answered on this page, without names.
              </p>
              <button
                type="button"
                className="btn btn-outline mt-7"
                onClick={() => setState("idle")}
              >
                Send another
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="grid gap-5">
              <div>
                <label htmlFor="ask-message" className="field-label">
                  Your message
                </label>
                <textarea
                  id="ask-message"
                  required
                  minLength={3}
                  maxLength={2000}
                  rows={5}
                  value={form.message}
                  onChange={set("message")}
                  className="field resize-y"
                />
              </div>
              <div>
                <label htmlFor="ask-to" className="field-label">
                  Who is it for?
                </label>
                <select
                  id="ask-to"
                  value={form.ministry_id}
                  onChange={set("ministry_id")}
                  className="field cursor-pointer"
                >
                  {ministries.length === 0 && (
                    <option value="comms">Not sure / Communications</option>
                  )}
                  {ministries.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id === "comms" ? "Not sure / Communications" : m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="ask-name" className="field-label">
                    Name{" "}
                    <span className="font-normal text-neutral-500">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="ask-name"
                    autoComplete="name"
                    value={form.name}
                    onChange={set("name")}
                    className="field"
                  />
                </div>
                <div>
                  <label htmlFor="ask-email" className="field-label">
                    Email for a reply{" "}
                    <span className="font-normal text-neutral-500">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="ask-email"
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={set("email")}
                    className="field"
                  />
                </div>
              </div>
              {state === "error" && (
                <p
                  role="alert"
                  className="rounded-xl bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-800"
                >
                  Couldn’t send: {error}
                </p>
              )}
              <button
                className="btn btn-red w-full"
                disabled={state === "sending"}
              >
                {state === "sending" ? "Sending…" : "Send to the Guild"}
              </button>
            </form>
          )}
        </Reveal>
      </div>
    </section>
  );
}

// ---------- Footer ----------
function Footer() {
  const GUILD = useGuild();
  const channels = CHANNELS.filter(([, url]) => url);
  return (
    <footer className="bg-night text-neutral-400">
      <Ribbon className="h-2" />
      <div className="container-site flex flex-col gap-10 py-14 md:flex-row md:items-start md:justify-between">
        <div className="max-w-sm">
          <Brand light />
          <p className="mt-5 leading-relaxed">
            The elected student government of Carnegie Mellon University Africa,
            Kigali.
          </p>
        </div>
        <div className="flex flex-col gap-3 text-sm font-semibold md:items-end">
          <a
            href={`mailto:${GUILD.email}`}
            className="inline-flex min-h-11 items-center gap-2 text-white hover:text-brand-300"
          >
            <Icon name="mail" size={16} />
            {GUILD.email}
          </a>
          {channels.map(([label, url]) => (
            <a
              key={label}
              href={url}
              target="_blank"
              rel="noreferrer"
              className="hover:text-white"
            >
              {label}
            </a>
          ))}
        </div>
      </div>
      <div className="container-site flex flex-col gap-3 border-t border-white/10 py-6 text-sm sm:flex-row sm:justify-between">
        <span>
          © {new Date().getFullYear()} {GUILD.name}
        </span>
        <a href="/admin" className="font-semibold hover:text-white">
          Guild members: sign in
        </a>
      </div>
    </footer>
  );
}

export default function App() {
  // null while loading, [] if it can't load
  const ministries = useData(() => getMinistries().catch(() => []), null);
  const guild = useData(
    () =>
      getGuild()
        .then(fromRow)
        .catch(() => fromRow(null)),
    { ...GUILD, ready: false },
  );

  return (
    <GuildContext.Provider value={guild}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:bg-white focus:px-5 focus:py-3 focus:font-semibold"
      >
        Skip to content
      </a>
      <Nav />
      <main id="main">
        <Hero />
        {ministries?.length !== 0 && <About ministries={ministries} />}
        <Cabinet />
        <Events />
        <Involved />
        <Ask ministries={ministries || []} />
      </main>
      <Footer />
    </GuildContext.Provider>
  );
}
