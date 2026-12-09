-- Events hub: registration (with capacity and waitlist), QR check-in, anonymous feedback.
-- Safe to run more than once. Run it in Supabase → SQL Editor after schema.sql.
--
-- Students never read these tables directly. They go through the functions at the bottom
-- (public_event, register_for_event, check_in, submit_feedback), which check every input.
-- Ministers see the registrations and feedback of their own ministry's events; comms see all.

-- ---------- Event settings ----------
alter table events add column if not exists slug              text;
alter table events add column if not exists registration_open boolean not null default false;
alter table events add column if not exists capacity          int check (capacity is null or capacity > 0);
alter table events add column if not exists questions         jsonb not null default '[]'::jsonb;
alter table events add column if not exists feedback_open     boolean not null default true;
create unique index if not exists events_slug_key on events (slug);

-- Every event gets a short web address, e.g. /e/culture-night-4f2a
create or replace function events_set_slug() returns trigger language plpgsql as $$
begin
  if new.slug is null or new.slug = '' then
    new.slug := coalesce(nullif(trim(both '-' from left(lower(regexp_replace(new.title, '[^a-zA-Z0-9]+', '-', 'g')), 48)), ''), 'event')
                || '-' || left(md5(random()::text), 4);
  end if;
  return new;
end $$;
drop trigger if exists events_set_slug on events;
create trigger events_set_slug before insert or update on events for each row execute function events_set_slug();
update events set slug = null where slug is null; -- fills slugs for existing events

-- ---------- Check-in codes (kept out of the public events table) ----------
create table if not exists event_checkin (
  event_id uuid primary key references events(id) on delete cascade,
  code     text not null default left(replace(gen_random_uuid()::text, '-', ''), 12)
);

