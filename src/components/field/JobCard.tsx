import { Link } from "@tanstack/react-router";
import { ChevronRight, Clock, DoorOpen, History, ListChecks, MapPin, Package } from "lucide-react";
import { useMemo } from "react";
import { buildActivity, formatActivityTime } from "@/data/activity";
import {
  CANCEL_REASON_LABELS,
  jobCode,
  openPartOrders,
  taskProgress,
  type Job,
} from "@/data/jobs";
import { jobTimeslot } from "@/data/planning";
import { REPORT_STATUS_LABELS, type DisplayStatus, type JobReport, type ReportStatus } from "@/data/store";
import { cn } from "@/lib/utils";

export const statusLabel: Record<DisplayStatus, string> = {
  cancelled: "Cancelled",
  updated: "Updated",
  "not-started": "Not started",
  ready: "Ready",
  "in-progress": "In progress",
  done: "Done",
};

/** Badge colours per status: yellow for updates / not started, green only for ready and done. */
export const statusStyle: Record<DisplayStatus, string> = {
  cancelled: "bg-cancel-surface text-cancel-foreground ring-1 ring-inset ring-cancel-border",
  updated: "bg-change-soft text-change-foreground ring-1 ring-inset ring-change-border",
  "not-started": "bg-pending text-change-foreground ring-1 ring-inset ring-change-border/70",
  ready: "bg-card text-success ring-1 ring-inset ring-success",
  "in-progress": "bg-accent text-brand-ink ring-1 ring-inset ring-brand-ink/30",
  done: "bg-success text-success-foreground",
};

const statusDot: Record<DisplayStatus, string> = {
  cancelled: "bg-cancel-foreground",
  updated: "bg-change animate-pulse",
  "not-started": "bg-change",
  ready: "bg-success",
  "in-progress": "bg-brand-ink",
  done: "bg-success-foreground",
};

/** Small pill with a coloured dot: "● Ready". */
export function StatusBadge({ status, className }: { status: DisplayStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold leading-none",
        statusStyle[status],
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", statusDot[status])} aria-hidden />
      {statusLabel[status]}
    </span>
  );
}

