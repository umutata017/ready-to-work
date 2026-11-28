import { Link } from "@tanstack/react-router";
import { ChevronRight, MessageCircle, ShieldCheck } from "lucide-react";
import { technicianName, type Job } from "@/data/jobs";
import { formatClock, relativeDayLabel } from "@/data/planning";
import {
  confirmLink,
  confirmMessage,
  readinessWindowLabel,
  upcomingReadiness,
  whatsappLink,
  type ReadinessLevel,
} from "@/data/readiness";
import { cn } from "@/lib/utils";
import { ReadinessBadge } from "./WorkspacePanel";

/**
 * Supervisor home: every job from today up to the next working day, with go / check / no-go,
 * so problems are fixed before the technician drives out.
 */
export function ReadinessBoard({ jobs, hasOpenUpdate }: { jobs: Job[]; hasOpenUpdate: (job: Job) => boolean }) {
  const rows = upcomingReadiness(jobs, hasOpenUpdate);
  const counts = rows.reduce<Record<ReadinessLevel, number>>(
    (acc, row) => ({ ...acc, [row.readiness.level]: acc[row.readiness.level] + 1 }),
    { "no-go": 0, check: 0, go: 0 },
  );
  const origin = typeof window === "undefined" ? "" : window.location.origin;

  return (
    <section aria-label="Ready to go" className="rounded-2xl border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="size-5 text-brand-ink" aria-hidden />
          <div>
            <h2 className="font-semibold leading-tight">Ready to go?</h2>
            <p className="text-sm font-medium text-muted-foreground">{readinessWindowLabel()}</p>
          </div>
        </div>
        {rows.length > 0 && (
          <p className="text-sm font-semibold">
            {counts["no-go"] > 0 && <span className="text-cancel-foreground">{counts["no-go"]} no-go · </span>}
            {counts.check > 0 && <span className="text-change-foreground">{counts.check} to check · </span>}
            <span className="text-success">{counts.go} go</span>
          </p>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="px-5 py-4 font-medium text-muted-foreground">No jobs to prepare for this period.</p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map(({ job, readiness }) => {
            const start = new Date(job.schedule!.start);
            const askSite =
              job.confirmCode && readiness.reasons.some((reason) => reason.kind === "workspace" && reason.level === "check");
            return (
              <li
                key={job.id}
                className={cn(
                  "px-5 py-3.5",
                  readiness.level === "no-go" && "bg-cancel-surface/50",
                )}
              >
                <div className="flex items-start gap-3">
                  <ReadinessBadge level={readiness.level} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                  <Link
                    to="/supervisor/job/$jobId"
                    params={{ jobId: job.id }}
                    className="group block rounded-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/30"
                  >
                    <span className="flex items-center gap-1 font-semibold leading-snug group-hover:underline">
                      <span className="truncate">{job.project}</span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </span>
                    <span className="block text-sm font-medium text-muted-foreground">
                      {relativeDayLabel(start)} · {formatClock(start)} · {technicianName(job.technicianId)}
                    </span>
                    {readiness.reasons.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-sm font-medium">
                        {readiness.reasons.map((reason) => (
                          <li
                            key={reason.text}
                            className={reason.level === "no-go" ? "text-cancel-foreground" : "text-change-foreground"}
                          >
                            {reason.text}
                          </li>
                        ))}
                      </ul>
                    )}
                  </Link>
                {askSite && origin && (
                  <a
                    href={whatsappLink(confirmMessage(job, confirmLink(job.confirmCode!, origin)), job.siteContact?.phone)}
                    target="_blank"
                    rel="noreferrer"
                    className="-ml-2 mt-1 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-brand-ink hover:bg-accent"
                  >
                    <MessageCircle className="size-4" aria-hidden />
                    Ask {job.siteContact?.name || "site contact"} via WhatsApp
                  </a>
                )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
