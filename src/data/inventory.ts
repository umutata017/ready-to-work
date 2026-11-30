import type { ItemKind, RequiredItem } from "./jobs";

/** Something kept in the warehouse: how many there are and where to find them. */
export type InventoryItem = {
  id: string;
  name: string;
  kind: Exclude<ItemKind, "personnel">;
  location: string; // e.g. "Warehouse A · Rack 3 · Shelf B"
  quantity: number;
  updatedAt: string;
};

/** Below this many, the stock is shown as running low. */
export const LOW_STOCK = 2;

export type StockLevel = "out" | "low" | "ok";

export function stockLevel(item: Pick<InventoryItem, "quantity">): StockLevel {
  if (item.quantity <= 0) return "out";
  return item.quantity <= LOW_STOCK ? "low" : "ok";
}

/** "4 in stock", "1 in stock", "Out of stock". */
export function stockLabel(item: Pick<InventoryItem, "quantity">): string {
  return item.quantity <= 0 ? "Out of stock" : `${item.quantity} in stock`;
}

function normalise(text: string): string {
  return text.toLocaleLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * The stock for a job's required item, matched on the name: the same name, or one name
 * contained in the other ("New switchboard 40A" → "Switchboard 40A"). People are not stock.
 */
export function stockFor(
  item: Pick<RequiredItem, "label" | "kind">,
  inventory: InventoryItem[],
): InventoryItem | undefined {
  if (item.kind === "personnel") return undefined;
  const label = normalise(item.label);
  if (!label) return undefined;
  const exact = inventory.find((stock) => normalise(stock.name) === label);
  if (exact) return exact;
  // Longest name first, so "Pipe insulation 15 mm" wins over "Pipe".
  return [...inventory]
    .sort((a, b) => b.name.length - a.name.length)
    .find((stock) => {
      const name = normalise(stock.name);
      return name.length >= 4 && (` ${label} `.includes(` ${name} `) || ` ${name} `.includes(` ${label} `));
    });
}

/** Search on name and location, then by name. */
export function filterInventory(
  inventory: InventoryItem[],
  options: { search?: string; kind?: InventoryItem["kind"] | "all"; onlyLow?: boolean },
): InventoryItem[] {
  const search = normalise(options.search ?? "");
  return inventory
    .filter(
      (item) =>
        (!search || normalise(`${item.name} ${item.location}`).includes(search)) &&
        (!options.kind || options.kind === "all" || item.kind === options.kind) &&
        (!options.onlyLow || stockLevel(item) !== "ok"),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}
