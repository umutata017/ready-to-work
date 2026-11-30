import {
  actorName,
  extraDaysLabel,
  partOrderCode,
  requesterName,
  technicianName,
  type Job,
  type JobFile,
} from "./jobs";
import { directlyReplaced, documentVersion } from "./documents";
import { formatClock, relativeDayLabel } from "./planning";
import type { JobReport } from "./store";

/**
 * One line in a job's activity feed, built only from data that is stored:
 * the update history, the report, part orders and uploaded files. Nothing is made up —
 * events without a stored time are left out, and "by" is only filled in when the record
 * says who it was (or when only one role can do that action in the app, e.g. edits).
 */
export type ActivityTone = "info" | "success" | "attention" | "danger";
export type ActivityIcon =
  | "created"
  | "edited"
  | "assigned"
  | "ready"
  | "started"
  | "cancelled"
  | "workspace"
  | "seen"
  | "report"
  | "reviewed"
  | "part"
  | "delivered"
  | "file"
  | "photo"
  | "problem"
  | "task"
  | "extra";

export type ActivityItem = {
  id: string;
  at: string;
  title: string;
  detail?: string | undefined;
  /** Shown as "from → to" when both are known. */
  change?: { from: string; to: string } | undefined;
  note?: string | undefined;
  by?: string | undefined;
  tone: ActivityTone;
  icon: ActivityIcon;
  /** An update the technician has not confirmed yet. */
  unseen?: boolean | undefined;
};

const STATUS_WORDS: Record<string, string> = {
  "not-started": "Not started",
  ready: "Ready",
  done: "Done",
  Ready: "Ready",
};

const SUPERVISOR = "Supervisor";

/**
 * A new document version is stored twice: as the file, and as a history entry that notifies the
 * technician. Find the file behind such an entry, so the feed shows it as one event.
 */
function documentForEntry(job: Job, entry: Job["history"][number]): JobFile | undefined {
  if (entry.kind !== "edited" || !entry.field.startsWith("Document")) return undefined;
  const at = new Date(entry.at).getTime();
  return (job.files ?? []).find(
    (file) =>
      file.document?.title === entry.newValue &&
      directlyReplaced(job, file.id).length > 0 &&
      Math.abs(new Date(file.createdAt).getTime() - at) < 5 * 60 * 1000,
  );
}

