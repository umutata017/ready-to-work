import { useState, type FormEvent } from "react";
import { Save, X } from "lucide-react";
import { JOB_TYPES, WORKSPACE_STATE_LABELS, technicianName, technicians, type WorkspaceState } from "@/data/jobs";
import type { NewJobInput } from "@/data/store";
import { cn } from "@/lib/utils";
import { FieldButton } from "./FieldButton";
import { FieldLabel, FieldSelect, TextInput, Toggle, fieldControlClass } from "./inputs";
import { ItemListEditor, TaskListEditor } from "./JobFormParts";

export const emptyJobInput: NewJobInput = {
  project: "",
  customer: "",
  address: "",
  schedule: { date: "", start: "08:00", end: "12:00" },
  jobType: "Heating",
  technicianIds: ["tech-a"],
  tasks: [""],
  items: [],
  workspace: "unconfirmed",
  siteContactName: "",
  siteContactPhone: "",
};

export function JobForm({
  initial,
  editing = false,
  onSave,
}: {
  initial: NewJobInput;
  editing?: boolean;
  onSave: (
    input: NewJobInput,
    options: { message?: string; notify: boolean },
  ) => void | Promise<void>;
}) {
  const [draft, setDraft] = useState(initial);
  const [message, setMessage] = useState("");
  const [notify, setNotify] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          ...draft,
          tasks: draft.tasks.map((t) => t.trim()).filter(Boolean),
          items: draft.items.map((i) => ({ ...i, label: i.label.trim() })).filter((i) => i.label),
        },
        { message: message.trim(), notify },
      );
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The job could not be saved.");
      setSaving(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        {(["project", "customer", "address"] as const).map((key) => (
          <label key={key} className="min-w-0">
            <FieldLabel>{key.charAt(0).toUpperCase() + key.slice(1)}</FieldLabel>
            <TextInput
              required
              value={draft[key]}
              onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
            />
          </label>
        ))}
        <fieldset className="min-w-0 sm:col-span-2">
          <legend className="contents">
            <FieldLabel>Planned for</FieldLabel>
          </legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <label className="col-span-2 min-w-0 sm:col-span-1">
              <span className="mb-1 block text-xs font-medium text-muted-foreground">Date</span>
              <TextInput
                type="date"
                required
                aria-label="Date"
                value={draft.schedule.date}
                onChange={(e) =>
                  setDraft({ ...draft, schedule: { ...draft.schedule, date: e.target.value } })
                }
              />
            </label>
            <label className="min-w-0">
              <span className="mb-1 block text-xs font-medium text-muted-foreground">From</span>
              <TextInput
                type="time"
                required
                step={900}
                value={draft.schedule.start}
                onChange={(e) =>
                  setDraft({ ...draft, schedule: { ...draft.schedule, start: e.target.value } })
                }
              />
            </label>
            <label className="min-w-0">
              <span className="mb-1 block text-xs font-medium text-muted-foreground">Until</span>
              <TextInput
                type="time"
                required
                step={900}
                value={draft.schedule.end}
                onChange={(e) =>
                  setDraft({ ...draft, schedule: { ...draft.schedule, end: e.target.value } })
                }
              />
            </label>
          </div>
        </fieldset>
        <label>
          <FieldLabel>Job type</FieldLabel>
          <FieldSelect
            value={draft.jobType}
            onChange={(e) => setDraft({ ...draft, jobType: e.target.value })}
          >
            {JOB_TYPES.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </FieldSelect>
        </label>
        <fieldset className="min-w-0">
          <legend className="contents">
            <FieldLabel>Assigned technicians</FieldLabel>
          </legend>
          <ul className="grid gap-2">
            {draft.technicianIds.map((id) => (
              <li
                key={id}
                className="flex min-h-tap items-center gap-3 rounded-xl border border-input bg-card pl-4 pr-1"
              >
                <span className="flex-1 font-semibold">{technicianName(id)}</span>
                {/* At least one technician stays on the job. */}
                {draft.technicianIds.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove ${technicianName(id)}`}
                    onClick={() => setDraft({ ...draft, technicianIds: draft.technicianIds.filter((other) => other !== id) })}
                    className="grid size-10 place-items-center rounded-lg text-muted-foreground transition hover:bg-cancel-surface hover:text-cancel-foreground"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {technicians.some((tech) => !draft.technicianIds.includes(tech.id)) && (
            <FieldSelect
              className="mt-2"
              aria-label="Add a technician"
              value=""
              onChange={(e) => {
                const id = e.target.value;
                if (id) setDraft({ ...draft, technicianIds: [...draft.technicianIds, id] });
              }}
            >
              <option value="">+ Add a technician…</option>
              {technicians
                .filter((tech) => !draft.technicianIds.includes(tech.id))
                .map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.name}
                  </option>
                ))}
            </FieldSelect>
          )}
        </fieldset>
      </div>
      <TaskListEditor tasks={draft.tasks} onChange={(tasks) => setDraft({ ...draft, tasks })} />
      <ItemListEditor items={draft.items} onChange={(items) => setDraft({ ...draft, items })} />
      <fieldset className="space-y-3">
        <legend className="contents">
          <FieldLabel>Workspace on site</FieldLabel>
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="min-w-0">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">Site contact</span>
            <TextInput
              value={draft.siteContactName}
              autoComplete="off"
              placeholder="e.g. Mr. Bakker, facility manager"
              onChange={(e) => setDraft({ ...draft, siteContactName: e.target.value })}
            />
          </label>
          <label className="min-w-0">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">Phone</span>
            <TextInput
              type="tel"
              value={draft.siteContactPhone}
              autoComplete="off"
              placeholder="06 1234 5678"
              onChange={(e) => setDraft({ ...draft, siteContactPhone: e.target.value })}
            />
          </label>
          <label className="min-w-0 sm:col-span-2">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">Workspace available at the planned time?</span>
            <FieldSelect
              value={draft.workspace}
              onChange={(e) => setDraft({ ...draft, workspace: e.target.value as WorkspaceState })}
            >
              {(["unconfirmed", "free", "not-free"] as const).map((state) => (
                <option key={state} value={state}>
                  {state === "free" ? "Available (I confirmed it)" : WORKSPACE_STATE_LABELS[state]}
                </option>
              ))}
            </FieldSelect>
          </label>
        </div>
        <p className="text-sm font-medium text-muted-foreground">
          After saving you can send the site contact a link to confirm. Moving the job to another time asks again.
        </p>
      </fieldset>
      {editing && (
        <>
          <label className="block">
            <FieldLabel>Message to technician (optional)</FieldLabel>
            <textarea
              className={fieldControlClass}
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <Toggle label="Notify technician" checked={notify} onChange={setNotify} />
        </>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-destructive/40 bg-destructive/5 p-4 font-semibold text-destructive"
        >
          {error}
        </p>
      )}
      <FieldButton type="submit" disabled={saving}>
        <Save className="size-6" />
        {editing ? "Save update" : "Create job"}
      </FieldButton>
    </form>
  );
}
