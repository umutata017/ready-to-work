-- Required items are now only equipment or material: "personnel" is no longer a kind of item.
-- Removes the existing personnel items, and removes them again after every demo reset
-- (the older seed functions still insert "2 technicians"). Run once.

delete from public.required_items where kind = 'personnel';

alter function public.reset_demo_data() rename to reset_demo_data_before_no_personnel;
revoke all on function public.reset_demo_data_before_no_personnel() from public, anon;

create or replace function public.reset_demo_data()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  perform public.reset_demo_data_before_no_personnel();
  delete from public.required_items where kind = 'personnel';
end;
$function$;

grant execute on function public.reset_demo_data() to anon;

notify pgrst, 'reload schema';
