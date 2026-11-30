-- Fix: "Reset demo" failed from the app. Supabase refuses a DELETE without a WHERE clause on
-- API requests (pg-safeupdate), and the stock reset used one. Clear the table with TRUNCATE,
-- like the job reset does. Safe to run more than once.

create or replace function public.reset_demo_inventory()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  truncate table public.inventory_items;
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

notify pgrst, 'reload schema';
