-- Provisional single-company categories for the demo prototype.
-- Unknown or future jobs remain in "other" until a supervisor assigns a closer match.
alter table public.jobs
  add column job_category text not null default 'other';

create or replace function public.assign_demo_job_categories()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  update public.jobs
  set job_category = case project
    when 'Boiler room renovation' then 'boiler_work'
    when 'Boiler replacement' then 'boiler_work'
    when 'Plant-room boiler maintenance' then 'boiler_work'
    when 'No-heat service call' then 'boiler_work'
    when 'Boiler plant upgrade' then 'boiler_work'
    when 'Heat pump installation' then 'heat_pump'
    when 'Heat pump commissioning' then 'heat_pump'
    when 'Air-source heat pump installation' then 'heat_pump'
    when 'Switchboard upgrade' then 'distribution_board'
    when 'Distribution board upgrade' then 'distribution_board'
    when 'EV charging point installation' then 'ev_charging'
    when 'Fleet charging bays' then 'ev_charging'
    when 'Emergency-lighting inspection' then 'emergency_lighting'
    when 'Ventilation maintenance' then 'ventilation'
    when 'Roof-unit ventilation service' then 'ventilation'
    when 'Ventilation controls upgrade' then 'ventilation'
    when 'Kitchen extraction duct' then 'kitchen_extraction'
    when 'Commercial kitchen extraction' then 'kitchen_extraction'
    when 'Loading-bay guardrail repair' then 'welding'
    when 'Loading-bay canopy reinforcement' then 'welding'
    else 'other'
  end;
end;
$function$;
revoke all on function public.assign_demo_job_categories() from public, anon;

select public.assign_demo_job_categories();

-- Keep the category backfill intact when the prototype's demo reset recreates its jobs.
alter function public.reset_demo_data() rename to reset_demo_data_before_work_categories;
revoke all on function public.reset_demo_data_before_work_categories() from public, anon;

create or replace function public.reset_demo_data()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  perform public.reset_demo_data_before_work_categories();
  perform public.assign_demo_job_categories();
end;
$function$;

grant execute on function public.reset_demo_data() to anon;

notify pgrst, 'reload schema';
