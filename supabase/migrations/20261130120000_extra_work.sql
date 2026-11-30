-- On site, a technician finds work that was not planned. They ask for it from the job;
-- the supervisor extends the same job (more tasks, more days, another technician).
-- Stored as a history entry of kind 'extra-work': new_value = the extra tasks (one per line),
-- old_value = extra working days estimated ('' = not sure), message = who is needed,
-- actor = the technician, seen_at / seen_by = when the supervisor planned it.
-- Safe to run more than once.

alter table public.job_updates drop constraint if exists job_updates_kind_check;
alter table public.job_updates
  add constraint job_updates_kind_check
  check (kind in ('created', 'assigned', 'reassigned', 'edited', 'ready', 'started', 'cancelled', 'workspace', 'problem', 'extra-work'));

notify pgrst, 'reload schema';
