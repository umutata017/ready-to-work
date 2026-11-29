-- Several technicians on one job, all equal: each does their own part and writes their own
-- report; whoever finishes last marks the whole job done.
--   jobs.technician_ids  everyone on the job
--   jobs.technician_id   stays, always the first of technician_ids, so older app versions
--                        and the technician foreign key keep working
--   jobs.completed_by    technician who marked the whole job done
--   jobs.completed_at    when
--   reports              one report per technician per job (was: one per job)
-- Safe to run more than once.

alter table public.jobs add column if not exists technician_ids text[];

update public.jobs
  set technician_ids = array[technician_id]
  where technician_ids is null or cardinality(technician_ids) = 0;

alter table public.jobs alter column technician_ids set default '{}';
alter table public.jobs alter column technician_ids set not null;

-- Keep the two columns in step, whichever one an app version writes.
create or replace function public.sync_job_technicians()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE'
     and new.technician_id is distinct from old.technician_id
     and new.technician_ids is not distinct from old.technician_ids then
    -- An older app changed only the single technician.
    new.technician_ids := array[new.technician_id];
  elsif new.technician_ids is null or cardinality(new.technician_ids) = 0 then
    new.technician_ids := array[new.technician_id];
  else
    -- No duplicates, order kept.
    select array_agg(t order by first_pos) into new.technician_ids
      from (
        select t, min(pos) as first_pos
        from unnest(new.technician_ids) with ordinality as u(t, pos)
        group by t
      ) d;
    new.technician_id := new.technician_ids[1];
  end if;
  return new;
end;
$$;

drop trigger if exists jobs_sync_technicians on public.jobs;
create trigger jobs_sync_technicians
before insert or update of technician_id, technician_ids on public.jobs
for each row execute function public.sync_job_technicians();

alter table public.jobs add column if not exists completed_by text;
alter table public.jobs add column if not exists completed_at timestamptz;

-- One report per technician per job instead of one per job.
alter table public.reports drop constraint if exists reports_job_id_key;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reports_job_technician_key') then
    alter table public.reports add constraint reports_job_technician_key unique (job_id, technician_id);
  end if;
end;
$$;

-- Demo reset: same as before, and the Boiler room renovation (which needs two technicians)
-- gets Technician A and B. The previous reset is kept under another name and called first.
do $$
begin
  if not exists (select 1 from pg_proc where proname = 'reset_demo_data_readiness') then
    alter function public.reset_demo_data() rename to reset_demo_data_readiness;
  end if;
end;
$$;
revoke all on function public.reset_demo_data_readiness() from anon, public;

create or replace function public.reset_demo_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.reset_demo_data_readiness();
  update public.jobs set technician_ids = array['tech-a', 'tech-b'] where id = 'J-2481';
end;
$$;

grant execute on function public.reset_demo_data() to anon;

notify pgrst, 'reload schema';
