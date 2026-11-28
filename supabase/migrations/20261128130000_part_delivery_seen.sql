-- When the technician has looked at a delivered part (the green "arrived" count).
--   part_orders.delivery_seen_at  set when the technician jumps to it on the Parts screen
-- Safe to run more than once.

alter table public.part_orders add column if not exists delivery_seen_at timestamptz;

notify pgrst, 'reload schema';