create or replace function events_add_checkin() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into event_checkin (event_id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists events_add_checkin on events;
create trigger events_add_checkin after insert on events for each row execute function events_add_checkin();
insert into event_checkin (event_id) select id from events on conflict do nothing;

-- ---------- Registrations ----------
create table if not exists registrations (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references events(id) on delete cascade,
  created_at    timestamptz not null default now(),
  email         text not null,
  full_name     text not null default '',
  program       text not null default '',
  answers       jsonb not null default '{}'::jsonb,
  status        text not null default 'registered' check (status in ('registered', 'waitlist', 'cancelled', 'walk_in')),
  checked_in_at timestamptz,
  unique (event_id, email)
);

-- ---------- Feedback (anonymous: no name or email is stored) ----------
create table if not exists feedback (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references events(id) on delete cascade,
  created_at   timestamptz not null default now(),
  rating       int  not null check (rating between 1 and 5),
  would_return text not null default '' check (would_return in ('', 'yes', 'maybe', 'no')),
  liked        text not null default '',
  improve      text not null default '',
  attended     boolean not null default false,
  respondent   text not null, -- salted hash of the email: one answer per person, without knowing who
  unique (event_id, respondent)
);

-- A secret salt nobody can read through the API (RLS on, no policies)
create table if not exists app_secret (
  id   int primary key default 1 check (id = 1),
  salt text not null default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
);
insert into app_secret default values on conflict do nothing;

-- ---------- Access ----------
alter table event_checkin enable row level security;
alter table registrations enable row level security;
alter table feedback      enable row level security;
alter table app_secret    enable row level security;

create or replace function can_manage_event(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_comms() or (is_member() and exists (select 1 from events where id = e and ministry_id = my_ministry()))
$$;

drop policy if exists event_checkin_read   on event_checkin;
drop policy if exists event_checkin_update on event_checkin;
create policy event_checkin_read   on event_checkin for select using (can_manage_event(event_id));
create policy event_checkin_update on event_checkin for update using (can_manage_event(event_id)) with check (can_manage_event(event_id));

drop policy if exists registrations_read   on registrations;
drop policy if exists registrations_insert on registrations;
drop policy if exists registrations_update on registrations;
drop policy if exists registrations_delete on registrations;
create policy registrations_read   on registrations for select using (can_manage_event(event_id));
create policy registrations_insert on registrations for insert with check (can_manage_event(event_id));
create policy registrations_update on registrations for update using (can_manage_event(event_id)) with check (can_manage_event(event_id));
create policy registrations_delete on registrations for delete using (can_manage_event(event_id));

drop policy if exists feedback_read   on feedback;
drop policy if exists feedback_delete on feedback;
create policy feedback_read   on feedback for select using (can_manage_event(event_id));
create policy feedback_delete on feedback for delete using (can_manage_event(event_id));

revoke all on app_secret from anon, authenticated;
grant select, update                 on event_checkin to authenticated;
grant select, insert, update, delete on registrations to authenticated;
grant select, delete                 on feedback      to authenticated;

-- ---------- What students can do ----------
-- Event details for the public event page, with the number of places taken
create or replace function public_event(p_slug text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', e.id, 'slug', e.slug, 'title', e.title, 'starts_at', e.starts_at, 'ends_at', e.ends_at,
    'location', e.location, 'description', e.description, 'link', e.link, 'ministry', m.name,
    'registration_open', e.registration_open, 'capacity', e.capacity, 'questions', e.questions,
    'feedback_open', e.feedback_open,
    'taken', (select count(*) from registrations r where r.event_id = e.id and r.status in ('registered', 'walk_in'))
  )
  from events e left join ministries m on m.id = e.ministry_id
  where e.slug = p_slug and e.public
$$;

create or replace function andrew_email(p text) returns text language plpgsql immutable as $$
declare em text := lower(trim(coalesce(p, '')));
begin
  if em !~ '^[a-z0-9._%+-]+@andrew\.cmu\.edu$' then
    raise exception 'Please use your Andrew email (yourid@andrew.cmu.edu).';
  end if;
  return em;
end $$;

-- Register; joins the waitlist when the event is full
create or replace function register_for_event(p_slug text, p_email text, p_name text, p_program text, p_answers jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare
  e   events;
  em  text := andrew_email(p_email);
  old registrations;
  n   int;
  st  text;
begin
  select * into e from events where slug = p_slug and public;
  if not found then raise exception 'This event was not found.'; end if;
  if not e.registration_open then raise exception 'Registration is closed for this event.'; end if;
  if e.starts_at < now() - interval '2 hours' then raise exception 'This event has already taken place.'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Please enter your name.'; end if;

  select * into old from registrations where event_id = e.id and email = em;
  if found and old.status <> 'cancelled' then
    return json_build_object('status', old.status, 'already', true);
  end if;

  perform pg_advisory_xact_lock(hashtext(e.id::text)); -- one registration at a time per event
  select count(*) into n from registrations where event_id = e.id and status in ('registered', 'walk_in');
  st := case when e.capacity is not null and n >= e.capacity then 'waitlist' else 'registered' end;

  insert into registrations (event_id, email, full_name, program, answers, status)
  values (e.id, em, left(trim(p_name), 120), left(coalesce(p_program, ''), 60), coalesce(p_answers, '{}'::jsonb), st)
  on conflict (event_id, email) do update
    set full_name = excluded.full_name, program = excluded.program, answers = excluded.answers,
        status = excluded.status, created_at = now();
  return json_build_object('status', st, 'already', false);
end $$;

-- Check in with the code from the QR at the door; people who didn't register come in as walk-ins
create or replace function check_in(p_slug text, p_code text, p_email text, p_name text)
returns json language plpgsql security definer set search_path = public as $$
declare
  e   events;
  em  text := andrew_email(p_email);
  r   registrations;
begin
  select ev.* into e from events ev join event_checkin c on c.event_id = ev.id
  where ev.slug = p_slug and c.code = p_code;
  if not found then raise exception 'This check-in link is not valid. Scan the QR code at the event again.'; end if;
  if now() < e.starts_at - interval '3 hours' or now() > coalesce(e.ends_at, e.starts_at) + interval '6 hours' then
    raise exception 'Check-in is only open around the time of the event.';
  end if;

  update registrations
     set checked_in_at = coalesce(checked_in_at, now()),
         status = case when status in ('waitlist', 'cancelled') then 'walk_in' else status end
   where event_id = e.id and email = em
  returning * into r;

  if not found then
    if coalesce(trim(p_name), '') = '' then raise exception 'Please enter your name.'; end if;
    insert into registrations (event_id, email, full_name, status, checked_in_at)
    values (e.id, em, left(trim(p_name), 120), 'walk_in', now())
    returning * into r;
  end if;
  return json_build_object('name', r.full_name, 'title', e.title);
end $$;

-- Anonymous feedback, one per person per event
create or replace function submit_feedback(p_slug text, p_email text, p_rating int, p_return text, p_liked text, p_improve text)
returns json language plpgsql security definer set search_path = public as $$
declare
  e   events;
  em  text := andrew_email(p_email);
  who text;
begin
  select * into e from events where slug = p_slug and public;
  if not found then raise exception 'This event was not found.'; end if;
  if not e.feedback_open then raise exception 'Feedback is closed for this event.'; end if;
  if now() < e.starts_at then raise exception 'Feedback opens once the event has started.'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Please choose a rating from 1 to 5.'; end if;
  if coalesce(p_return, '') not in ('', 'yes', 'maybe', 'no') then raise exception 'Please choose yes, maybe or no.'; end if;

  who := md5((select salt from app_secret) || ':' || e.id || ':' || em);
  insert into feedback (event_id, rating, would_return, liked, improve, attended, respondent)
  values (
    e.id, p_rating, coalesce(p_return, ''), left(coalesce(p_liked, ''), 2000), left(coalesce(p_improve, ''), 2000),
    exists (select 1 from registrations where event_id = e.id and email = em and checked_in_at is not null),
    who
  );
  return json_build_object('ok', true);
exception when unique_violation then
  raise exception 'You have already sent feedback for this event. Thank you!';
end $$;

grant execute on function public_event(text)                                     to anon, authenticated;
grant execute on function register_for_event(text, text, text, text, jsonb)      to anon, authenticated;
grant execute on function check_in(text, text, text, text)                       to anon, authenticated;
grant execute on function submit_feedback(text, text, int, text, text, text)     to anon, authenticated;
