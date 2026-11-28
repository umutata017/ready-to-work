-- Workspace confirmed before the technician travels, not only on arrival.
--   jobs.workspace_state   'unconfirmed' | 'free' | 'not-free'
--   jobs.workspace_by      'site' (site contact via the link), 'supervisor', or a technician id
--   jobs.workspace_at      when it was confirmed
--   jobs.workspace_note    e.g. "Painters still working until Friday"
--   jobs.site_contact_*    who to ask on site
--   jobs.confirm_code      random code in the link the site contact opens (/confirm/<code>)
-- workspace_available stays and follows workspace_state (true only when 'free'),
-- so older app versions keep working.
-- Safe to run more than once.

alter table public.jobs add column if not exists workspace_state text not null default 'unconfirmed';
alter table public.jobs add column if not exists workspace_by text;
alter table public.jobs add column if not exists workspace_at timestamptz;
alter table public.jobs add column if not exists workspace_note text;
alter table public.jobs add column if not exists site_contact_name text;
alter table public.jobs add column if not exists site_contact_phone text;
alter table public.jobs add column if not exists confirm_code text;

alter table public.jobs drop constraint if exists jobs_workspace_state_check;
alter table public.jobs
  add constraint jobs_workspace_state_check
  check (workspace_state in ('unconfirmed', 'free', 'not-free'));

-- Existing jobs: keep what the old switch said.
update public.jobs
  set workspace_state = case when workspace_available then 'free' else 'not-free' end
  where workspace_by is null and workspace_at is null and workspace_state = 'unconfirmed';

alter table public.jobs
  alter column confirm_code set default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
update public.jobs
  set confirm_code = substr(replace(gen_random_uuid()::text, '-', ''), 1, 16)
  where confirm_code is null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'jobs_confirm_code_key') then
    alter table public.jobs add constraint jobs_confirm_code_key unique (confirm_code);
  end if;
end;
$$;

alter table public.job_updates drop constraint if exists job_updates_kind_check;
alter table public.job_updates
  add constraint job_updates_kind_check
  check (kind in ('created', 'assigned', 'reassigned', 'edited', 'ready', 'started', 'cancelled', 'workspace'));

create or replace function public.workspace_state_label(state text)
returns text
language sql
immutable
as $$
  select case state when 'free' then 'Free' when 'not-free' then 'Not free' else 'Not confirmed' end;
$$;

-- What the site contact sees after opening the link. Only the job with that code.
create or replace function public.workspace_request(code text)
returns table (
  project text,
  customer text,
  address text,
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  workspace_state text,
  workspace_by text,
  workspace_at timestamptz,
  workspace_note text,
  site_contact_name text,
  cancelled boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select j.project, j.customer, j.address, j.scheduled_start, j.scheduled_end,
         j.workspace_state, j.workspace_by, j.workspace_at, j.workspace_note,
         j.site_contact_name, j.cancel_reason is not null
  from public.jobs j
  where j.confirm_code = code
    and length(code) >= 12;
$$;

-- The site contact's answer. Writes the job and a history line; the technician gets a
-- banner when the workspace is not free, or becomes free again after it was not.
create or replace function public.answer_workspace_request(code text, free boolean, note text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  job public.jobs%rowtype;
  next_state text := case when free then 'free' else 'not-free' end;
  clean_note text := nullif(trim(coalesce(note, '')), '');
begin
  if code is null or length(code) < 12 then
    raise exception 'This link is not valid.';
  end if;
  select * into job from public.jobs where confirm_code = code for update;
  if not found then
    raise exception 'This link is not valid.';
  end if;
  if job.cancel_reason is not null then
    raise exception 'This job was cancelled. No answer is needed.';
  end if;

  update public.jobs
    set workspace_state = next_state,
        workspace_by = 'site',
        workspace_at = now(),
        workspace_note = clean_note,
        workspace_available = free,
        updated_at = now()
    where id = job.id;

  insert into public.job_updates (id, job_id, kind, field, old_value, new_value, message, notify, actor, created_at)
  values (
    job.id || '-ws-' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
    job.id,
    'workspace',
    'Workspace',
    public.workspace_state_label(job.workspace_state),
    public.workspace_state_label(next_state),
    clean_note,
    next_state = 'not-free' or job.workspace_state = 'not-free',
    'site',
    now()
  );
  return next_state;
end;
$$;

grant execute on function public.workspace_request(text) to anon;
grant execute on function public.answer_workspace_request(text, boolean, text) to anon;

notify pgrst, 'reload schema';