export function JobCard({
  job,
  status,
  reportStatus,
  report,
  detailPath = "/job/$jobId",
}: {
  job: Job;
  status: DisplayStatus;
  reportStatus?: ReportStatus | undefined;
  /** Used for the "latest activity" line, so report events count too. */
  report?: JobReport | JobReport[] | undefined;
  detailPath?: "/job/$jobId" | "/supervisor/job/$jobId";
}) {
  const updated = status === "updated";
  const cancelled = status === "cancelled" ? job.cancellation : undefined;
  const supervisor = detailPath === "/supervisor/job/$jobId";
  const openOrders = job.cancellation ? [] : openPartOrders(job);
  const toOrder = openOrders.filter((order) => order.status === "requested").length;
  const tasks = taskProgress(job);
  // Task progress once the work is under way (or when some are already ticked).
  const showTasks = tasks.total > 0 && !job.cancellation && (tasks.done > 0 || typeof job.startedAt === "string");
  const footer = openOrders.length > 0 || (supervisor && reportStatus) || showTasks;
  const latest = useMemo(() => buildActivity(job, report)[0], [job, report]);
  // Before the work starts: is the workspace free? Only once the confirmation migration is applied.
  const workspace =
    job.workspace && !job.cancellation && job.status !== "done" && typeof job.startedAt !== "string"
      ? job.workspace.state
      : undefined;

  return (
    <Link
      to={detailPath}
      params={{ jobId: job.id }}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-2xl border bg-card text-foreground shadow-card transition duration-150 hover:-translate-y-px hover:shadow-raised focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/30",
        cancelled ? "border-cancel-border bg-cancel-surface" : updated ? "border-change-border" : "border-border hover:border-input",
      )}
    >
      {(updated || cancelled) && (
        <span
          aria-hidden
          className={cn("absolute inset-y-0 left-0 w-1", cancelled ? "bg-cancel-foreground" : "bg-change-border")}
        />
      )}
      <div className="p-5">
        <div className="flex items-center justify-between gap-3">
          <span
            className="font-mono text-xs font-semibold tracking-wide text-muted-foreground"
            aria-label="Job number"
          >
            {jobCode(job)}
          </span>
          <StatusBadge status={status} />
        </div>
        <h2 className={cn("mt-2.5 text-lg font-semibold leading-snug", cancelled && "text-muted-foreground line-through decoration-1")}>
          {job.project}
        </h2>
        <p className="mt-0.5 text-sm font-medium text-muted-foreground">{job.customer}</p>

        {cancelled && (
          <p className="mt-3 rounded-lg bg-card/70 px-3 py-2 text-sm font-semibold text-cancel-foreground ring-1 ring-inset ring-cancel-border">
            {CANCEL_REASON_LABELS[cancelled.reason]}
            {cancelled.note && <span className="mt-0.5 block font-medium">“{cancelled.note}”</span>}
          </p>
        )}

        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex items-center gap-2.5">
            <dt className="sr-only">Planned for</dt>
            <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <dd className="font-semibold">{jobTimeslot(job)}</dd>
          </div>
          <div className="flex items-center gap-2.5">
            <dt className="sr-only">Address</dt>
            <MapPin className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <dd className="min-w-0 truncate font-medium">{job.address}</dd>
          </div>
          {workspace && (
            <div
              className={cn(
                "flex items-center gap-2.5",
                workspace === "free" ? "text-success" : workspace === "not-free" ? "text-cancel-foreground" : "text-change-foreground",
              )}
            >
              <dt className="sr-only">Workspace</dt>
              <DoorOpen className="size-4 shrink-0" aria-hidden />
              <dd className="min-w-0 truncate font-semibold">
                {workspace === "free"
                  ? "Workspace available"
                  : workspace === "not-free"
                    ? `Workspace not available${job.workspace?.note ? `: ${job.workspace.note}` : ""}`
                    : "Workspace not confirmed yet"}
              </dd>
            </div>
          )}
          {latest && (
            <div className="flex items-center gap-2.5 text-muted-foreground">
              <dt className="sr-only">Latest activity</dt>
              <History className="size-4 shrink-0" aria-hidden />
              <dd className="min-w-0 truncate font-medium">
                <span className="text-foreground">{latest.title}</span> · {formatActivityTime(latest.at)}
              </dd>
            </div>
          )}
        </dl>
      </div>

      <div
        className={cn(
          "mt-auto flex items-center gap-2 px-5 py-3 text-sm",
          footer ? "border-t border-border bg-secondary/60" : "pt-0",
        )}
      >
        {showTasks && (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums",
              tasks.done === tasks.total ? "bg-card text-success ring-1 ring-inset ring-success" : "bg-accent text-foreground",
            )}
          >
            <ListChecks className="size-3.5" aria-hidden />
            {tasks.done}/{tasks.total} tasks
          </span>
        )}
        {openOrders.length > 0 && (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
              toOrder ? "bg-change-soft text-change-foreground" : "bg-accent text-foreground",
            )}
          >
            <Package className="size-3.5" aria-hidden />
            {toOrder
              ? `${toOrder} ${toOrder === 1 ? "part" : "parts"} to order`
              : `${openOrders.length} on the way`}
          </span>
        )}
        {supervisor && reportStatus && (
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold",
              reportStatus === "submitted"
                ? "bg-change-soft text-change-foreground"
                : reportStatus === "reviewed"
                  ? "bg-card text-success ring-1 ring-inset ring-success"
                  : "bg-card text-muted-foreground ring-1 ring-inset ring-border",
            )}
          >
            Report: {REPORT_STATUS_LABELS[reportStatus]}
          </span>
        )}
        <span className="ml-auto inline-flex items-center gap-0.5 font-medium text-muted-foreground transition group-hover:text-brand-ink">
          Open
          <ChevronRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
        </span>
      </div>
    </Link>
  );
}