/** `reports`: one report, or all reports of a team job (one per technician). */
export function buildActivity(job: Job, reports?: JobReport | JobReport[]): ActivityItem[] {
  const items: ActivityItem[] = [];
  // Files already shown through their history entry.
  const shownFiles = new Set<string>();

  for (const entry of job.history) {
    const document = documentForEntry(job, entry);
    if (document?.document) {
      shownFiles.add(document.id);
      items.push({
        id: entry.id,
        at: entry.at,
        title: "New document version",
        change: entry.oldValue ? { from: entry.oldValue, to: entry.newValue } : undefined,
        detail: `${document.document.type} · v${documentVersion(job, document.id)}`,
        note: entry.message,
        by: actorName(entry.actor) ?? SUPERVISOR,
        tone: "attention",
        icon: "file",
        unseen: entry.notify && !entry.seenAt,
      });
    }
    switch (document ? "merged" : entry.kind) {
      case "created":
        items.push({ id: entry.id, at: entry.at, title: "Job created", detail: entry.newValue, by: actorName(entry.actor) ?? SUPERVISOR, tone: "info", icon: "created" });
        break;
      case "assigned":
      case "reassigned":
        items.push({
          id: entry.id,
          at: entry.at,
          title: entry.kind === "assigned" ? "Technician assigned" : "Technician changed",
          change: entry.oldValue ? { from: entry.oldValue, to: entry.newValue } : undefined,
          detail: entry.oldValue ? undefined : entry.newValue,
          note: entry.message,
          by: actorName(entry.actor) ?? SUPERVISOR,
          tone: "info",
          icon: "assigned",
        });
        break;
      case "edited":
        items.push({
          id: entry.id,
          at: entry.at,
          title: `${entry.field} changed`,
          change: entry.oldValue ? { from: entry.oldValue, to: entry.newValue } : undefined,
          detail: entry.oldValue ? undefined : entry.newValue,
          note: entry.message,
          by: actorName(entry.actor) ?? SUPERVISOR,
          tone: "attention",
          icon: "edited",
          unseen: entry.notify && !entry.seenAt,
        });
        break;
      case "ready":
        items.push({
          id: entry.id,
          at: entry.at,
          title: "Ready check completed",
          change: { from: STATUS_WORDS[entry.oldValue] ?? entry.oldValue, to: STATUS_WORDS[entry.newValue] ?? entry.newValue },
          by: actorName(entry.actor) ?? "Technician",
          tone: "success",
          icon: "ready",
        });
        break;
      case "started":
        items.push({
          id: entry.id,
          at: entry.at,
          title: "Work started",
          change: { from: entry.oldValue || "Ready", to: entry.newValue || "In progress" },
          by: actorName(entry.actor) ?? "Technician",
          tone: "info",
          icon: "started",
        });
        break;
      case "workspace":
        items.push({
          id: entry.id,
          at: entry.at,
          title:
            entry.newValue === "Available"
              ? "Workspace confirmed available"
              : entry.newValue === "Not available"
                ? "Workspace not available"
                : "Workspace to be confirmed again",
          change: entry.oldValue ? { from: entry.oldValue, to: entry.newValue } : undefined,
          note: entry.message,
          by: actorName(entry.actor),
          tone: entry.newValue === "Available" ? "success" : entry.newValue === "Not available" ? "danger" : "info",
          icon: "workspace",
          unseen: entry.notify && !entry.seenAt,
        });
        break;
      case "problem":
        items.push({
          id: entry.id,
          at: entry.at,
          title: "Problem reported",
          detail: entry.field,
          note: entry.newValue.trim() || undefined,
          by: actorName(entry.actor) ?? "Technician",
          tone: "danger",
          icon: "problem",
        });
        break;
      case "extra-work": {
        const days = entry.oldValue.trim();
        items.push({
          id: entry.id,
          at: entry.at,
          title: "Extra work requested",
          detail: entry.newValue.split("\n").filter(Boolean).join(", "),
          note: [entry.message?.trim(), extraDaysLabel(days === "" ? undefined : Number(days))].filter(Boolean).join(" · "),
          by: actorName(entry.actor) ?? "Technician",
          tone: "attention",
          icon: "extra",
        });
        break;
      }
      case "cancelled":
        items.push({
          id: entry.id,
          at: entry.at,
          title: "Job cancelled",
          detail: entry.newValue,
          note: entry.message,
          by: actorName(entry.actor) ?? SUPERVISOR,
          tone: "danger",
          icon: "cancelled",
        });
        break;
    }
    // Confirmation of an update is its own event, at the moment it was seen.
    if (entry.seenAt && entry.kind === "extra-work") {
      items.push({
        id: `${entry.id}-seen`,
        at: entry.seenAt,
        title: "Extra work planned",
        detail: entry.newValue.split("\n").filter(Boolean).join(", "),
        by: SUPERVISOR,
        tone: "success",
        icon: "extra",
      });
    } else if (entry.seenAt && entry.kind === "problem") {
      items.push({
        id: `${entry.id}-seen`,
        at: entry.seenAt,
        title: "Problem seen",
        detail: entry.field,
        by: SUPERVISOR,
        tone: "success",
        icon: "seen",
      });
    } else if (entry.seenAt && entry.kind !== "created") {
      items.push({
        id: `${entry.id}-seen`,
        at: entry.seenAt,
        title: "Update seen",
        detail: entry.field,
        by: actorName(entry.seenBy) ?? "Technician",
        tone: "success",
        icon: "seen",
      });
    }
  }

  const teamReports = reports === undefined ? [] : Array.isArray(reports) ? reports : [reports];
  for (const report of teamReports) {
  if (report.submittedAt) {
    items.push({
      id: `${report.id}-submitted`,
      at: report.submittedAt,
      title:
        report.part > 1
          ? `Extra work done, report ${report.part} submitted`
          : new Set(teamReports.map((r) => r.technicianId)).size > 1 || job.technicianIds.length > 1
            ? "Part done, report submitted"
            : "Report submitted",
      detail:
        [
          report.nothingToReport ? "Nothing to report" : undefined,
          report.problems?.length ? `Problems: ${report.problems.map((problem) => problem.tag).join(", ")}` : undefined,
          report.followUpNeeded ? "Follow-up needed" : undefined,
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
      note: report.notes?.trim() || undefined,
      by: technicianName(report.technicianId),
      tone: "success",
      icon: "report",
    });
  }
  if (report.reviewedAt) {
    items.push({ id: `${report.id}-reviewed`, at: report.reviewedAt, title: "Report reviewed", detail: teamReports.length > 1 ? technicianName(report.technicianId) : undefined, by: SUPERVISOR, tone: "success", icon: "reviewed" });
  }
  }

  for (const task of job.tasks) {
    if (!task.doneAt) continue;
    items.push({
      id: `${job.id}-${task.id}-done`,
      at: task.doneAt,
      title: "Task done",
      detail: task.label,
      by: task.doneBy ? technicianName(task.doneBy) : "Technician",
      tone: "success",
      icon: "task",
    });
  }

  // On a team job the whole job is closed separately, by whoever finished last.
  if (job.completedAt && job.completedBy) {
    items.push({ id: `${job.id}-completed`, at: job.completedAt, title: "Whole job completed", by: technicianName(job.completedBy), tone: "success", icon: "ready" });
  }

  for (const order of job.parts ?? []) {
    const what = `${partOrderCode(job, order)} · ${order.part} × ${order.quantity}`;
    items.push({ id: `${order.id}-requested`, at: order.createdAt, title: "Part requested", detail: what, note: order.note, by: requesterName(order.requestedBy), tone: "info", icon: "part" });
    if (order.orderedAt) {
      items.push({ id: `${order.id}-ordered`, at: order.orderedAt, title: "Part ordered", detail: what, by: SUPERVISOR, tone: "info", icon: "part" });
    }
    if (order.deliveredAt) {
      items.push({ id: `${order.id}-delivered`, at: order.deliveredAt, title: "Part delivered", detail: what, by: SUPERVISOR, tone: "success", icon: "delivered" });
    }
    if (order.cancelledAt) {
      items.push({
        id: `${order.id}-cancelled`,
        at: order.cancelledAt,
        title: "Part order cancelled",
        detail: what,
        tone: "danger",
        icon: "cancelled",
      });
    }
  }

  for (const file of job.files ?? []) {
    if (shownFiles.has(file.id)) {
      // Shown above as one event; only add when the technician confirmed it.
      if (file.document?.confirmedAt) {
        items.push({
          id: `${file.id}-confirmed`,
          at: file.document.confirmedAt,
          title: "New version confirmed",
          detail: `${file.document.title} · ${file.document.type} · v${documentVersion(job, file.id)}`,
          by: file.document.confirmedBy ? requesterName(file.document.confirmedBy) : "Technician",
          tone: "success",
          icon: "seen",
        });
      }
      continue;
    }
    if (file.kind === "file" && file.document) {
      const replaced = directlyReplaced(job, file.id);
      const what = `${file.document.title} · ${file.document.type} · v${documentVersion(job, file.id)}`;
      items.push({
        id: `${file.id}-uploaded`,
        at: file.createdAt,
        title: replaced.length ? "New document version" : "Document added",
        detail: what,
        change: replaced.length
          ? { from: replaced.map((doc) => doc.document.title).join(", "), to: file.document.title }
          : undefined,
        note: file.document.changeNote,
        by: requesterName(file.uploadedBy),
        tone: replaced.length ? "attention" : "info",
        icon: "file",
      });
      if (file.document.confirmedAt) {
        items.push({
          id: `${file.id}-confirmed`,
          at: file.document.confirmedAt,
          title: "New version confirmed",
          detail: what,
          by: file.document.confirmedBy ? requesterName(file.document.confirmedBy) : "Technician",
          tone: "success",
          icon: "seen",
        });
      }
      continue;
    }
    items.push({
      id: `${file.id}-uploaded`,
      at: file.createdAt,
      title: file.kind === "photo" ? "Photo added" : "File uploaded",
      detail: file.kind === "photo" ? undefined : file.name,
      by: requesterName(file.uploadedBy),
      tone: "info",
      icon: file.kind === "photo" ? "photo" : "file",
    });
  }

  return items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}

/** "Today, 08:42", "Yesterday, 17:10", "Mon 16 Nov, 09:00". */
export function formatActivityTime(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${relativeDayLabel(date, now)}, ${formatClock(date)}`;
}

