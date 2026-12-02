import { Link } from "@tanstack/react-router";
import { StockLine } from "./StockPanel";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  Navigation,
  Phone,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { formatActivityTime } from "@/data/activity";
import {
  SUPERVISOR_PHONE,
  jobCategoryLabel,
  jobCode,
  taskProgress,
  technicianName,
  type Job,
  type UpdateEntry,
} from "@/data/jobs";
import {
  dayOfJob,
  formatClock,
  formatShortDay,
  isMultiDay,
  jobDayCount,
  jobTimeslot,
  relativeDayLabel,
} from "@/data/planning";
import { jobStages } from "@/data/progress";
import type { ReportStatus } from "@/data/store";
import { cn } from "@/lib/utils";
import { useTechnician } from "@/state/technician";
import { WorkspaceLine } from "./WorkspacePanel";

/** The sections of a job screen, shown in the bar. Kept in the URL (?tab=parts) so Back works. */
export const JOB_TABS = ["details", "parts", "files", "report", "history"] as const;
export type JobTab = (typeof JOB_TABS)[number];

export function parseJobTab(search: Record<string, unknown>): { tab?: JobTab } {
  return JOB_TABS.includes(search.tab as JobTab) ? { tab: search.tab as JobTab } : {};
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{children}</h2>
      {aside}
    </div>
  );
}

/**
 * The job at a glance, in order of what a technician needs:
 * customer, then when (highlighted), then where (with navigation), then the job number.
 */
/** A job over several days: first and last day, working hours each day, and which day today is. */
function MultiDaySchedule({ schedule }: { schedule: NonNullable<Job["schedule"]> }) {
  const start = new Date(schedule.start);
  const end = new Date(schedule.end);
  const today = dayOfJob(schedule, new Date());
  const days = jobDayCount(schedule);
  return (
    <>
      <p className="mt-2 text-sm font-semibold text-muted-foreground">
        {formatShortDay(start)} – {formatShortDay(end)} · {days} days
      </p>
      <p className="text-2xl font-bold tracking-tight tabular-nums">
        {formatClock(start)} – {formatClock(end)}
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
        Each day
        {today && (
          <span className="rounded-md bg-brand-ink px-1.5 py-0.5 font-semibold text-white">
            Today is day {today} of {days}
          </span>
        )}
      </p>
    </>
  );
}

export function JobInfoCard({ job, showContact = false }: { job: Job; showContact?: boolean }) {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(job.address)}`;
  const start = job.schedule ? new Date(job.schedule.start) : undefined;
  const end = job.schedule ? new Date(job.schedule.end) : undefined;
  const dayLabel = start ? relativeDayLabel(start) : "";
  return (
    <section aria-label="Job information" className="rounded-2xl border border-border bg-card shadow-card">
      <div className="flex items-start justify-between gap-4 p-5 pb-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">Customer</p>
          <p className="mt-0.5 break-words text-lg font-semibold leading-snug">{job.customer}</p>
          <p className="mt-2 text-xs font-medium text-muted-foreground">Work category</p>
          <p className="mt-0.5 text-sm font-semibold">{jobCategoryLabel(job.jobCategory)}</p>
        </div>
      </div>

      <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2">
        <div className="rounded-xl bg-accent p-4 ring-1 ring-inset ring-border">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-brand-ink">
            <CalendarClock className="size-3.5" aria-hidden /> Scheduled
          </p>
          {start && end && job.schedule && isMultiDay(job.schedule) ? (
            <MultiDaySchedule schedule={job.schedule} />
          ) : start && end ? (
            <>
              <p className="mt-2 text-sm font-semibold text-muted-foreground">
                {dayLabel}
                {dayLabel !== formatShortDay(start) && ` · ${formatShortDay(start)}`}
              </p>
              <p className="text-2xl font-bold tracking-tight tabular-nums">
                {formatClock(start)} – {formatClock(end)}
              </p>
            </>
          ) : (
            <p className="mt-2 text-lg font-semibold">{jobTimeslot(job)}</p>
          )}
        </div>

        <a
          href={mapsUrl}
          target="_blank"
          rel="noreferrer"
          className="group flex flex-col justify-between rounded-xl p-4 ring-1 ring-inset ring-border transition hover:bg-secondary hover:ring-input focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/30"
        >
          <span>
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
              <MapPin className="size-3.5" aria-hidden /> Location
            </span>
            <span className="mt-2 block break-words font-semibold leading-snug">{job.address}</span>
          </span>
          <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink">
            <Navigation className="size-4" aria-hidden /> Navigate
            <ArrowUpRight className="size-3.5 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
          </span>
        </a>
      </div>

      {showContact && (
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
          <span className="text-sm font-medium text-muted-foreground">Questions about this job?</span>
          <a
            href={`tel:${SUPERVISOR_PHONE}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-brand-ink transition hover:bg-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/30"
          >
            <Phone className="size-4" aria-hidden /> Call supervisor
          </a>
        </div>
      )}
    </section>
  );
}

