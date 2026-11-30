-- Test feedback: technicians tick off each task during the job; the supervisor sees the
-- progress live (job_tasks is already in the realtime publication).
-- Safe to run more than once.

alter table public.job_tasks add column if not exists done_at timestamptz;
alter table public.job_tasks add column if not exists done_by text;

notify pgrst, 'reload schema';
