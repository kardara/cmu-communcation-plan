-- Surveys: anonymous student surveys (e.g. the campus life survey), their results, and the issues
-- the Guild takes on from them. Run in the Supabase SQL Editor after 001 and 002. Safe to run more than once.

-- ---------- Surveys ----------
create table if not exists surveys (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  text not null default my_email(),
  slug        text unique,
  title       text not null,
  intro       text not null default '',
  thank_you   text not null default '',
  status      text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  closes_at   timestamptz,
  -- [{ id, title, description, questions: [{ id, type, label, help, required, options, rows, scale, max, segment, ministry_id }] }]
  sections    jsonb not null default '[]'::jsonb
);

create or replace function surveys_set_slug() returns trigger language plpgsql as $$
begin
  if new.slug is null or new.slug = '' then
    new.slug := coalesce(nullif(trim(both '-' from regexp_replace(lower(new.title), '[^a-z0-9]+', '-', 'g')), ''), 'survey')
                || '-' || substr(md5(gen_random_uuid()::text), 1, 4);
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists surveys_set_slug on surveys;
create trigger surveys_set_slug before insert or update on surveys for each row execute function surveys_set_slug();

-- ---------- Responses (no email, no link to who answered) ----------
create table if not exists survey_responses (
  id         uuid primary key default gen_random_uuid(),
  survey_id  uuid not null references surveys(id) on delete cascade,
  created_at timestamptz not null default now(),
  answers    jsonb not null default '{}'::jsonb
);
create index if not exists survey_responses_survey on survey_responses(survey_id);

-- Who has answered, kept apart from the answers: a salted one-way code, no time, no link to a response.
-- It only stops people from answering twice.
create table if not exists survey_respondents (
  survey_id  uuid not null references surveys(id) on delete cascade,
  respondent text not null,
  primary key (survey_id, respondent)
);

-- ---------- Issues the Guild takes on from the answers ----------
create table if not exists survey_issues (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  text not null default my_email(),
  survey_id   uuid not null references surveys(id) on delete cascade,
  title       text not null,
  details     text not null default '',      -- usually the student's words
  ministry_id text references ministries(id),
  status      text not null default 'open' check (status in ('open', 'in_progress', 'done')),
  note        text not null default ''       -- what the Guild did about it
);

-- ---------- Access ----------
alter table surveys            enable row level security;
alter table survey_responses   enable row level security;
alter table survey_respondents enable row level security; -- no policies: nobody reads it through the API
alter table survey_issues      enable row level security;

drop policy if exists surveys_read  on surveys;
drop policy if exists surveys_comms on surveys;
create policy surveys_read  on surveys for select using (is_member());
create policy surveys_comms on surveys for all using (is_comms()) with check (is_comms());

drop policy if exists survey_responses_read   on survey_responses;
drop policy if exists survey_responses_delete on survey_responses;
create policy survey_responses_read   on survey_responses for select using (is_member());
create policy survey_responses_delete on survey_responses for delete using (is_comms());

drop policy if exists survey_issues_read   on survey_issues;
drop policy if exists survey_issues_comms  on survey_issues;
drop policy if exists survey_issues_owner  on survey_issues;
create policy survey_issues_read  on survey_issues for select using (is_member());
create policy survey_issues_comms on survey_issues for all using (is_comms()) with check (is_comms());
create policy survey_issues_owner on survey_issues for update
  using (ministry_id = my_ministry()) with check (ministry_id = my_ministry());

grant select, insert, update, delete on surveys, survey_issues to authenticated;
grant select, delete on survey_responses to authenticated;
revoke all on survey_respondents from anon, authenticated;

-- ---------- Public functions ----------
-- The survey a student opens (open or closed ones only; drafts stay private)
create or replace function public_survey(p_slug text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', s.id, 'slug', s.slug, 'title', s.title, 'intro', s.intro, 'thank_you', s.thank_you,
    'status', case when s.status = 'open' and s.closes_at is not null and s.closes_at <= now() then 'closed' else s.status end,
    'closes_at', s.closes_at, 'sections', s.sections,
    'responses', (select count(*) from survey_responses r where r.survey_id = s.id))
  from surveys s
  where s.slug = p_slug and s.status in ('open', 'closed')
$$;

create or replace function submit_survey(p_slug text, p_email text, p_answers jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare
  s surveys;
  em text := andrew_email(p_email);
  who text;
begin
  select * into s from surveys where slug = p_slug;
  if not found or s.status = 'draft' then raise exception 'This survey was not found.'; end if;
  if s.status = 'closed' or (s.closes_at is not null and s.closes_at <= now()) then
    raise exception 'This survey is closed. Thank you for your interest!';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then raise exception 'Your answers could not be read. Please try again.'; end if;
  if length(p_answers::text) > 60000 then raise exception 'Your answers are too long. Please shorten them a little.'; end if;

  who := md5((select salt from app_secret) || ':survey:' || s.id || ':' || em);
  begin
    insert into survey_respondents (survey_id, respondent) values (s.id, who);
  exception when unique_violation then
    raise exception 'You have already answered this survey. Thank you!';
  end;
  insert into survey_responses (survey_id, answers) values (s.id, p_answers);
  return json_build_object('ok', true);
end $$;

revoke all on function public_survey(text), submit_survey(text, text, jsonb) from public;
grant execute on function public_survey(text), submit_survey(text, text, jsonb) to anon, authenticated;
