-- Test feedback: report problems during the job, and see warehouse stock and where it is.
-- Safe to run more than once.

-- 1) A technician can report a problem while the job is under way. It is stored as a
--    history entry of kind 'problem': field = what kind of problem, new_value = the note,
--    actor = the technician. seen_at / seen_by = when the supervisor saw it.
alter table public.job_updates drop constraint if exists job_updates_kind_check;
alter table public.job_updates
  add constraint job_updates_kind_check
  check (kind in ('created', 'assigned', 'reassigned', 'edited', 'ready', 'started', 'cancelled', 'workspace', 'problem'));

-- 2) Warehouse stock: what is in stock and where it is stored.
create table if not exists public.inventory_items (
  id text primary key,
  name text not null check (length(trim(name)) > 0),
  kind text not null default 'material' check (kind in ('equipment', 'material')),
  location text not null default '',
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now()
);

-- Same demo access as the other prototype tables: no login, dummy data only.
alter table public.inventory_items enable row level security;

drop policy if exists "demo inventory is readable" on public.inventory_items;
create policy "demo inventory is readable"
on public.inventory_items for select to anon using (true);

drop policy if exists "demo inventory is writable" on public.inventory_items;
create policy "demo inventory is writable"
on public.inventory_items for all to anon using (true) with check (true);

-- Live updates, so a stock change shows on every device.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'inventory_items'
  ) then
    alter publication supabase_realtime add table public.inventory_items;
  end if;
end;
$$;

-- The demo stock. Names match the required items of the demo jobs, so jobs show where they are.
create or replace function public.reset_demo_inventory()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.inventory_items;
  insert into public.inventory_items (id, name, kind, location, quantity) values
    ('stock-01', '15 m scissor lift', 'equipment', 'Yard · Bay 2', 1),
    ('stock-02', 'Flue kit 150 mm', 'material', 'Warehouse A · Rack 3 · Shelf B', 4),
    ('stock-03', 'Wall bracket set', 'material', 'Warehouse A · Rack 1 · Shelf C', 6),
    ('stock-04', 'Vacuum pump', 'equipment', 'Tool room · Cabinet 2', 2),
    ('stock-05', 'Switchboard 40A', 'material', 'Warehouse B · Rack 5 · Shelf A', 0),
    ('stock-06', 'Voltage tester', 'equipment', 'Tool room · Cabinet 1', 5),
    ('stock-07', 'Filter set F7', 'material', 'Warehouse A · Rack 2 · Shelf A', 12),
    ('stock-08', 'Duct set 250 mm', 'material', 'Warehouse B · Rack 4 · Shelf A', 3),
    ('stock-09', 'Mobile scaffold', 'equipment', 'Yard · Bay 1', 1),
    ('stock-10', 'Copper pipe 15 mm (5 m)', 'material', 'Warehouse A · Rack 4 · Shelf A', 20),
    ('stock-11', 'Pipe insulation 15 mm', 'material', 'Warehouse A · Rack 4 · Shelf B', 30),
    ('stock-12', 'Silicone sealant', 'material', 'Warehouse A · Rack 6 · Shelf D', 18),
    ('stock-13', 'Hammer drill', 'equipment', 'Tool room · Cabinet 3', 3),
    ('stock-14', 'Refrigerant R32 (9 kg)', 'material', 'Warehouse B · Gas cage', 2);
end;
$$;
revoke all on function public.reset_demo_inventory() from anon, public;

-- Demo reset: the previous reset is kept under another name and called first, then the stock.
do $$
begin
  if not exists (select 1 from pg_proc where proname = 'reset_demo_data_crew') then
    alter function public.reset_demo_data() rename to reset_demo_data_crew;
  end if;
end;
$$;
revoke all on function public.reset_demo_data_crew() from anon, public;

create or replace function public.reset_demo_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.reset_demo_data_crew();
  perform public.reset_demo_inventory();
end;
$$;

grant execute on function public.reset_demo_data() to anon;

select public.reset_demo_inventory();

notify pgrst, 'reload schema';
