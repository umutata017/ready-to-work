import { Plus, X } from "lucide-react";
import type { ItemKind } from "@/data/jobs";
import { FieldLabel, FieldSelect, TextInput } from "@/components/field/inputs";
import { useTechnician } from "@/state/technician";
import { FieldButton } from "./FieldButton";
import { StockLine } from "./StockPanel";

export type ItemDraft = { label: string; kind: ItemKind };

const ITEM_KINDS: { value: ItemKind; label: string }[] = [
  { value: "equipment", label: "Equipment" },
  { value: "personnel", label: "Personnel" },
  { value: "material", label: "Material" },
];

/** Editable list of task lines (add / remove), shared by the new-job and edit-job forms. */
export function TaskListEditor({ tasks, onChange }: { tasks: string[]; onChange: (tasks: string[]) => void }) {
  return (
    <div>
      <FieldLabel>Tasks</FieldLabel>
      <div className="space-y-2">
        {tasks.map((task, i) => (
          <div key={i} className="flex items-center gap-2">
            <TextInput
              aria-label={`Task ${i + 1}`}
              value={task}
              placeholder={`Task ${i + 1}`}
              onChange={(e) => onChange(tasks.map((t, j) => (j === i ? e.target.value : t)))}
            />
            <FieldButton
              type="button"
              aria-label={`Remove task ${i + 1}`}
              onClick={() => onChange(tasks.filter((_, j) => j !== i))}
              variant="tile"
              className="w-tap shrink-0 p-0"
            >
              <X className="size-5" />
            </FieldButton>
          </div>
        ))}
        <FieldButton
          type="button"
          variant="tile"
          onClick={() => onChange([...tasks, ""])}
          className="min-h-tap flex-row border border-dashed border-border px-4 py-3 text-base"
        >
          <Plus className="size-5" /> Add task
        </FieldButton>
      </div>
    </div>
  );
}

/** Editable list of required items (label + kind), shared by the new-job and edit-job forms. */
export function ItemListEditor({ items, onChange }: { items: ItemDraft[]; onChange: (items: ItemDraft[]) => void }) {
  // Suggest what is in the warehouse, so a job's items match the stock (and show where it is).
  const { inventory } = useTechnician();
  return (
    <div>
      <FieldLabel>Required items</FieldLabel>
      <datalist id="stock-names">
        {inventory.map((stock) => (
          <option key={stock.id} value={stock.name} />
        ))}
      </datalist>
      <div className="space-y-2">
        {items.map((item, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_3.75rem] gap-2">
            <TextInput
              aria-label={`Item ${i + 1}`}
              className="col-span-2"
              value={item.label}
              placeholder="e.g. 15 m scissor lift"
              list="stock-names"
              onChange={(e) => {
                const label = e.target.value;
                const stock = inventory.find((s) => s.name === label);
                onChange(items.map((it, j) => (j === i ? { ...it, label, ...(stock ? { kind: stock.kind } : {}) } : it)));
              }}
            />
            <StockLine item={item} className="col-span-2 -mt-1 px-1" />
            <FieldSelect
              aria-label={`Kind for item ${i + 1}`}
              value={item.kind}
              onChange={(e) => onChange(items.map((it, j) => (j === i ? { ...it, kind: e.target.value as ItemKind } : it)))}
              className="px-3"
            >
              {ITEM_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </FieldSelect>
            <FieldButton
              type="button"
              aria-label={`Remove item ${i + 1}`}
              onClick={() => onChange(items.filter((_, j) => j !== i))}
              variant="tile"
              className="w-tap p-0"
            >
              <X className="size-5" />
            </FieldButton>
          </div>
        ))}
        <FieldButton
          type="button"
          variant="tile"
          onClick={() => onChange([...items, { label: "", kind: "equipment" }])}
          className="min-h-tap flex-row border border-dashed border-border px-4 py-3 text-base"
        >
          <Plus className="size-5" /> Add item
        </FieldButton>
      </div>
    </div>
  );
}
