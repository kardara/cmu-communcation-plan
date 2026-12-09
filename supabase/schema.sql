-- CMU-Africa Student Guild · management system
-- Paste this whole file into Supabase → SQL Editor → Run. It is safe to run again.
--
-- Roles (members.role):
--   admin    – President and Communications Minister: everything, including the team list
--   comms    – Communications team: the weekly update, spotlights and the magazine
--   minister – every other minister: submit update items, answer suggestions for their
--              ministry, manage their ministry's events
-- Anyone can sign in by email, but only addresses listed in members get access.

-- ---------- Ministries ----------
create table if not exists ministries (
  id      text primary key,           -- short slug, e.g. 'comms'
  name    text not null,
  handles text not null default '',   -- the "who handles what" line shown to students
  sort    int  not null default 0
);

insert into ministries (id, name, handles, sort) values
  ('president', 'Guild President',                            'The Guild''s overall direction and the administration',     0),
  ('vp',        'Vice President',                             'Coordinating the cabinet and following up on commitments',  1),
  ('auditor',   'Auditor General',                            'Accountability and how Guild funds are used',               2),
  ('academic',  'Academics & Research',                       'Courses, faculty, research and academic concerns',          3),
  ('comms',     'Communications',                             'Announcements, the magazine and getting featured',          4),
  ('social',    'Social Affairs',                             'Events, clubs and campus life',                             5),
  ('finance',   'Treasury',                                   'Guild budget and funding for student initiatives',          6),
  ('intl',      'International Students Affairs & Inclusion', 'Visas, settling in and making everyone feel at home',       7),
  ('sports',    'Sports & Wellness',                          'Wellbeing, sports and safety',                              8)
on conflict (id) do update set name = excluded.name, handles = excluded.handles, sort = excluded.sort;

-- ---------- Members (the Guild team) ----------
create table if not exists members (
  email       text primary key,         -- their Andrew email, lower case
  full_name   text not null,
  title       text not null default '', -- e.g. 'Communications Minister'
  ministry_id text references ministries(id),
  role        text not null default 'minister' check (role in ('admin', 'comms', 'minister')),
  bio         text not null default '',
  photo_url   text not null default '',
  public      boolean not null default true, -- shown in "Meet your Guild"
  created_at  timestamptz not null default now()
);

-- Helpers used by the policies below (security definer so they can read members)
create or replace function my_email() returns text language sql stable as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''))
$$;
create or replace function my_role() returns text language sql stable security definer set search_path = public as $$
  select role from members where email = my_email()
$$;
create or replace function my_ministry() returns text language sql stable security definer set search_path = public as $$
  select ministry_id from members where email = my_email()
$$;
create or replace function is_member() returns boolean language sql stable as $$ select my_role() is not null $$;
create or replace function is_admin()  returns boolean language sql stable as $$ select my_role() = 'admin' $$;
create or replace function is_comms()  returns boolean language sql stable as $$ select my_role() in ('admin', 'comms') $$;

-- ---------- Weekly update submissions (Friday 5 PM for next Monday) ----------
create table if not exists submissions (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  created_by  text not null default my_email(),
  ministry_id text references ministries(id),
  category    text not null default 'event' check (category in ('event', 'deadline', 'opportunity', 'decision', 'reminder')),
  title       text not null,
  details     text not null default '',
  happens_on  date,                         -- the event or deadline date
  link        text not null default '',
  week_of     date not null,                -- the Monday it should appear
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'published')),
  comms_note  text not null default ''
);

-- ---------- Suggestion box ----------
create table if not exists suggestions (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  name        text not null default '',     -- optional; students may stay anonymous
  email       text not null default '',
  message     text not null check (char_length(message) between 3 and 2000),
  ministry_id text references ministries(id) default 'comms',
  status      text not null default 'new' check (status in ('new', 'in_progress', 'answered', 'closed')),
  reply       text not null default '',
  answered_at timestamptz,
  answered_by text not null default '',
  publish     boolean not null default false -- show in "You asked, we answered"
);

-- ---------- Student spotlights ----------
create table if not exists spotlights (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  kind        text not null default 'student' check (kind in ('student', 'project')),
  full_name   text not null,
  email       text not null default '',
  program     text not null default '',
  class_year  text not null default '',
  country     text not null default '',
  bio         text not null default '',
  project     text not null default '',
  photo_url   text not null default '',
  status      text not null default 'candidate'
              check (status in ('candidate', 'scheduled', 'drafted', 'awaiting_approval', 'approved', 'published', 'declined')),
  publish_on  date,
  notes       text not null default ''
);