/**
 * Ready check → Report → Done.
 * Done: green with a check. Current: blue. Not started yet: grey.
 * Only finished and current steps link to their screen, so the workflow cannot be skipped.
 */
export function JobProgress({ job, reportStatus, linkSteps }: { job: Job; reportStatus?: ReportStatus | undefined; linkSteps: boolean }) {
  const stages = jobStages(job, reportStatus);
  const stateLabel = { done: "Completed", current: "Current step", todo: "Not started" } as const;
  return (
    <section aria-label="Progress" className="rounded-2xl border border-border bg-card p-5 shadow-card">
      <SectionTitle>Progress</SectionTitle>
      <ol className={cn("mt-4 grid", stages.length === 4 ? "grid-cols-4" : "grid-cols-3")}>
        {stages.map((stage, index) => {
          const body = (
            <>
              <span
                className={cn(
                  "relative z-10 grid size-9 place-items-center rounded-full text-sm font-bold ring-4 ring-card transition-colors",
                  stage.state === "done" && "bg-success text-success-foreground",
                  stage.state === "current" && "bg-brand-ink text-white shadow-raised",
                  stage.state === "todo" && "bg-muted text-muted-foreground",
                )}
              >
                {stage.state === "done" ? <Check className="size-[1.125rem]" strokeWidth={3} aria-hidden /> : index + 1}
              </span>
              <span
                className={cn(
                  "mt-2 text-sm font-semibold leading-tight",
                  stage.state === "todo" ? "text-muted-foreground" : "text-foreground",
                )}
              >
                {stage.label}
              </span>
              <span
                className={cn(
                  "mt-0.5 whitespace-nowrap text-[11px] font-medium sm:text-xs",
                  stage.state === "done" ? "text-success" : stage.state === "current" ? "text-brand-ink" : "text-muted-foreground",
                )}
              >
                {stateLabel[stage.state]}
              </span>
            </>
          );
          const target =
            stage.key === "ready-check"
              ? ("/job/$jobId/ready-check" as const)
              : stage.key === "report"
                ? ("/job/$jobId/report" as const)
                : null;
          const clickable = linkSteps && target !== null && !job.cancellation && stage.state !== "todo";
          return (
            <li
              key={stage.key}
              className="relative flex flex-col items-center text-center"
              aria-current={stage.state === "current" ? "step" : undefined}
            >
              {index > 0 && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute left-[-50%] top-[1.0625rem] h-0.5 w-full",
                    stage.state === "done"
                      ? "bg-success"
                      : stage.state === "current"
                        ? "bg-gradient-to-r from-success to-brand-ink"
                        : "bg-border",
                  )}
                />
              )}
              {clickable && target ? (
                <Link
                  to={target}
                  params={{ jobId: job.id }}
                  className="flex flex-col items-center rounded-xl px-1 pb-1 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/30"
                >
                  {body}
                </Link>
              ) : (
                <span className="flex flex-col items-center px-1 pb-1">{body}</span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * Numbered task list; tasks touched by an unseen update are highlighted.
 * The technician ticks tasks off during the work; everyone sees who did which and the progress.
 */
export function TaskList({ job, changed, canTick = false }: { job: Job; changed: Set<string | undefined>; canTick?: boolean }) {
  const { setTaskDone } = useTechnician();
  const [error, setError] = useState<string | null>(null);
  const { done, total } = taskProgress(job);
  const started = job.startedAt !== undefined && typeof job.startedAt === "string";

  async function toggle(taskId: string, next: boolean) {
    setError(null);
    try {
      await setTaskDone(job.id, taskId, next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The task could not be saved.");
    }
  }

  return (
    <section className="space-y-3">
      <SectionTitle
        aside={
          total > 0 && (done > 0 || started) ? (
            <span className={cn("text-xs font-semibold tabular-nums", done === total ? "text-success" : "text-muted-foreground")}>
              {done} of {total} done
            </span>
          ) : undefined
        }
      >
        Tasks
      </SectionTitle>
      {total > 0 && (done > 0 || started) && (
        <div
          className="h-1.5 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Tasks done"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
        >
          <div className="h-full rounded-full bg-success transition-all" style={{ width: `${(done / total) * 100}%` }} />
        </div>
      )}
      <ol className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        {job.tasks.map((task, i) => {
          const isDone = Boolean(task.doneAt);
          const marker = (
            <span
              className={cn(
                "grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums",
                isDone
                  ? "bg-success text-success-foreground"
                  : changed.has(task.id)
                    ? "bg-change-fill text-change-foreground"
                    : canTick
                      ? "bg-card text-brand-ink ring-2 ring-inset ring-input"
                      : "bg-accent text-brand-ink",
              )}
            >
              {isDone ? <Check className="size-4" strokeWidth={3} aria-hidden /> : i + 1}
            </span>
          );
          const body = (
            <span className="min-w-0 flex-1">
              <span
                className={cn("block break-words font-medium leading-snug", isDone && "text-muted-foreground line-through decoration-1")}
              >
                {task.label}
              </span>
              {isDone && task.doneAt && (
                <span className="mt-0.5 block text-xs font-medium text-success">
                  Done · {technicianName(task.doneBy ?? "")} · {formatActivityTime(task.doneAt)}
                </span>
              )}
            </span>
          );
          const changedTag = changed.has(task.id) && (
            <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-change-soft px-2 py-0.5 text-xs font-semibold text-change-foreground">
              <AlertTriangle className="size-3.5" aria-hidden /> Changed
            </span>
          );
          return (
            <li key={task.id} className={cn(changed.has(task.id) && "bg-change-surface")}>
              {canTick ? (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isDone}
                  onClick={() => void toggle(task.id, !isDone)}
                  className="flex min-h-tap w-full items-center gap-3.5 px-4 py-3 text-left hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  {marker}
                  {body}
                  {changedTag}
                </button>
              ) : (
                <div className="flex items-center gap-3.5 px-4 py-3.5">
                  {marker}
                  {body}
                  {changedTag}
                </div>
              )}
            </li>
          );
        })}
        {job.tasks.length === 0 && <li className="px-4 py-3.5 font-medium text-muted-foreground">No tasks listed.</li>}
      </ol>
      {canTick && done === 0 && total > 0 && (
        <p className="text-sm font-medium text-muted-foreground">Tap a task when it is done. The supervisor sees it right away.</p>
      )}
      {error && (
        <p role="alert" className="text-sm font-semibold text-cancel-foreground">
          {error}
        </p>
      )}
    </section>
  );
}

export function RequiredItems({ job, showWorkspace = true }: { job: Job; showWorkspace?: boolean }) {
  const lists = [
    { kind: "equipment", title: "Equipment" },
    { kind: "material", title: "Material" },
  ] as const;
  return (
    <section className="space-y-3">
      <SectionTitle>Required items</SectionTitle>
      {job.items.length === 0 && (
        <p className="rounded-2xl border border-border bg-card px-4 py-3 font-medium text-muted-foreground shadow-card">
          Nothing listed.
        </p>
      )}
      {lists.map(({ kind, title }) => {
        const items = job.items.filter((item) => item.kind === kind);
        if (items.length === 0) return null;
        return (
          <div key={kind} className="space-y-1.5">
            <h3 className="px-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{title}</h3>
            <ul className="divide-y divide-border rounded-2xl border border-border bg-card shadow-card">
              {items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block break-words font-medium">{item.label}</span>
                    <StockLine item={item} className="mt-1" />
                  </span>
                  {item.locationStatus === "available" ? (
                    <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-success">
                      <CheckCircle2 className="size-4" /> On site
                    </span>
                  ) : item.locationStatus === "missing" ? (
                    <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-change-foreground">
                      <AlertTriangle className="size-4" /> Missing
                    </span>
                  ) : (
                    <span className="flex shrink-0 items-center gap-1 text-sm font-medium text-muted-foreground">
                      <ClipboardCheck className="size-4" /> Not checked
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {showWorkspace && <WorkspaceLine job={job} />}
    </section>
  );
}

/** The changes in an update: old value crossed out → new value, plus the supervisor's note. */
export function UpdateChanges({ entries, seen }: { entries: UpdateEntry[]; seen: boolean }) {
  return (
    <>
      {entries.map((entry) => (
        <div key={entry.id} className="mt-3">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{entry.field}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5 text-base font-semibold">
            {entry.oldValue && <span className="text-muted-foreground line-through">{entry.oldValue}</span>}
            {entry.oldValue && <ArrowRight className="size-5" />}
            <span className={seen ? "text-foreground" : "text-change-foreground"}>{entry.newValue}</span>
          </div>
          {entry.message && <p className="mt-1 text-sm font-medium text-muted-foreground">“{entry.message}”</p>}
        </div>
      ))}
    </>
  );
}
