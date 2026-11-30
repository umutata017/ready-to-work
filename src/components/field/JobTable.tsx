import { Link, useNavigate } from "@tanstack/react-router";
import { LayoutGrid, Table2 } from "lucide-react";
import { useEffect, useState } from "react";
import { crewShort, jobCode, openPartOrders, taskProgress, type Job } from "@/data/jobs";
import { jobTimeslot } from "@/data/planning";
import { jobReadiness } from "@/data/readiness";
import type { DisplayStatus } from "@/data/store";
import { cn } from "@/lib/utils";
import { StatusBadge } from "./JobCard";
import { ReadinessBadge } from "./WorkspacePanel";

export type JobView = "cards" | "table";
const VIEW_KEY = "advantiq.jobView";

/** Cards or table, remembered on this device. */
export function useJobView(): [JobView, (view: JobView) => void] {
  const [view, setViewState] = useState<JobView>("cards");
  useEffect(() => {
    try {
      if (window.localStorage.getItem(VIEW_KEY) === "table") setViewState("table");
    } catch {
      // Private mode: cards.
    }
  }, []);
  const setView = (next: JobView) => {
    setViewState(next);
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      // Not remembered in private mode.
    }
  };
  return [view, setView];
}

export function JobViewToggle({ view, onChange }: { view: JobView; onChange: (view: JobView) => void }) {
  const options = [
    { key: "cards", label: "Cards", icon: LayoutGrid },
    { key: "table", label: "Table", icon: Table2 },
  ] as const;
  return (
    <div role="group" aria-label="Show jobs as" className="inline-flex shrink-0 rounded-2xl border border-border bg-card p-1 shadow-card">
      {options.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          type="button"
          aria-pressed={view === key}
          title={label}
          onClick={() => onChange(key)}
          className={cn(
            "inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition",
            view === key ? "bg-brand-ink text-white shadow-card" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-4" aria-hidden />
          <span className="sr-only sm:not-sr-only">{label}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Jobs as a compact table: one row per job, the whole row opens it. On a phone the table
 * scrolls sideways inside its frame; the job number and project stay readable on the left.
 */
export function JobTable({
  jobs,
  statusOf,
  detailPath,
  supervisor = false,
  hasOpenUpdate,
}: {
  jobs: Job[];
  statusOf: (job: Job) => DisplayStatus;
  detailPath: "/job/$jobId" | "/supervisor/job/$jobId";
  supervisor?: boolean;
  hasOpenUpdate?: (job: Job) => boolean;
}) {
  const navigate = useNavigate();
  if (jobs.length === 0) return null;
  const head = "px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground";
  const cell = "px-3 py-3 align-top";
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-card">
      <table className="w-full min-w-[40rem] border-collapse text-sm">
        <thead className="border-b border-border bg-secondary/60">
          <tr>
            <th scope="col" className={head}>Job</th>
            <th scope="col" className={head}>Project</th>
            <th scope="col" className={head}>Planned</th>
            {supervisor && <th scope="col" className={head}>Team</th>}
            <th scope="col" className={head}>Status</th>
            <th scope="col" className={head}>Tasks</th>
            {supervisor && <th scope="col" className={head}>Ready?</th>}
            <th scope="col" className={head}>Parts</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {jobs.map((job) => {
            const status = statusOf(job);
            const tasks = taskProgress(job);
            const parts = job.cancellation ? 0 : openPartOrders(job).length;
            const readiness = supervisor ? jobReadiness(job, { hasOpenUpdate: hasOpenUpdate?.(job) ?? false }) : undefined;
            return (
              <tr
                key={job.id}
                onClick={() => void navigate({ to: detailPath, params: { jobId: job.id } })}
                className={cn(
                  "cursor-pointer transition hover:bg-secondary/60",
                  status === "cancelled" && "bg-cancel-surface/60",
                  status === "updated" && "bg-change-surface/60",
                )}
              >
                <td className={cn(cell, "whitespace-nowrap font-mono text-xs font-semibold text-muted-foreground")}>
                  {jobCode(job)}
                </td>
                <td className={cn(cell, "min-w-[11rem]")}>
                  <Link
                    to={detailPath}
                    params={{ jobId: job.id }}
                    onClick={(event) => event.stopPropagation()}
                    className={cn(
                      "font-semibold text-foreground hover:text-brand-ink hover:underline",
                      status === "cancelled" && "text-muted-foreground line-through decoration-1",
                    )}
                  >
                    {job.project}
                  </Link>
                  <span className="block text-xs font-medium text-muted-foreground">{job.customer}</span>
                </td>
                <td className={cn(cell, "min-w-[9rem] font-medium")}>{jobTimeslot(job)}</td>
                {supervisor && <td className={cn(cell, "whitespace-nowrap font-medium")}>{crewShort(job)}</td>}
                <td className={cell}>
                  <StatusBadge status={status} />
                </td>
                <td className={cn(cell, "whitespace-nowrap tabular-nums")}>
                  {tasks.total === 0 ? (
                    <span className="text-muted-foreground">–</span>
                  ) : (
                    <span className={cn("font-semibold", tasks.done === tasks.total ? "text-success" : "text-foreground")}>
                      {tasks.done}/{tasks.total}
                    </span>
                  )}
                </td>
                {supervisor && (
                  <td className={cell}>{readiness ? <ReadinessBadge level={readiness.level} /> : <span className="text-muted-foreground">–</span>}</td>
                )}
                <td className={cn(cell, "whitespace-nowrap tabular-nums")}>
                  {parts ? <span className="font-semibold">{parts} open</span> : <span className="text-muted-foreground">–</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
