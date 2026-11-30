import { MapPin, Minus, Package, Pencil, Plus, Search, Warehouse } from "lucide-react";
import { useState } from "react";
import {
  filterInventory,
  stockFor,
  stockLabel,
  stockLevel,
  type InventoryItem,
  type StockLevel,
} from "@/data/inventory";
import type { RequiredItem } from "@/data/jobs";
import { cn } from "@/lib/utils";
import { useTechnician } from "@/state/technician";
import { FieldButton } from "./FieldButton";
import { FieldSelect, TextInput } from "./inputs";

const LEVEL_STYLE: Record<StockLevel, string> = {
  ok: "bg-card text-success ring-success/50",
  low: "bg-change-soft text-change-foreground ring-change-border",
  out: "bg-cancel-surface text-cancel-foreground ring-cancel-border",
};

function StockBadge({ item, className }: { item: InventoryItem; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ring-1 ring-inset",
        LEVEL_STYLE[stockLevel(item)],
        className,
      )}
    >
      {stockLabel(item)}
    </span>
  );
}

/** Under a required item: where it is in the warehouse and how many are there. Nothing if not stocked. */
export function StockLine({ item, className }: { item: Pick<RequiredItem, "label" | "kind">; className?: string }) {
  const { inventory } = useTechnician();
  const stock = stockFor(item, inventory);
  if (!stock) return null;
  return (
    <span className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-muted-foreground", className)}>
      <span className="inline-flex items-center gap-1">
        <MapPin className="size-3.5 shrink-0" aria-hidden />
        {stock.location || "Location not set"}
      </span>
      <span
        className={cn(
          "font-semibold",
          stockLevel(stock) === "out" ? "text-cancel-foreground" : stockLevel(stock) === "low" ? "text-change-foreground" : "text-success",
        )}
      >
        {stockLabel(stock)}
      </span>
    </span>
  );
}

/**
 * The warehouse: what is in stock and where it is. Technicians look things up;
 * the supervisor also changes amounts and locations and adds new items.
 */
export function StockPanel({ role }: { role: "technician" | "supervisor" }) {
  const { inventory, hydrated } = useTechnician();
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<InventoryItem["kind"] | "all">("all");
  const [onlyLow, setOnlyLow] = useState(false);
  const [adding, setAdding] = useState(false);
  const rows = filterInventory(inventory, { search, kind, onlyLow });
  const lowCount = inventory.filter((item) => stockLevel(item) !== "ok").length;

  return (
    <section aria-label="Warehouse stock" className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <TextInput
            className="pl-12"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search stock"
            aria-label="Search the warehouse"
          />
        </div>
        <label className="w-36 shrink-0">
          <span className="sr-only">Kind</span>
          <FieldSelect aria-label="Kind" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
            <option value="all">All</option>
            <option value="material">Material</option>
            <option value="equipment">Equipment</option>
          </FieldSelect>
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-pressed={onlyLow}
          onClick={() => setOnlyLow((value) => !value)}
          className={cn(
            "min-h-10 rounded-full px-3.5 text-sm font-semibold ring-1 ring-inset",
            onlyLow ? "bg-foreground text-background ring-foreground" : "bg-card text-foreground ring-border hover:bg-secondary",
          )}
        >
          Low or out of stock{lowCount ? ` (${lowCount})` : ""}
        </button>
        {role === "supervisor" && !adding && (
          <FieldButton variant="tile" className="min-h-10 w-auto flex-row px-4 text-sm" onClick={() => setAdding(true)}>
            <Plus className="size-4" /> Add item
          </FieldButton>
        )}
      </div>
      {adding && <AddStockForm onDone={() => setAdding(false)} />}

      {hydrated && inventory.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border px-6 py-12 text-center">
          <Warehouse className="size-10 text-muted-foreground" aria-hidden />
          <p className="text-lg font-bold">No stock listed</p>
          <p className="max-w-sm font-medium text-muted-foreground">
            Run the problems-and-stock migration to see the warehouse here.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-card">
          {rows.map((item) => (
            <StockRow key={item.id} item={item} role={role} />
          ))}
          {rows.length === 0 && <li className="px-4 py-5 text-center font-medium text-muted-foreground">No matching items</li>}
        </ul>
      )}
    </section>
  );
}

