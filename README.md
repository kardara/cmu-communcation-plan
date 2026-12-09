# CMU-Africa Student Guild · Communications

The Guild's public site and the **Guild portal** that ministers use to run it.

**Public site** (`/`): this week's events, the weekly rhythm, Student Spotlight, The Plaid Monthly,
the Student Guide and "who handles what", **Ask the Guild** (suggestion box) with "You asked, we answered",
and **Your Guild** (the cabinet).

**Guild portal** (`/admin`): every minister signs in with their Andrew email.

| Page | Who | What |
|---|---|---|
| Overview | everyone | items due for Monday, the Friday 5 PM countdown, suggestions waiting and late, next 7 days |
| Monday update | everyone submits; comms reviews | the Friday 5 PM inbox; approve items and copy the ready-made "This Week at CMU-Africa" post |
| Suggestions | the routed ministry + comms | route, reply, the 48-hour timer, email the reply, publish to "You asked, we answered" |
| Calendar | own ministry; comms all | Guild events, public or Guild-only; send an event to the Monday update in one click |
| Spotlights | comms | board from candidate to published, with consent before publishing and fair-coverage counts |
| Magazine | comms | each issue through the monthly cycle, and every story with its owner and stage |
| Team | everyone views; admins edit | members and their access, and the ministries' "who handles what" lines |

Roles: **admin** (President, Communications Minister) · **comms** (Communications team) · **minister**.
The rules are enforced by the database (row level security), not only by the screens.

## Run locally

```bash
npm install
npm run dev
```

The site needs the Supabase keys in `.env` (see `.env.example`); everything is stored in Supabase.
Styling is Tailwind CSS v4: tokens in `src/index.css`, design rules in `design-system/MASTER.md`.

## Connect the database (Supabase, free)

1. Create a project on [supabase.com](https://supabase.com).
2. **SQL Editor:** paste `supabase/schema.sql` and run it. Then run the "First admin" line at the
   bottom with your own email, to make yourself admin.
3. **Authentication → URL Configuration:** set the Site URL to the live site, and add
   `https://<your-site>/admin` (and `http://localhost:5173/admin`) to the redirect URLs.
4. **Project settings → API:** copy the URL and the anon public key into `.env.local`
   (see `.env.example`) and into Vercel → Settings → Environment Variables. Redeploy.
5. Sign in at `/admin`, open **Team**, and add each minister with their Andrew email and ministry.

Supabase's built-in email is limited to a few sign-in emails an hour. For the whole cabinet, add an
SMTP sender under Authentication → Emails.

## Links and settings

Everything you may need to change is in `src/config.js`: the spotlight form, booking link, magazine
submission link, Student Guide, the Guild's channels and the Communications email. Any link left empty
shows "Coming soon".

`scripts/create-spotlight-form.gs` creates the Student Spotlight Google Form and its response sheet.

## Deploy

Vercel, with the defaults. `vercel.json` sends `/admin` to the app.
