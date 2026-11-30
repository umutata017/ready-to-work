-- Extra work asked for in a report: also keep how much extra time and who should come,
-- so a draft remembers them (on any device) and the supervisor sees them in the report.
-- follow_up_days: extra working days (0 = fits in the planned time), null = not sure.
-- Safe to run more than once.

alter table public.reports add column if not exists follow_up_days integer check (follow_up_days >= 0);
alter table public.reports add column if not exists follow_up_needs text;

notify pgrst, 'reload schema';
