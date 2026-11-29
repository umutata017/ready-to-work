import type { Job } from "./jobs";
import type { ReportStatus } from "./store";

/**
 * The one thing a technician should do next on a job, shown in the action bar.
 * Follows the workflow only: confirm an open update, the ready check, start work,
 * then the report (which completes the job).
 * When the job-start migration is not applied (`startedAt` undefined) the start step is skipped.
 */
export type NextStep =
  | { kind: "confirm-update"; label: "Mark update as seen"; hint: string }
  | { kind: "ready-check"; label: "Start ready check"; hint: string }
  | { kind: "start-work"; label: "Start work"; hint: string }
  | { kind: "report"; label: "Write report" | "Continue report"; hint: string }
  | { kind: "view-report"; label: "View report"; hint: string }
  | { kind: "none" };

export function nextStep(
  job: Pick<Job, "status" | "cancellation" | "startedAt">,
  options: { hasOpenUpdate: boolean; reportStatus?: ReportStatus | undefined },
): NextStep {
  if (job.cancellation) return { kind: "none" };
  if (options.hasOpenUpdate) {
    return { kind: "confirm-update", label: "Mark update as seen", hint: "This job changed" };
  }
  if (job.status === "not-started") {
    return { kind: "ready-check", label: "Start ready check", hint: "Check equipment and workspace first" };
  }
  if (job.status === "ready") {
    if (options.reportStatus === "submitted" || options.reportStatus === "reviewed") {
      // On a team job: this technician's part is done, the job closes when the last one finishes.
      return { kind: "view-report", label: "View report", hint: "Your part is done" };
    }
    if (job.startedAt === null) {
      return { kind: "start-work", label: "Start work", hint: "Ready check passed · records your start time" };
    }
    return options.reportStatus === "draft"
      ? { kind: "report", label: "Continue report", hint: "Your draft report is saved" }
      : { kind: "report", label: "Write report", hint: "Work in progress · finish with a report" };
  }
  return { kind: "view-report", label: "View report", hint: "This job is completed" };
}

/** True when the technician has started work but the job is not done yet. */
export function isInProgress(job: Pick<Job, "status" | "startedAt" | "cancellation">): boolean {
  return !job.cancellation && job.status === "ready" && typeof job.startedAt === "string";
}

/** Progress through a job, for the step indicator on the job screen. */
export type JobStage = {
  key: "ready-check" | "work" | "report" | "done";
  label: string;
  state: "done" | "current" | "todo";
  /** Kept for callers that only need yes/no. */
  done: boolean;
  current: boolean;
};

export function jobStages(
  job: Pick<Job, "status" | "startedAt">,
  reportStatus?: ReportStatus | undefined,
): JobStage[] {
  const tracksStart = job.startedAt !== undefined;
  const readyDone = job.status === "ready" || job.status === "done";
  const workDone = job.status === "done" || (readyDone && typeof job.startedAt === "string");
  const reportDone = job.status === "done" || reportStatus === "submitted" || reportStatus === "reviewed";
  const jobDone = job.status === "done";
  const stage = (key: JobStage["key"], label: string, done: boolean, current: boolean): JobStage => ({
    key,
    label,
    done,
    current,
    state: done ? "done" : current ? "current" : "todo",
  });
  const beforeReport = tracksStart ? workDone : readyDone;
  return [
    stage("ready-check", "Ready check", readyDone, !readyDone),
    ...(tracksStart ? [stage("work", "Started", workDone, readyDone && !workDone)] : []),
    stage("report", "Report", reportDone, beforeReport && !reportDone),
    stage("done", "Done", jobDone, reportDone && !jobDone),
  ];
}
