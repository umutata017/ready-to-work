-- Extra work after a technician already handed in their report: when the supervisor plans the
-- extra work for that same technician, they write a second report ("part 2") on the same job.
-- Each part is its own row; the first report stays as it was (submitted / reviewed).
-- Safe to run more than once.

alter table public.reports add column if not exists part integer not null default 1;

alter table public.reports drop constraint if exists reports_job_technician_key;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reports_job_technician_part_key') then
    alter table public.reports add constraint reports_job_technician_part_key unique (job_id, technician_id, part);
  end if;
end;
$$;

notify pgrst, 'reload schema';
