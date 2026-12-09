-- Guild profile: the Guild's details, the cabinet's public profiles and photo uploads, all editable in /admin.
-- Run in the Supabase SQL Editor after schema.sql and 001. Safe to run more than once.

-- ---------- Cabinet profiles ----------
alter table members add column if not exists program text not null default '';   -- e.g. MS IT ’28
alter table members add column if not exists words   text not null default '';   -- three words, shown when there is no bio
alter table members add column if not exists sort    int;                         -- order on the site (empty: by ministry)

-- The elected 2026–2027 cabinet. Existing rows keep what they have; only empty fields are filled.
insert into members (email, full_name, title, ministry_id, program, words, bio, photo_url) values
  ('skayiran@andrew.cmu.edu', 'Kayiranga Sandrine', 'President', 'president', 'MS ECE ’28', 'Proactive, growth-oriented, accountable', '', '/cabinet/president.jpg'),
  ('tot@andrew.cmu.edu', 'Terrance Tenkorang', 'Vice President', 'vp', 'MS ECE ’28', 'Empathetic, resilient, accountable', '', '/cabinet/vp.jpg'),
  ('mdelphin@andrew.cmu.edu', 'Mukundwa Delphine', 'Auditor General', 'auditor', 'MS EAI ’28', 'Passionate, direct, empathetic', '', '/cabinet/auditor.jpg'),
  ('dadekeye@andrew.cmu.edu', 'Damilare Lekan Adekeye', 'Minister of Academics & Research', 'academic', 'MS ECE ’28', 'Competent, collaborative, advocate',
   'An engineer with a focus on robotics and energy, Damilare is the link between students and faculty: helping students excel and making sure research and career opportunities reach everyone.', '/cabinet/academics.jpg'),
  ('abdoulaz@andrew.cmu.edu', 'Abdoulaye Zakaria Djerou', 'Minister of Communications', 'comms', 'MS IT ’28', 'Proactive, communicative, inclusive', '', '/cabinet/comms.jpg'),
  ('iizanyib@andrew.cmu.edu', 'Yvette Izanyibuka', 'Minister of Social Affairs', 'social', 'MS IT ’28', 'Approachable, dependable, team player',
   'With fellow ministers, club leaders and the Student Affairs Office, Yvette creates opportunities to connect, explore and unwind, making student life enjoyable, memorable and inclusive.', '/cabinet/social.jpg'),
  ('eokonkwo@andrew.cmu.edu', 'Okonkwo Ebuka Godwin', 'Treasurer', 'finance', 'MS ECE ’28', 'Driven, cheerful, honest', '', '/cabinet/treasurer.jpg'),
  ('wwanjohi@andrew.cmu.edu', 'Wamuyu Wanjohi', 'Minister of International Students Affairs & Inclusion', 'intl', 'MS IT ’28', 'Curious, solution-oriented, approachable', '', '/cabinet/intl.jpg'),
  ('foyedira@andrew.cmu.edu', 'Francis Akindapo Oyediran', 'Minister of Sports & Wellness', 'sports', 'MS EAI ’28', 'Passionate, energetic, competitive', '', '/cabinet/sports.jpg')
on conflict (email) do update set
  title     = case when members.title = ''     then excluded.title     else members.title end,
  program   = case when members.program = ''   then excluded.program   else members.program end,
  words     = case when members.words = ''     then excluded.words     else members.words end,
  bio       = case when members.bio = ''       then excluded.bio       else members.bio end,
  photo_url = case when members.photo_url = '' then excluded.photo_url else members.photo_url end;

-- The public view gains programme, words, contact email and order (it only lists members marked public)
drop view if exists public_cabinet;
create view public_cabinet as
  select m.full_name, m.title, m.ministry_id, m.bio, m.photo_url, m.program, m.words, m.email,
         coalesce(m.sort, n.sort, 99) as sort
  from members m left join ministries n on n.id = m.ministry_id
  where m.public;
grant select on public_cabinet to anon, authenticated;

-- ---------- The Guild's own details (one row) ----------
create table if not exists guild_settings (
  id            int primary key default 1 check (id = 1),
  name          text not null default 'CMU-Africa Student Guild',
  term          text not null default '2026–2027',
  email         text not null default 'africa-students-guild@andrew.cmu.edu',
  photo_url     text not null default '/guild.jpg',
  photo_caption text not null default 'The 2026–2027 Guild cabinet at its inauguration',
  updated_at    timestamptz not null default now()
);
insert into guild_settings (id) values (1) on conflict (id) do nothing;

alter table guild_settings enable row level security;
drop policy if exists guild_read on guild_settings;
drop policy if exists guild_edit on guild_settings;
create policy guild_read on guild_settings for select using (true);
create policy guild_edit on guild_settings for update using (is_comms()) with check (is_comms() and id = 1);
grant select on guild_settings to anon, authenticated;
grant update on guild_settings to authenticated;

-- ---------- Photo uploads (Supabase Storage bucket "guild", public to read) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('guild', 'guild', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Team members upload; uploaders (or comms) replace and delete. Reading is public through the bucket.
drop policy if exists guild_photos_upload on storage.objects;
drop policy if exists guild_photos_change on storage.objects;
drop policy if exists guild_photos_delete on storage.objects;
create policy guild_photos_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'guild' and public.is_member());
create policy guild_photos_change on storage.objects for update to authenticated
  using (bucket_id = 'guild' and (owner = auth.uid() or public.is_comms()));
create policy guild_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'guild' and (owner = auth.uid() or public.is_comms()));