function StockRow({ item, role }: { item: InventoryItem; role: "technician" | "supervisor" }) {
  const { updateStock } = useTechnician();
  const [editing, setEditing] = useState(false);
  const [location, setLocation] = useState(item.location);
  const [error, setError] = useState<string | null>(null);

  async function save(changes: { quantity?: number; location?: string }) {
    setError(null);
    try {
      await updateStock(item.id, changes);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The change could not be saved.");
    }
  }

  return (
    <li className="px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words font-semibold leading-snug">{item.name}</p>
          <p className="mt-0.5 flex items-center gap-1 text-sm font-medium text-muted-foreground">
            <MapPin className="size-4 shrink-0" aria-hidden />
            {item.location || "Location not set"}
          </p>
          <p className="text-xs font-medium capitalize text-muted-foreground">{item.kind}</p>
        </div>
        <StockBadge item={item} />
      </div>
      {role === "supervisor" &&
        (editing ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <TextInput
              className="min-w-0 flex-1"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="e.g. Warehouse A · Rack 3 · Shelf B"
              aria-label={`Location of ${item.name}`}
            />
            <FieldButton className="min-h-12 w-auto px-4 text-sm" onClick={() => void save({ location })}>
              Save
            </FieldButton>
            <FieldButton
              variant="tile"
              className="min-h-12 w-auto flex-row px-4 text-sm"
              onClick={() => {
                setLocation(item.location);
                setEditing(false);
              }}
            >
              Cancel
            </FieldButton>
          </div>
        ) : (
          <div className="mt-2 flex items-center gap-2">
            <FieldButton
              variant="tile"
              className="min-h-10 w-10 p-0"
              aria-label={`One less ${item.name}`}
              disabled={item.quantity <= 0}
              onClick={() => void save({ quantity: item.quantity - 1 })}
            >
              <Minus className="size-4" />
            </FieldButton>
            <span className="w-8 text-center font-bold tabular-nums">{item.quantity}</span>
            <FieldButton
              variant="tile"
              className="min-h-10 w-10 p-0"
              aria-label={`One more ${item.name}`}
              onClick={() => void save({ quantity: item.quantity + 1 })}
            >
              <Plus className="size-4" />
            </FieldButton>
            <FieldButton
              variant="tile"
              className="ml-auto min-h-10 w-auto flex-row px-3 text-sm"
              onClick={() => {
                setLocation(item.location);
                setEditing(true);
              }}
            >
              <Pencil className="size-4" /> Location
            </FieldButton>
          </div>
        ))}
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-cancel-foreground">
          {error}
        </p>
      )}
    </li>
  );
}

function AddStockForm({ onDone }: { onDone: () => void }) {
  const { addStockItem } = useTechnician();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<InventoryItem["kind"]>("material");
  const [location, setLocation] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setBusy(true);
    setError(null);
    try {
      await addStockItem({ name, kind, location, quantity: Number(quantity) });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The item could not be added.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 rounded-2xl border border-border bg-card p-4 shadow-card">
      <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Item name" aria-label="Item name" />
      <TextInput
        value={location}
        onChange={(e) => setLocation(e.target.value)}
        placeholder="Where: e.g. Warehouse A · Rack 3 · Shelf B"
        aria-label="Location"
      />
      <div className="grid grid-cols-2 gap-2">
        <FieldSelect aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value as InventoryItem["kind"])}>
          <option value="material">Material</option>
          <option value="equipment">Equipment</option>
        </FieldSelect>
        <TextInput
          type="number"
          min={0}
          inputMode="numeric"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          aria-label="How many in stock"
        />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <FieldButton className="text-base" disabled={busy} onClick={() => void add()}>
          <Plus className="size-5" /> {busy ? "Adding…" : "Add to stock"}
        </FieldButton>
        <FieldButton variant="tile" className="min-h-tap flex-row text-base" disabled={busy} onClick={onDone}>
          Cancel
        </FieldButton>
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-cancel-foreground">
          {error}
        </p>
      )}
    </div>
  );
}

export type PartsView = "orders" | "stock";

export function parsePartsView(search: Record<string, unknown>): { view?: "stock" } {
  return search.view === "stock" ? { view: "stock" } : {};
}

/** Parts screen: the orders for jobs, or what is in the warehouse. */
export function PartsViewTabs({ view, onChange }: { view: PartsView; onChange: (view: PartsView) => void }) {
  const tabs = [
    { key: "orders", label: "Orders", icon: Package },
    { key: "stock", label: "Warehouse", icon: Warehouse },
  ] as const;
  return (
    <div role="tablist" aria-label="Parts view" className="inline-flex rounded-xl border border-border bg-card p-1 shadow-card">
      {tabs.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={view === key}
          onClick={() => onChange(key)}
          className={cn(
            "inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition",
            view === key ? "bg-brand-ink text-white shadow-card" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-4" aria-hidden />
          {label}
        </button>
      ))}
    </div>
  );
}
