-- Who did what, and when work actually started.
--   job_updates.actor   technician id or 'supervisor' for the person who made the change
--   job_updates.seen_by technician id that tapped "Mark update as seen"
--   jobs.started_at     set when the technician taps "Start work" after the ready check
-- Older rows keep null: the app then shows the role instead of a name.
-- Safe to run more than once.

alter table public.job_updates add column if not exists actor text;
alter table public.job_updates add column if not exists seen_by text;
alter table public.jobs add column if not exists started_at timestamptz;

alter table public.job_updates drop constraint if exists job_updates_kind_check;
alter table public.job_updates
  add constraint job_updates_kind_check
  check (kind in ('created', 'assigned', 'reassigned', 'edited', 'ready', 'started', 'cancelled'));

notify pgrst, 'reload schema';
