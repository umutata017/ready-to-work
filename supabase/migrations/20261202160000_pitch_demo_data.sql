-- Expand the shared demo to four technicians and a realistic job timeline.
-- All customers, notes and technicians below are fictitious.

create or replace function public.seed_pitch_demo_data()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_job record;
  v_task record;
  v_item jsonb;
  v_technician text;
  v_job_id text;
  v_report_id uuid;
  v_today date := (now() at time zone 'Europe/Amsterdam')::date;
  v_job_date date;
  v_start timestamptz;
  v_end timestamptz;
  v_created_at timestamptz;
  v_item_state text;
  v_item_position integer;
begin
  insert into public.technicians (id, name) values
    ('tech-a', 'Technician A'),
    ('tech-b', 'Technician B'),
    ('tech-c', 'Technician C'),
    ('tech-d', 'Technician D')
  on conflict (id) do update set name = excluded.name;

  create temporary table pitch_seed_job_ids (
    seed_key text primary key,
    job_id text not null
  ) on commit drop;

  for v_job in
    select *
    from jsonb_to_recordset($seed$
      [
        {
          "seed_key":"past-boiler-replacement","day_offset":-5,"duration_days":1,"start_time":"08:00","end_time":"15:00","exact_date":false,
          "technicians":["tech-a"],"project":"Boiler replacement","customer":"Alder Court Property Group","address":"Demo Business Park 14, Utrecht","job_type":"Heating","status":"done","workspace_state":"free",
          "tasks":["Isolate and drain the heating circuit","Remove the old boiler","Install the condensing boiler","Pressure-test and commission"],
          "items":[{"label":"Flue kit 150 mm","kind":"material","state":"available"},{"label":"Copper pipe 15 mm (5 m)","kind":"material","state":"available"},{"label":"Voltage tester","kind":"equipment","state":"available"}],
          "report_notes":"Replaced the boiler and commissioned the system. Pressure held and heating loop is operating normally.","report_status":"reviewed","report_problem_tag":"Wrong specification","report_problem_note":"The supplied flue kit was 130 mm; the approved specification calls for 150 mm.","report_material":"Flue kit 150 mm","report_follow_up":true,"report_follow_up_text":"Confirm the revised flue specification is used on the next phase."
        },
        {
          "seed_key":"past-heat-pump-service","day_offset":-10,"duration_days":1,"start_time":"09:00","end_time":"15:00","exact_date":false,
          "technicians":["tech-c"],"project":"Heat pump commissioning","customer":"Meadowgate Health Centre","address":"Demo Lane 28, Amersfoort","job_type":"Mechanical","status":"done","workspace_state":"free",
          "tasks":["Check outdoor unit mounting","Pressure-test refrigerant circuit","Vacuum and charge the system","Test controls and hand over"],
          "items":[{"label":"Vacuum pump","kind":"equipment","state":"available"},{"label":"Refrigerant R32 (9 kg)","kind":"material","state":"available"},{"label":"Copper pipe 15 mm (5 m)","kind":"material","state":"available"}],
          "report_notes":"Completed commissioning checks and recorded stable operating pressures. The split vacuum-pump hose was replaced before testing.","report_status":"submitted","report_problem_tag":"Missing equipment","report_problem_note":"The pump hose was damaged, so commissioning paused until a spare hose arrived.","report_material":"Refrigerant R32 (9 kg)","report_follow_up":true,"report_follow_up_text":"Add a spare vacuum-pump hose to the service-van checklist."
        },
        {
          "seed_key":"past-switchboard-inspection","day_offset":-15,"duration_days":1,"start_time":"08:00","end_time":"16:00","exact_date":false,
          "technicians":["tech-b","tech-d"],"project":"Distribution board upgrade","customer":"North Dock Logistics","address":"Demo Quay 6, Rotterdam","job_type":"Electrical","status":"done","workspace_state":"free",
          "tasks":["Isolate and verify the incoming supply","Replace the distribution board","Label final circuits","Test and document the installation"],
          "items":[{"label":"Switchboard 40A","kind":"material","state":"available"},{"label":"Voltage tester","kind":"equipment","state":"available"},{"label":"Hammer drill","kind":"equipment","state":"available"}],
          "report_notes":"Replaced and labelled the distribution board. Final tests passed and the updated circuit schedule was handed to the site manager.","report_status":"reviewed","report_problem_tag":"Wrong specification","report_problem_note":"The first breaker schedule did not match the panel rating; the supervisor confirmed the correct rating before installation.","report_material":"Switchboard 40A","report_follow_up":false
        },
        {
          "seed_key":"past-ventilation-service","day_offset":-20,"duration_days":1,"start_time":"08:30","end_time":"12:30","exact_date":false,
          "technicians":["tech-d"],"project":"Roof-unit ventilation service","customer":"Parkview Office Centre","address":"Demo Square 3, Nieuwegein","job_type":"Mechanical","status":"done","workspace_state":"free",
          "tasks":["Inspect roof-unit filters","Replace filter sets","Check fan belts and bearings","Record airflow readings"],
          "items":[{"label":"Filter set F7","kind":"material","state":"available"},{"label":"Mobile scaffold","kind":"equipment","state":"available"}],
          "report_notes":"Replaced the filters and checked the roof-unit fan belts. Airflow readings were within the expected range.","report_status":"reviewed","report_material":"Filter set F7","report_follow_up":false
        },
        {
          "seed_key":"past-weld-repair","day_offset":-27,"duration_days":1,"start_time":"07:30","end_time":"14:30","exact_date":false,
          "technicians":["tech-c"],"project":"Loading-bay guardrail repair","customer":"Westhaven Workshop","address":"Demo Yard 11, Gouda","job_type":"Welding","status":"done","workspace_state":"free",
          "tasks":["Set up the exclusion area","Remove the damaged rail section","Fabricate and weld the replacement","Inspect and coat the repair"],
          "items":[{"label":"Mobile scaffold","kind":"equipment","state":"available"},{"label":"Hammer drill","kind":"equipment","state":"available"}],
          "report_notes":"Repaired the loading-bay guardrail and inspected the welds before reopening the area.","report_status":"reviewed","report_problem_tag":"Drawing outdated","report_problem_note":"The site drawing showed the original rail height; the supervisor confirmed the current measurement before cutting.","report_material":"Stainless welding wire","report_follow_up":false
        },
        {
          "seed_key":"past-boiler-maintenance","day_offset":-34,"duration_days":1,"start_time":"08:00","end_time":"13:00","exact_date":false,
          "technicians":["tech-a","tech-b"],"project":"Plant-room boiler maintenance","customer":"Cedar House Apartments","address":"Demo Court 4, Utrecht","job_type":"Heating","status":"done","workspace_state":"free",
          "tasks":["Isolate the boiler","Inspect burner and heat exchanger","Replace service components","Run safety and combustion checks"],
          "items":[{"label":"Flue kit 150 mm","kind":"material","state":"available"},{"label":"Voltage tester","kind":"equipment","state":"available"}],
          "report_notes":"Completed annual boiler maintenance and safety checks. One replacement seal was fitted and the system was returned to service.","report_status":"submitted","report_problem_tag":"Missing equipment","report_problem_note":"The correct replacement seal was not in the service kit and had to be collected from the warehouse.","report_material":"Flue kit 150 mm","report_follow_up":true,"report_follow_up_text":"Restock boiler service kits with the replacement seal."
        },
        {
          "seed_key":"past-ev-charger","day_offset":-40,"duration_days":1,"start_time":"09:00","end_time":"15:30","exact_date":false,
          "technicians":["tech-b","tech-c"],"project":"EV charging point installation","customer":"Canal Works Offices","address":"Demo Wharf 9, Utrecht","job_type":"Electrical","status":"done","workspace_state":"free",
          "tasks":["Confirm the isolation point","Install the charger and protection","Terminate and label the circuit","Test charging and hand over"],
          "items":[{"label":"Voltage tester","kind":"equipment","state":"available"},{"label":"Copper pipe 15 mm (5 m)","kind":"material","state":"available"}],
          "report_notes":"Installed and tested the charging point. The site contact cleared the parking bay before final commissioning.","report_status":"reviewed","report_problem_tag":"Workspace not available","report_problem_note":"The assigned parking bay was occupied on arrival; the site contact arranged an alternative space.","report_material":"Copper pipe 15 mm (5 m)","report_follow_up":false
        },
        {
          "seed_key":"active-heating-callout","day_offset":0,"duration_days":1,"start_time":"08:00","end_time":"17:00","exact_date":true,"active":true,
          "technicians":["tech-a"],"project":"No-heat service call","customer":"Harbour View Apartments","address":"Demo Street 22, Utrecht","job_type":"Heating","status":"ready","workspace_state":"free",
          "tasks":["Inspect the circulation pump","Replace the isolation valves","Pressure-test the affected branch"],
          "items":[{"label":"Copper pipe 15 mm (5 m)","kind":"material","state":"available"},{"label":"Vacuum pump","kind":"equipment","state":"available"},{"label":"Silicone sealant","kind":"material","state":"available"}],
          "problem_tag":"Missing equipment","problem_note":"Two isolation valves were not in the service kit; the technician has asked the supervisor to arrange replacements.",
          "extra_work_tasks":["Fit the replacement isolation valves","Pressure-test the additional heating branch"],"extra_work_days":1,"extra_work_needs":"A second heating technician"
        },
        {
          "seed_key":"today-lighting-check","day_offset":0,"duration_days":1,"start_time":"13:00","end_time":"17:00","exact_date":true,
          "technicians":["tech-d"],"project":"Emergency-lighting inspection","customer":"Maple House Hotel","address":"Demo Avenue 5, Utrecht","job_type":"Electrical","status":"ready","workspace_state":"free",
          "tasks":["Isolate the lighting circuit","Replace failed emergency fittings","Run duration test","Record test results"],
          "items":[{"label":"Voltage tester","kind":"equipment","state":"available"},{"label":"Hammer drill","kind":"equipment","state":"available"}]
        },
        {
          "seed_key":"future-heat-pump-install","day_offset":4,"duration_days":2,"start_time":"08:00","end_time":"16:00","exact_date":false,
          "technicians":["tech-c","tech-d"],"project":"Air-source heat pump installation","customer":"Pine Court Housing","address":"Demo Crescent 31, Amersfoort","job_type":"Mechanical","status":"not-started","workspace_state":"free",
          "tasks":["Mount the outdoor unit","Install refrigerant and condensate lines","Connect the indoor controls","Commission and brief the site team"],
          "items":[{"label":"Wall bracket set","kind":"material","state":"available"},{"label":"Vacuum pump","kind":"equipment","state":"available"},{"label":"Refrigerant R32 (9 kg)","kind":"material","state":"available"},{"label":"Copper pipe 15 mm (5 m)","kind":"material","state":"available"}]
        },
        {
          "seed_key":"future-boiler-replacement","day_offset":7,"duration_days":1,"start_time":"09:00","end_time":"15:00","exact_date":true,
          "technicians":["tech-a","tech-b"],"project":"Boiler plant upgrade","customer":"Eastbank Business Centre","address":"Demo Boulevard 12, Utrecht","job_type":"Heating","status":"not-started","workspace_state":"unconfirmed",
          "tasks":["Confirm plant-room access","Isolate and remove the existing boiler","Install the replacement unit","Test controls and heating circuits"],
          "items":[{"label":"Flue kit 150 mm","kind":"material","state":"unknown"},{"label":"Copper pipe 15 mm (5 m)","kind":"material","state":"unknown"},{"label":"15 m scissor lift","kind":"equipment","state":"unknown"}]
        },
        {
          "seed_key":"future-kitchen-extraction","day_offset":11,"duration_days":1,"start_time":"08:00","end_time":"13:00","exact_date":false,
          "technicians":["tech-c","tech-d"],"project":"Commercial kitchen extraction","customer":"Linden Square Hotel","address":"Demo Market 7, Amersfoort","job_type":"Mechanical","status":"not-started","workspace_state":"not-free","workspace_note":"Kitchen tiling is still scheduled on the planned work date.",
          "tasks":["Remove the old extraction hood","Mount the replacement duct","Connect the roof fan","Test airflow and noise"],
          "items":[{"label":"Duct set 250 mm","kind":"material","state":"available"},{"label":"Mobile scaffold","kind":"equipment","state":"available"}]
        },
        {
          "seed_key":"future-ev-chargers","day_offset":14,"duration_days":1,"start_time":"08:30","end_time":"15:00","exact_date":false,
          "technicians":["tech-b"],"project":"Fleet charging bays","customer":"North Dock Logistics","address":"Demo Quay 6, Rotterdam","job_type":"Electrical","status":"not-started","workspace_state":"unconfirmed",
          "tasks":["Verify the incoming supply","Install the distribution board","Fit and label four charge points","Test circuits and charging"],
          "items":[{"label":"Switchboard 40A","kind":"material","state":"unknown"},{"label":"Voltage tester","kind":"equipment","state":"unknown"},{"label":"Copper pipe 15 mm (5 m)","kind":"material","state":"unknown"}]
        },
        {
          "seed_key":"future-welded-canopy","day_offset":18,"duration_days":3,"start_time":"07:30","end_time":"15:30","exact_date":false,
          "technicians":["tech-c"],"project":"Loading-bay canopy reinforcement","customer":"Westhaven Workshop","address":"Demo Yard 11, Gouda","job_type":"Welding","status":"not-started","workspace_state":"unconfirmed",
          "tasks":["Set up the work zone and access platform","Fabricate reinforcement plates","Weld and inspect the canopy joints","Apply protective coating and hand over"],
          "items":[{"label":"Mobile scaffold","kind":"equipment","state":"available"},{"label":"Hammer drill","kind":"equipment","state":"available"}]
        },
        {
          "seed_key":"future-ventilation-controls","day_offset":24,"duration_days":1,"start_time":"08:00","end_time":"14:00","exact_date":false,
          "technicians":["tech-a"],"project":"Ventilation controls upgrade","customer":"Parkview Office Centre","address":"Demo Square 3, Nieuwegein","job_type":"Mechanical","status":"not-started","workspace_state":"free",
          "tasks":["Isolate the roof unit","Replace the control module","Check sensor readings","Balance and document airflow"],
          "items":[{"label":"Filter set F7","kind":"material","state":"available"},{"label":"Voltage tester","kind":"equipment","state":"available"}]
        }
      ]
    $seed$::jsonb) as jobs(
      seed_key text,
      day_offset integer,
      duration_days integer,
      start_time text,
      end_time text,
      exact_date boolean,
      active boolean,
      technicians text[],
      project text,
      customer text,
      address text,
      job_type text,
      status text,
      workspace_state text,
      workspace_note text,
      tasks text[],
      items jsonb,
      report_notes text,
      report_status text,
      report_problem_tag text,
      report_problem_note text,
      report_material text,
      report_follow_up boolean,
      report_follow_up_text text,
      problem_tag text,
      problem_note text,
      extra_work_tasks text[],
      extra_work_days integer,
      extra_work_needs text
    )
  loop
    v_job_date := v_today + v_job.day_offset;
    if not coalesce(v_job.active, false) and not coalesce(v_job.exact_date, false) then
      while extract(isodow from v_job_date) in (6, 7)
         or (
           v_job.duration_days > 1
           and extract(isodow from v_job_date)::integer + v_job.duration_days - 1 > 5
         )
      loop
        v_job_date := v_job_date + case when v_job.day_offset < 0 then -1 else 1 end;
      end loop;
    end if;

    if coalesce(v_job.active, false) then
      v_start := now() - interval '90 minutes';
      v_end := now() + interval '3 hours';
    else
      v_start := (v_job_date + v_job.start_time::time) at time zone 'Europe/Amsterdam';
      v_end := (v_job_date + (v_job.duration_days - 1) + v_job.end_time::time) at time zone 'Europe/Amsterdam';
    end if;

    v_created_at := case
      when v_job.status = 'done' then v_start - interval '3 days'
      else now() - interval '2 days'
    end;

    insert into public.jobs (
      technician_id, technician_ids, project, customer, address, timeslot,
      scheduled_start, scheduled_end, job_type, status, workspace_available,
      workspace_state, workspace_by, workspace_at, workspace_note,
      started_at, completed_by, completed_at, created_at, updated_at
    ) values (
      v_job.technicians[1],
      v_job.technicians,
      v_job.project,
      v_job.customer,
      v_job.address,
      case
        when v_job.duration_days > 1 then
          to_char(v_start at time zone 'Europe/Amsterdam', 'Dy FMDD Mon · HH24:MI')
            || ' – ' || to_char(v_end at time zone 'Europe/Amsterdam', 'Dy FMDD Mon · HH24:MI')
        else
          to_char(v_start at time zone 'Europe/Amsterdam', 'Dy FMDD Mon · HH24:MI')
            || ' – ' || to_char(v_end at time zone 'Europe/Amsterdam', 'HH24:MI')
      end,
      v_start,
      v_end,
      v_job.job_type,
      v_job.status,
      v_job.workspace_state = 'free',
      v_job.workspace_state,
      case when v_job.workspace_state = 'unconfirmed' then null else 'site' end,
      case when v_job.workspace_state = 'unconfirmed' then null else v_created_at + interval '1 day' end,
      v_job.workspace_note,
      case when v_job.status = 'done' or coalesce(v_job.active, false) then v_start else null end,
      case when v_job.status = 'done' then v_job.technicians[cardinality(v_job.technicians)] else null end,
      case when v_job.status = 'done' then v_end + interval '1 hour' else null end,
      v_created_at,
      now()
    )
    returning id into v_job_id;

    insert into pitch_seed_job_ids (seed_key, job_id) values (v_job.seed_key, v_job_id);

    for v_task in
      select task.label, task.position
      from unnest(v_job.tasks) with ordinality as task(label, position)
    loop
      insert into public.job_tasks (id, job_id, label, position, done_at, done_by)
      values (
        v_job_id || '-t' || v_task.position,
        v_job_id,
        v_task.label,
        v_task.position::integer,
        case
          when v_job.status = 'done' then v_start + make_interval(mins => (v_task.position::integer * 30))
          when coalesce(v_job.active, false) and v_task.position <= 2 then
            v_start + make_interval(mins => (v_task.position::integer * 25))
          else null
        end,
        case
          when v_job.status = 'done' or (coalesce(v_job.active, false) and v_task.position <= 2)
            then v_job.technicians[1]
          else null
        end
      );
    end loop;

    v_item_position := 0;
    for v_item in select value from jsonb_array_elements(v_job.items)
    loop
      v_item_position := v_item_position + 1;
      v_item_state := coalesce(v_item ->> 'state', 'unknown');
      insert into public.required_items (
        id, job_id, label, kind, checked, location_status, position
      ) values (
        v_job_id || '-i' || v_item_position,
        v_job_id,
        v_item ->> 'label',
        v_item ->> 'kind',
        v_item_state <> 'unknown',
        v_item_state,
        v_item_position
      );
    end loop;

    insert into public.job_updates (
      id, job_id, kind, field, old_value, new_value, notify, actor, created_at, seen_at
    ) values (
      v_job_id || '-u-created', v_job_id, 'created', 'Job', '', v_job.project,
      false, 'supervisor', v_created_at, v_created_at
    );

    if v_job.status = 'done' or coalesce(v_job.active, false) then
      insert into public.job_updates (
        id, job_id, kind, field, old_value, new_value, notify, actor, created_at, seen_at
      ) values (
        v_job_id || '-u-started', v_job_id, 'started', 'Work', 'Ready', 'In progress',
        false, v_job.technicians[1], v_start, v_start
      );
    end if;

    if v_job.problem_tag is not null then
      insert into public.job_updates (
        id, job_id, kind, field, old_value, new_value, notify, actor, created_at
      ) values (
        v_job_id || '-u-problem', v_job_id, 'problem', v_job.problem_tag, '',
        v_job.problem_note, false, v_job.technicians[1], now() - interval '40 minutes'
      );
    end if;

    if cardinality(coalesce(v_job.extra_work_tasks, array[]::text[])) > 0 then
      insert into public.job_updates (
        id, job_id, kind, field, old_value, new_value, message, notify, actor, created_at
      ) values (
        v_job_id || '-u-extra-work',
        v_job_id,
        'extra-work',
        'Extra work',
        coalesce(v_job.extra_work_days::text, ''),
        array_to_string(v_job.extra_work_tasks, E'\n'),
        v_job.extra_work_needs,
        false,
        v_job.technicians[1],
        now() - interval '25 minutes'
      );
    end if;

    if v_job.status = 'done' then
      for v_technician in select unnest(v_job.technicians)
      loop
        insert into public.reports (
          job_id, technician_id, notes, nothing_to_report, follow_up_needed,
          follow_up_text, started_at, ended_at, status, submitted_at, reviewed_at,
          follow_up_days, follow_up_needs, created_at, updated_at
        ) values (
          v_job_id,
          v_technician,
          v_job.report_notes,
          false,
          coalesce(v_job.report_follow_up, false),
          v_job.report_follow_up_text,
          (v_start at time zone 'Europe/Amsterdam')::time,
          (v_end at time zone 'Europe/Amsterdam')::time,
          v_job.report_status,
          v_end + interval '30 minutes',
          case when v_job.report_status = 'reviewed' then v_end + interval '1 day' else null end,
          case when coalesce(v_job.report_follow_up, false) then 1 else null end,
          case when coalesce(v_job.report_follow_up, false) then v_job.report_follow_up_text else null end,
          v_end + interval '15 minutes',
          v_end + interval '15 minutes'
        )
        returning id into v_report_id;

        if v_job.report_problem_tag is not null and v_technician = v_job.technicians[1] then
          insert into public.report_problems (report_id, tag, note)
          values (v_report_id, v_job.report_problem_tag, v_job.report_problem_note);
        end if;

        if v_job.report_material is not null then
          insert into public.report_materials (report_id, name, used, is_extra, position)
          values (v_report_id, v_job.report_material, true, false, 1);
        end if;
      end loop;
    end if;
  end loop;

  select job_id into v_job_id
  from pitch_seed_job_ids
  where seed_key = 'future-heat-pump-install';

  insert into public.part_orders (
    id, job_id, seq, part, quantity, note, status, requested_by, created_at,
    ordered_at, delivered_at, delivery_seen_at
  ) values
    (v_job_id || '-p1', v_job_id, 1, 'Wall bracket set', 2, 'Confirm the mounting plate version.', 'requested', 'tech-c', now() - interval '3 hours', null, null, null),
    (v_job_id || '-p2', v_job_id, 2, 'Copper pipe 15 mm (5 m)', 2, null, 'ordered', 'tech-c', now() - interval '2 days', now() - interval '1 day', null, null),
    (v_job_id || '-p3', v_job_id, 3, 'Vacuum pump', 1, 'Reserved for the two-day installation.', 'delivered', 'tech-d', now() - interval '4 days', now() - interval '3 days', now() - interval '1 day', null);
end;
$function$;

revoke all on function public.seed_pitch_demo_data() from public, anon;

alter function public.reset_demo_data() rename to reset_demo_data_before_pitch;
revoke all on function public.reset_demo_data_before_pitch() from public, anon;

create or replace function public.reset_demo_data()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  perform public.reset_demo_data_before_pitch();
  perform public.seed_pitch_demo_data();
end;
$function$;

grant execute on function public.reset_demo_data() to anon;

-- Populate the current shared demo without discarding changes people have already made.
select public.seed_pitch_demo_data();

notify pgrst, 'reload schema';
