-- Surveys: send part of the answers now and come back later to add or change them.
-- The first time a student sends answers, their browser makes a random return code. We keep only a scrambled
-- version of it with the answers: whoever has the code can update those answers, and nobody can tell who it is.
-- Run in the Supabase SQL Editor after 003. Safe to run more than once.

alter table survey_responses add column if not exists edit_key   text;        -- sha256 of the return code
alter table survey_responses add column if not exists updated_at timestamptz;
create unique index if not exists survey_responses_edit_key on survey_responses(survey_id, edit_key) where edit_key is not null;

create or replace function survey_key(p_token text) returns text language sql immutable as $$
  select case when coalesce(length(p_token), 0) >= 16 then encode(sha256(convert_to(p_token, 'UTF8')), 'hex') end
$$;

-- Send answers. With a known return code: replace that response's answers. Otherwise: a new response
-- (one per Andrew email, as before), remembered by the return code if one is given.
create or replace function submit_survey(p_slug text, p_email text, p_answers jsonb, p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare
  s surveys;
  k text := survey_key(p_token);
  em text;
  who text;
begin
  select * into s from surveys where slug = p_slug;
  if not found or s.status = 'draft' then raise exception 'This survey was not found.'; end if;
  if s.status = 'closed' or (s.closes_at is not null and s.closes_at <= now()) then
    raise exception 'This survey is closed. Thank you for your interest!';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then raise exception 'Your answers could not be read. Please try again.'; end if;
  if length(p_answers::text) > 60000 then raise exception 'Your answers are too long. Please shorten them a little.'; end if;

  if k is not null then
    update survey_responses set answers = p_answers, updated_at = now() where survey_id = s.id and edit_key = k;
    if found then return json_build_object('ok', true, 'updated', true); end if;
  end if;

  if coalesce(p_email, '') = '' then
    raise exception 'This return code was not found. Enter your Andrew email to send your answers.';
  end if;
  em := andrew_email(p_email);
  who := md5((select salt from app_secret) || ':survey:' || s.id || ':' || em);
  begin
    insert into survey_respondents (survey_id, respondent) values (s.id, who);
  exception when unique_violation then
    raise exception 'You have already sent answers to this survey. To add more, use the return code you were given.';
  end;
  insert into survey_responses (survey_id, answers, edit_key) values (s.id, p_answers, k);
  return json_build_object('ok', true, 'updated', false);
end $$;

-- The older three-argument form still works (no return code)
create or replace function submit_survey(p_slug text, p_email text, p_answers jsonb) returns json
language sql security definer set search_path = public as $$ select submit_survey(p_slug, p_email, p_answers, null) $$;

-- A student's own answers, for continuing on another device with the return code
create or replace function my_survey_answers(p_slug text, p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select r.answers from survey_responses r join surveys s on s.id = r.survey_id
  where s.slug = p_slug and survey_key(p_token) is not null and r.edit_key = survey_key(p_token)
$$;

revoke all on function submit_survey(text, text, jsonb, text), my_survey_answers(text, text) from public;
grant execute on function submit_survey(text, text, jsonb, text), submit_survey(text, text, jsonb), my_survey_answers(text, text) to anon, authenticated;
