import { Link } from "@tanstack/react-router";
import { CalendarPlus, CheckCircle2, ClipboardPlus, Plus, Send, X } from "lucide-react";
import { useState } from "react";
import { formatActivityTime } from "@/data/activity";
import {
  canReportProblem,
  extraDaysLabel,
  jobCode,
  jobExtraWork,
  technicianName,
  type ExtraWorkRequest,
  type Job,
} from "@/data/jobs";
import { cn } from "@/lib/utils";
import { useTechnician } from "@/state/technician";
import { FieldButton } from "./FieldButton";
import { SectionTitle } from "./JobSections";
import { FieldSelect, TextInput } from "./inputs";

/**
 * Work found on site that was not planned. The technician asks for it from the job; the
 * supervisor plans it by extending this same job: more tasks, more days, another technician.
 */
export function ExtraWorkPanel({ job, role }: { job: Job; role: "technician" | "supervisor" }) {
  const { technicianId } = useTechnician();
  const requests = jobExtraWork(job);
  const canAsk = role === "technician" && canReportProblem(job, technicianId);
  const [open, setOpen] = useState(false);
  if (requests.length === 0 && !canAsk) return null;
  const waiting = requests.filter((request) => !request.plannedAt).length;

  return (
    <section aria-label="Extra work" className="space-y-3">
      <SectionTitle
        aside={
          waiting > 0 ? (
            <span className="rounded-full bg-change-soft px-2.5 py-1 text-xs font-semibold text-change-foreground ring-1 ring-inset ring-change-border">
              {waiting} to plan
            </span>
          ) : undefined
        }
      >
        Extra work
      </SectionTitle>
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-card">
        {requests.length > 0 && (
          <ul className="space-y-2">
            {requests.map((request) => (
              <ExtraWorkRow key={request.id} job={job} request={request} role={role} />
            ))}
          </ul>
        )}
        {canAsk &&
          (open ? (
            <ExtraWorkForm job={job} onDone={() => setOpen(false)} />
          ) : (
            <>
              {requests.length === 0 && (
                <p className="text-sm font-medium text-muted-foreground">
                  Found work that was not planned?
                </p>
              )}
              <FieldButton variant="tile" className="min-h-tap flex-row text-base" onClick={() => setOpen(true)}>
                <ClipboardPlus className="size-5 text-change-foreground" /> Extra work needed
              </FieldButton>
            </>
          ))}
      </div>
    </section>
  );
}

function ExtraWorkRow({ job, request, role }: { job: Job; request: ExtraWorkRequest; role: "technician" | "supervisor" }) {
  const { markExtraWorkPlanned } = useTechnician();
  const [busy, setBusy] = useState(false);
  const waiting = !request.plannedAt;
  return (
    <li className={cn("rounded-xl p-3 ring-1 ring-inset", waiting ? "bg-change-surface ring-change-border" : "bg-muted/50 ring-border")}>
      <p className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">Still to do</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 font-semibold">
        {request.tasks.map((task) => (
          <li key={task}>{task}</li>
        ))}
      </ul>
      <p className="mt-2 text-sm font-medium">
        {extraDaysLabel(request.extraDays)}
        {request.needs && ` · Needs: ${request.needs}`}
      </p>
      <p className="mt-1 text-xs font-medium text-muted-foreground">
        {formatActivityTime(request.at)} · {technicianName(request.by)}
      </p>
      {waiting ? (
        role === "supervisor" ? (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <FieldButton asChild className="text-base">
              <Link to="/supervisor/job/$jobId/edit" params={{ jobId: job.id }} search={{ extra: request.id }}>
                <CalendarPlus className="size-5" /> Plan the extra work
              </Link>
            </FieldButton>
            <FieldButton
              variant="tile"
              className="min-h-tap flex-row text-base"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await markExtraWorkPlanned(request.id);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <CheckCircle2 className="size-5" /> {busy ? "Saving…" : "No change needed"}
            </FieldButton>
          </div>
        ) : (
          <p className="mt-2 text-xs font-semibold text-change-foreground">Sent · waiting for the supervisor to plan it</p>
        )
      ) : (
        <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-success">
          <CheckCircle2 className="size-3.5" aria-hidden /> Planned by the supervisor
          {request.plannedAt ? ` · ${formatActivityTime(request.plannedAt)}` : ""}
        </p>
      )}
    </li>
  );
}

