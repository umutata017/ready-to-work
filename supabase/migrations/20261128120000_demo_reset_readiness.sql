-- Demo reset with a readiness scenario (run after the workspace-confirmation and
-- document-versions migrations). Everything is relative to the reset day:
--   Boiler room renovation (today, Technician A): workspace confirmed by the site contact;
--     "Flue layout Rev B" replaced Rev A yesterday and is not confirmed yet -> Check
--     (plus a boiler datasheet, type Specification)
--   Switchboard upgrade (today, Technician B): ready, workspace free        -> Go
--   Kitchen extraction duct (next working day, Technician B): the site says
--     the workspace is not free                                             -> No-go
--   Heat pump installation (a week later, Technician A): not confirmed yet
-- The demo documents are PDFs that ship with the app (public/demo/…), so a reset keeps them.
-- Same as the previous reset_demo_data() otherwise. Safe to run more than once.
create or replace function public.reset_demo_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  week_later_start timestamptz;
  week_later_end timestamptz;
  today date := (now() at time zone 'Europe/Amsterdam')::date;
  next_day date := today + 1;
  kitchen_id text;
  kitchen_start timestamptz;
  kitchen_end timestamptz;
  rev_a uuid := gen_random_uuid();
  rev_b uuid := gen_random_uuid();
  datasheet uuid := gen_random_uuid();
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
  values ('00000000-0000-0000-0000-000000002491', 'Filter set F7', true, false, 1);

  -- Heat pump: seeded as "Tomorrow · 09:00 – 15:00"; move it to the same times a week after today.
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

  -- Workspace confirmations and site contacts.
  update public.jobs
    set workspace_state = 'free', workspace_by = 'site', workspace_at = now() - interval '1 day 2 hours',
        workspace_note = null, workspace_available = true,
        site_contact_name = 'Mr. de Vries', site_contact_phone = '06 2345 6789'
    where id = 'J-2481';
  update public.jobs
    set workspace_state = 'unconfirmed', workspace_by = null, workspace_at = null,
        workspace_note = null, workspace_available = false,
        site_contact_name = 'Mrs. Bakker', site_contact_phone = '06 1234 5678'
    where id = 'J-2482';
  update public.jobs
    set workspace_state = 'free', workspace_by = 'tech-b', workspace_at = now() - interval '1 hour',
        workspace_available = true,
        site_contact_name = 'Mr. de Groot', site_contact_phone = '06 4567 8901'
    where id = 'J-2490';
  update public.jobs
    set workspace_state = 'free', workspace_by = 'tech-b', workspace_at = '2026-11-03T07:55:00Z',
        workspace_available = true
    where id = 'J-2491';

  insert into public.job_updates (id, job_id, kind, field, old_value, new_value, message, notify, actor, created_at)
  values ('u-2481-ws', 'J-2481', 'workspace', 'Workspace', 'Not confirmed', 'Free',
          'Boiler room is empty, key at reception.', false, 'site', now() - interval '1 day 2 hours');

  -- Documents: a datasheet, and the flue layout where Rev B replaced Rev A yesterday.
  insert into public.job_files (id, job_id, kind, name, storage_path, size_bytes, content_type, uploaded_by, created_at,
                                title, doc_type, replaced_by, replaced_at, change_note, confirmed_at, confirmed_by)
  values
    (datasheet, 'J-2481', 'file', 'boiler-datasheet.pdf', 'demo/boiler-datasheet.pdf', 1539, 'application/pdf',
     'supervisor', now() - interval '5 days', 'Boiler datasheet HR 45 kW', 'Specification', null, null, null, null, null),
    (rev_b, 'J-2481', 'file', 'flue-layout-rev-b.pdf', 'demo/flue-layout-rev-b.pdf', 1520, 'application/pdf',
     'supervisor', now() - interval '20 hours', 'Flue layout Rev B', 'Drawing', null, null,
     'Flue moved 40 cm left to clear the beam.', null, null),
    (rev_a, 'J-2481', 'file', 'flue-layout-rev-a.pdf', 'demo/flue-layout-rev-a.pdf', 1485, 'application/pdf',
     'supervisor', now() - interval '4 days', 'Flue layout Rev A', 'Drawing', rev_b, now() - interval '20 hours',
     null, null, null);

  insert into public.job_updates (id, job_id, kind, field, old_value, new_value, message, notify, actor, created_at)
  values ('u-2481-doc', 'J-2481', 'edited', 'Document (drawing)', 'Flue layout Rev A', 'Flue layout Rev B',
          'Flue moved 40 cm left to clear the beam.', true, 'supervisor', now() - interval '20 hours');

  -- Kitchen extraction duct on the next working day: the site says the workspace is not free.
  while extract(isodow from next_day) in (6, 7) loop
    next_day := next_day + 1;
  end loop;
  kitchen_start := (next_day + time '08:00') at time zone 'Europe/Amsterdam';
  kitchen_end := (next_day + time '13:00') at time zone 'Europe/Amsterdam';

  insert into public.jobs (technician_id, project, customer, address, timeslot, scheduled_start, scheduled_end,
                           job_type, status, workspace_available, workspace_state, workspace_by, workspace_at,
                           workspace_note, site_contact_name, site_contact_phone, created_at, updated_at)
  values ('tech-b', 'Kitchen extraction duct', 'Hotel De Linde', 'Stationsplein 5, Amersfoort',
          to_char(kitchen_start at time zone 'Europe/Amsterdam', 'Dy FMDD Mon · HH24:MI')
            || ' – ' || to_char(kitchen_end at time zone 'Europe/Amsterdam', 'HH24:MI'),
          kitchen_start, kitchen_end, 'Mechanical', 'not-started', false, 'not-free', 'site',
          now() - interval '3 hours', 'Painters are still working in the kitchen this week.',
          'Mr. Jansen', '06 3456 7890', now() - interval '3 days', now() - interval '3 hours')
  returning id into kitchen_id;

  insert into public.job_tasks (id, job_id, label, position) values
    (kitchen_id || '-t1', kitchen_id, 'Remove old extraction hood', 1),
    (kitchen_id || '-t2', kitchen_id, 'Mount new duct to roof fan', 2),
    (kitchen_id || '-t3', kitchen_id, 'Test airflow and noise', 3);

  insert into public.required_items (id, job_id, label, kind, position) values
    (kitchen_id || '-i1', kitchen_id, 'Duct set 250 mm', 'material', 1),
    (kitchen_id || '-i2', kitchen_id, 'Mobile scaffold', 'equipment', 2),
    (kitchen_id || '-i3', kitchen_id, '2 technicians', 'personnel', 3);

  insert into public.job_updates (id, job_id, kind, field, old_value, new_value, message, notify, actor, created_at, seen_at)
  values
    (kitchen_id || '-u1', kitchen_id, 'created', 'Job', '', 'Kitchen extraction duct', null, true, 'supervisor',
     now() - interval '3 days', now() - interval '3 days' + interval '20 minutes'),
    (kitchen_id || '-ws', kitchen_id, 'workspace', 'Workspace', 'Not confirmed', 'Not free',
     'Painters are still working in the kitchen this week.', true, 'site', now() - interval '3 hours', null);
end;
$$;

grant execute on function public.reset_demo_data() to anon;

notify pgrst, 'reload schema';