-- ---------- Magazine ----------
create table if not exists magazine_issues (
  id         uuid primary key default gen_random_uuid(),
  number     int  not null,
  title      text not null default '',
  month      date not null,               -- first day of the month
  status     text not null default 'open_call'
             check (status in ('open_call', 'editing', 'design', 'review', 'published')),
  pdf_url    text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists magazine_stories (
  id         uuid primary key default gen_random_uuid(),
  issue_id   uuid not null references magazine_issues(id) on delete cascade,
  section    text not null default 'Voices',
  title      text not null,
  author     text not null default '',
  owner      text not null default '',     -- team member responsible
  stage      text not null default 'pitch'
             check (stage in ('pitch', 'writing', 'editing', 'design', 'approved', 'dropped')),
  notes      text not null default '',
  created_at timestamptz not null default now()
);

-- ---------- Shared calendar ----------
create table if not exists events (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  created_by  text not null default my_email(),
  ministry_id text references ministries(id),
  title       text not null,
  starts_at   timestamptz not null,
  ends_at     timestamptz,
  location    text not null default '',
  description text not null default '',
  link        text not null default '',
  public      boolean not null default true
);

-- ---------- Row level security ----------
alter table ministries       enable row level security;
alter table members          enable row level security;
alter table submissions      enable row level security;
alter table suggestions      enable row level security;
alter table spotlights       enable row level security;
alter table magazine_issues  enable row level security;
alter table magazine_stories enable row level security;
alter table events           enable row level security;

do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on %I', p.policyname, p.tablename);
  end loop;
end $$;

-- Ministries: everyone reads; admins edit
create policy ministries_read  on ministries for select using (true);
create policy ministries_admin on ministries for all using (is_admin()) with check (is_admin());

-- Members: the team reads; admins manage. The public sees the view public_cabinet.
create policy members_read  on members for select using (is_member());
create policy members_admin on members for all using (is_admin()) with check (is_admin());
create policy members_self  on members for update using (email = my_email())
  with check (email = my_email() and role = my_role() and ministry_id is not distinct from my_ministry());

-- Submissions: any member submits for their own ministry; comms reviews everything
create policy submissions_read   on submissions for select using (is_member());
create policy submissions_insert on submissions for insert
  with check (is_comms() or (is_member() and ministry_id = my_ministry() and status = 'pending'));
create policy submissions_own    on submissions for update
  using (created_by = my_email() and status = 'pending')
  with check (status = 'pending' and ministry_id = my_ministry() and comms_note = '');
create policy submissions_own_delete on submissions for delete
  using (created_by = my_email() and status = 'pending');
create policy submissions_comms  on submissions for all using (is_comms()) with check (is_comms());

-- Suggestions: anyone (even signed out) can send one; the team reads; the routed ministry or comms answers
create policy suggestions_send   on suggestions for insert to anon, authenticated
  with check (status = 'new' and reply = '' and publish = false);
create policy suggestions_read   on suggestions for select using (is_member());
create policy suggestions_answer on suggestions for update
  using (is_comms() or ministry_id = my_ministry()) with check (is_member());
create policy suggestions_delete on suggestions for delete using (is_admin());

-- Spotlights and the magazine: comms only
create policy spotlights_comms on spotlights       for all using (is_comms()) with check (is_comms());
create policy issues_read      on magazine_issues  for select using (true);
create policy issues_comms     on magazine_issues  for all using (is_comms()) with check (is_comms());
create policy stories_comms    on magazine_stories for all using (is_comms()) with check (is_comms());

-- Events: the public sees public ones; ministers manage their ministry's; comms everything
create policy events_read   on events for select using (public or is_member());
create policy events_insert on events for insert with check (is_comms() or (is_member() and ministry_id = my_ministry()));
create policy events_update on events for update using (is_comms() or ministry_id = my_ministry())
  with check (is_comms() or ministry_id = my_ministry());
create policy events_delete on events for delete using (is_comms() or ministry_id = my_ministry());

-- ---------- Public views (no emails, no private fields) ----------
alter table members add column if not exists program text not null default '';
alter table members add column if not exists words   text not null default '';
alter table members add column if not exists sort    int;
drop view if exists public_cabinet;
create view public_cabinet as
  select m.full_name, m.title, m.ministry_id, m.bio, m.photo_url, m.program, m.words, m.email,
         coalesce(m.sort, n.sort, 99) as sort
  from members m left join ministries n on n.id = m.ministry_id
  where m.public;

create or replace view public_answers as
  select id, message, reply, ministry_id, answered_at
  from suggestions
  where publish and status = 'answered' and reply <> '';

grant select on public_cabinet, public_answers to anon, authenticated;

-- Newer Supabase projects don't expose tables to the API by default. These grants let the API reach the
-- tables; the row-level security policies above still decide which rows each person can see or change.
grant usage on schema public to anon, authenticated;
grant select on ministries, events, magazine_issues to anon;
grant insert on suggestions to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- ---------- First admin ----------
-- Replace with your own details, then run this line once. Add everyone else from the Team page.
-- insert into members (email, full_name, title, ministry_id, role)
--   values ('you@andrew.cmu.edu', 'Your Name', 'Communications Minister', 'comms', 'admin');

-- ---------- Next ----------
-- Then run the files in supabase/migrations/ in order (001_events_hub.sql: registration, check-in, feedback;
-- 002_guild_profile.sql: editable Guild profile, cabinet profiles, photo uploads;
-- 003_surveys.sql: anonymous student surveys, results and issues;
-- 004_survey_return.sql: send part of a survey and come back later with a return code).
-- Re-run them after re-running this file, since this file resets all policies.
