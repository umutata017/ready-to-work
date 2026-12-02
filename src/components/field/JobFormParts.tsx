import { Plus, X } from "lucide-react";
import type { ItemKind } from "@/data/jobs";
import { FieldLabel, TextInput } from "@/components/field/inputs";
import { useTechnician } from "@/state/technician";
import { FieldButton } from "./FieldButton";
import { StockLine } from "./StockPanel";

export type ItemDraft = { label: string; kind: ItemKind };

const ITEM_LISTS: { kind: ItemKind; title: string; placeholder: string; add: string }[] = [
  { kind: "equipment", title: "Equipment", placeholder: "e.g. 15 m scissor lift", add: "Add equipment" },
  { kind: "material", title: "Material", placeholder: "e.g. Flue kit 150 mm", add: "Add material" },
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

/**
 * Required items as two lists, Equipment and Material, shared by the new-job and edit-job forms.
 * `items` stays one array (kind decides the list), so saving is unchanged.
 */
export function ItemListEditor({ items, onChange }: { items: ItemDraft[]; onChange: (items: ItemDraft[]) => void }) {
  // Suggest what is in the warehouse, so a job's items match the stock (and show where it is).
  const { inventory } = useTechnician();
  return (
    <div className="space-y-4">
      {ITEM_LISTS.map((list) => {
        const names = inventory.filter((stock) => stock.kind === list.kind);
        const rows = items.map((item, index) => ({ item, index })).filter(({ item }) => item.kind === list.kind);
        return (
          <div key={list.kind}>
            <FieldLabel>Required {list.title.toLowerCase()}</FieldLabel>
            <datalist id={`stock-names-${list.kind}`}>
              {names.map((stock) => (
                <option key={stock.id} value={stock.name} />
              ))}
            </datalist>
            <div className="space-y-2">
              {rows.map(({ item, index }, n) => (
                <div key={index}>
                  <div className="flex items-center gap-2">
                    <TextInput
                      aria-label={`${list.title} ${n + 1}`}
                      value={item.label}
                      placeholder={list.placeholder}
                      list={`stock-names-${list.kind}`}
                      onChange={(e) =>
                        onChange(items.map((it, j) => (j === index ? { ...it, label: e.target.value } : it)))
                      }
                    />
                    <FieldButton
                      type="button"
                      aria-label={`Remove ${list.title.toLowerCase()} ${n + 1}`}
                      onClick={() => onChange(items.filter((_, j) => j !== index))}
                      variant="tile"
                      className="w-tap shrink-0 p-0"
                    >
                      <X className="size-5" />
                    </FieldButton>
                  </div>
                  <StockLine item={item} className="mt-1 px-1" />
                </div>
              ))}
              <FieldButton
                type="button"
                variant="tile"
                onClick={() => onChange([...items, { label: "", kind: list.kind }])}
                className="min-h-tap flex-row border border-dashed border-border px-4 py-3 text-base"
              >
                <Plus className="size-5" /> {list.add}
              </FieldButton>
            </div>
          </div>
        );
      })}
    </div>
  );
}
