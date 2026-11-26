-- Demo reset: plan the Heat pump installation (J-2482) one week after the reset day
-- instead of the next day. The Boiler room renovation (J-2481) stays on the reset day.
-- Same as the previous reset_demo_data(), plus the update at the end.
-- Safe to run more than once.
create or replace function public.reset_demo_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  week_later_start timestamptz;
  week_later_end timestamptz;
begin
  truncate table public.jobs, public.technicians cascade;
  perform public.seed_demo_data();

  insert into public.reports (
    id, job_id, technician_id, notes, nothing_to_report, follow_up_needed,
    status, submitted_at
  ) values (
    '00000000-0000-0000-0000-000000002491',
    'J-2491',
    'tech-b',
    'Replaced filters and checked the roof unit fan belts.',
    false,
    false,
    'submitted',
    '2026-11-03T12:00:00Z'
  );

  insert into public.report_materials (report_id, name, used, is_extra, position)
  values (
    '00000000-0000-0000-0000-000000002491',
    'Filter set F7',
    true,
    false,
    1
  );

  -- Seeded as "Tomorrow · 09:00 – 15:00"; move it to the same times a week after today.
  select scheduled_start + interval '6 days', scheduled_end + interval '6 days'
    into week_later_start, week_later_end
    from public.jobs
    where id = 'J-2482';
  if week_later_start is not null then
    update public.jobs
      set scheduled_start = week_later_start,
          scheduled_end = week_later_end,
          timeslot = to_char(week_later_start at time zone 'Europe/Amsterdam', 'Dy FMDD Mon · HH24:MI')
            || ' – ' || to_char(week_later_end at time zone 'Europe/Amsterdam', 'HH24:MI')
      where id = 'J-2482';
  end if;
end;
$$;

grant execute on function public.reset_demo_data() to anon;

notify pgrst, 'reload schema';
