import { documentVersion, unconfirmedDocuments } from "./documents";
import { openPartOrders, requesterName, workspaceState, type Job } from "./jobs";
import { addDays, formatClock, formatShortDay, isMultiDay, isSameDay, startOfDay } from "./planning";

/**
 * Go / no-go before the technician travels.
 *   no-go: the job cannot go ahead as planned (workspace not free, item missing, part not delivered)
 *   check: nobody has confirmed something yet (workspace, a change, a new document version)
 *   go:    everything is confirmed
 */
export type ReadinessLevel = "go" | "check" | "no-go";
export type ReadinessReason = {
  level: Exclude<ReadinessLevel, "go">;
  kind: "workspace" | "item" | "part" | "update" | "document";
  text: string;
};
export type Readiness = { level: ReadinessLevel; reasons: ReadinessReason[] };

export const READINESS_LABELS: Record<ReadinessLevel, string> = {
  go: "Go",
  check: "Check",
  "no-go": "No-go",
};

/**
 * Readiness of a job that has not started yet. Undefined for jobs where it no longer
 * matters: cancelled, done, or already started.
 */
export function jobReadiness(job: Job, options: { hasOpenUpdate: boolean }): Readiness | undefined {
  if (job.cancellation || job.status === "done" || typeof job.startedAt === "string") return undefined;
  const reasons: ReadinessReason[] = [];

  const workspace = workspaceState(job);
  if (workspace === "not-free") {
    const note = job.workspace?.note;
    reasons.push({ level: "no-go", kind: "workspace", text: note ? `Workspace not available: ${note}` : "Workspace not available" });
  } else if (workspace === "unconfirmed") {
    reasons.push({ level: "check", kind: "workspace", text: "Workspace not confirmed" });
  }

  for (const item of job.items) {
    if (item.locationStatus === "missing") reasons.push({ level: "no-go", kind: "item", text: `Missing: ${item.label}` });
  }
  for (const order of openPartOrders(job)) {
    reasons.push({ level: "no-go", kind: "part", text: `Not delivered yet: ${order.part}` });
  }
  if (options.hasOpenUpdate) {
    reasons.push({ level: "check", kind: "update", text: "Technician has not seen the latest change" });
  }
  for (const doc of unconfirmedDocuments(job)) {
    reasons.push({
      level: "check",
      kind: "document",
      text: `New version not confirmed: ${doc.document.title} (v${documentVersion(job, doc.id)})`,
    });
  }

  const level: ReadinessLevel = reasons.some((r) => r.level === "no-go")
    ? "no-go"
    : reasons.length > 0
      ? "check"
      : "go";
  // Most serious first.
  reasons.sort((a, b) => (a.level === b.level ? 0 : a.level === "no-go" ? -1 : 1));
  return { level, reasons };
}

/**
 * The one workspace message at the top of the technician's job, before work starts:
 *   "not-free"   don't travel
 *   "free-again" it became free again and the technician has not marked that as seen yet
 */
export function workspaceNotice(
  job: Pick<Job, "workspace" | "workspaceAvailable" | "history" | "cancellation" | "startedAt" | "status">,
): "not-free" | "free-again" | undefined {
  if (job.cancellation || typeof job.startedAt === "string" || job.status === "done") return undefined;
  const state = workspaceState(job);
  if (state === "not-free") return "not-free";
  const freeAgain =
    state === "free" &&
    job.history.some((entry) => entry.kind === "workspace" && entry.notify && !entry.seenAt && entry.newValue === "Available");
  return freeAgain ? "free-again" : undefined;
}

/** "Confirmed by site contact · Wed 2 Dec, 14:02", or undefined when nobody has. */
export function workspaceConfirmedLine(job: Pick<Job, "workspace">): string | undefined {
  const check = job.workspace;
  if (!check || check.state === "unconfirmed" || !check.by) return undefined;
  const verb = check.state === "free" ? "Confirmed" : "Reported";
  const who = lowerRole(requesterName(check.by));
  if (!check.at) return `${verb} by ${who}`;
  const at = new Date(check.at);
  return `${verb} by ${who} · ${formatShortDay(at)}, ${formatClock(at)}`;
}

/** "Supervisor" → "supervisor", "Site contact" → "site contact"; names stay as they are. */
function lowerRole(who: string): string {
  return who === "Supervisor" || who === "Site contact" ? who.toLowerCase() : who;
}

/** The first working day after `day` (Friday → Monday). */
export function nextWorkingDay(day: Date): Date {
  let next = addDays(startOfDay(day), 1);
  while (next.getDay() === 0 || next.getDay() === 6) next = addDays(next, 1);
  return next;
}

/**
 * Jobs the planner should look at now: planned from today up to and including the next
 * working day, not started, not done, not cancelled. No-go first, then check, then go;
 * within a level, by start time.
 */
export function upcomingReadiness(
  jobs: Job[],
  hasOpenUpdate: (job: Job) => boolean,
  now = new Date(),
): { job: Job; readiness: Readiness }[] {
  const from = startOfDay(now);
  const until = addDays(nextWorkingDay(now), 1);
  const rank: Record<ReadinessLevel, number> = { "no-go": 0, check: 1, go: 2 };
  return jobs
    .filter((job) => {
      if (!job.schedule) return false;
      const start = new Date(job.schedule.start);
      return start >= from && start < until;
    })
    .flatMap((job) => {
      const readiness = jobReadiness(job, { hasOpenUpdate: hasOpenUpdate(job) });
      return readiness ? [{ job, readiness }] : [];
    })
    .sort(
      (a, b) =>
        rank[a.readiness.level] - rank[b.readiness.level] ||
        a.job.schedule!.start.localeCompare(b.job.schedule!.start),
    );
}

/** "Today", "Monday" … for the readiness panel heading. */
export function readinessWindowLabel(now = new Date()): string {
  const next = nextWorkingDay(now);
  const tomorrow = addDays(startOfDay(now), 1);
  return isSameDay(next, tomorrow)
    ? "Today and tomorrow"
    : `Today to ${next.toLocaleDateString("en-GB", { weekday: "long" })}`;
}

/** The page the site contact opens. */
export function confirmLink(code: string, origin: string): string {
  return `${origin.replace(/\/$/, "")}/confirm/${code}`;
}

/** The message the supervisor sends to the site contact. */
export function confirmMessage(job: Pick<Job, "project" | "address" | "schedule" | "siteContact">, link: string): string {
  const name = job.siteContact?.name?.trim();
  const hours = job.schedule
    ? `${formatClock(new Date(job.schedule.start))}–${formatClock(new Date(job.schedule.end))}`
    : "";
  const when = !job.schedule
    ? "the planned time"
    : isMultiDay(job.schedule)
      ? `${formatShortDay(new Date(job.schedule.start))} to ${formatShortDay(new Date(job.schedule.end))}, ${hours} each day`
      : `${formatShortDay(new Date(job.schedule.start))}, ${hours}`;
  return (
    `${name ? `Hello ${name}, ` : "Hello, "}our technician is planned for "${job.project}" at ${job.address} on ${when}. ` +
    `Is the workspace available and reachable then? Please tap to answer: ${link}`
  );
}

/** WhatsApp share link; with a phone number it opens that chat directly. Dutch 06… numbers get +31. */
export function whatsappLink(message: string, phone?: string): string {
  const trimmed = (phone ?? "").trim();
  let digits = trimmed.replace(/[^\d]/g, "");
  if (trimmed.startsWith("00")) digits = digits.slice(2);
  else if (!trimmed.startsWith("+") && digits.startsWith("0")) digits = `31${digits.slice(1)}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