const DAY_OPTIONS = [
  { value: "0", label: "Fits in the planned time" },
  { value: "1", label: "1 extra day" },
  { value: "2", label: "2 extra days" },
  { value: "3", label: "3 extra days" },
  { value: "5", label: "About a week" },
  { value: "", label: "Not sure" },
];

function ExtraWorkForm({ job, onDone }: { job: Job; onDone: () => void }) {
  const { requestExtraWork } = useTechnician();
  const [tasks, setTasks] = useState<string[]>([""]);
  const [days, setDays] = useState("1");
  const [needs, setNeeds] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await requestExtraWork(job.id, { tasks, extraDays: days === "" ? undefined : Number(days), needs });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The request could not be sent. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-semibold">What still has to be done?</p>
        <div className="mt-1 space-y-2">
          {tasks.map((task, i) => (
            <div key={i} className="flex gap-2">
              <TextInput
                aria-label={`Extra task ${i + 1}`}
                value={task}
                onChange={(event) => setTasks(tasks.map((t, j) => (j === i ? event.target.value : t)))}
                placeholder={i === 0 ? "e.g. Replace corroded pipe behind the boiler" : "Another task"}
              />
              {tasks.length > 1 && (
                <FieldButton
                  variant="tile"
                  className="w-tap shrink-0 p-0"
                  aria-label={`Remove extra task ${i + 1}`}
                  onClick={() => setTasks(tasks.filter((_, j) => j !== i))}
                >
                  <X className="size-5" />
                </FieldButton>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => setTasks([...tasks, ""])}
            className="inline-flex min-h-10 items-center gap-1 px-1 text-sm font-semibold text-brand-ink hover:underline"
          >
            <Plus className="size-4" aria-hidden /> Add a task
          </button>
        </div>
      </div>
      <label className="block text-sm font-semibold">
        How much extra time?
        <FieldSelect className="mt-1" value={days} onChange={(event) => setDays(event.target.value)}>
          {DAY_OPTIONS.map((option) => (
            <option key={option.label} value={option.value}>
              {option.label}
            </option>
          ))}
        </FieldSelect>
      </label>
      <label className="block text-sm font-semibold">
        Who should do it? (optional)
        <TextInput
          className="mt-1"
          value={needs}
          onChange={(event) => setNeeds(event.target.value)}
          placeholder="e.g. an electrician, or I can do it myself"
        />
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <FieldButton className="text-base" disabled={busy} onClick={() => void send()}>
          <Send className="size-5" /> {busy ? "Sending…" : "Send to supervisor"}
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

/** Supervisor overview: extra work still to plan, across all jobs. */
export function OpenExtraWorkList({ items }: { items: { job: Job; request: ExtraWorkRequest }[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-label="Extra work to plan" className="space-y-3">
      <SectionTitle
        aside={
          <span className="rounded-full bg-change-soft px-2.5 py-1 text-xs font-semibold text-change-foreground ring-1 ring-inset ring-change-border">
            {items.length} to plan
          </span>
        }
      >
        Extra work found on site
      </SectionTitle>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map(({ job, request }) => (
          <li key={request.id} className="space-y-2">
            <Link
              to="/supervisor/job/$jobId"
              params={{ jobId: job.id }}
              className="block text-sm font-semibold text-brand-ink hover:underline"
            >
              {jobCode(job)} · {job.project}
            </Link>
            <ul>
              <ExtraWorkRow job={job} request={request} role="supervisor" />
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
