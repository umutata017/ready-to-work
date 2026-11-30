import { Link, createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, ChevronRight, ClipboardList, FileClock, FileCheck2 } from "lucide-react";
import { useState } from "react";
import { useSupervisorNav } from "@/components/field/AppNav";
import { AppShell } from "@/components/field/AppShell";
import { FieldButton } from "@/components/field/FieldButton";
import { ReportsTabs } from "@/components/field/ReportsTabs";
import { jobCode, technicianName, type Job } from "@/data/jobs";
import { REPORT_STATUS_LABELS, formatTime, type JobReport } from "@/data/store";
import { cn } from "@/lib/utils";
import { useTechnician } from "@/state/technician";

export const Route = createFileRoute("/supervisor/reports")({
  head: () => ({
    meta: [
      { title: "Reports — AdvantiQ" },
      { name: "description", content: "Job reports from technicians, waiting for review." },
    ],
  }),
  component: SupervisorReports,
});

type Row = { report: JobReport; job: Job };

function SupervisorReports() {
  const { reports, getJob } = useTechnician();
  const nav = useSupervisorNav();
  const rows: Row[] = reports.flatMap((report) => {
    const job = getJob(report.jobId);
    return job ? [{ report, job }] : [];
  });
  const latest = (a: Row, b: Row) =>
    (b.report.submittedAt ?? b.report.updatedAt).localeCompare(a.report.submittedAt ?? a.report.updatedAt);
  const toReview = rows.filter((row) => row.report.status === "submitted").sort(latest);
  const drafts = rows.filter((row) => row.report.status === "draft").sort(latest);
  const reviewed = rows.filter((row) => row.report.status === "reviewed").sort(latest);

  return (
    <AppShell title="Reports" subtitle="What technicians reported after their jobs" nav={{ items: nav }}>
      <ReportsTabs current="reports" />
      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border px-6 py-12 text-center">
          <ClipboardList className="size-10 text-muted-foreground" aria-hidden />
          <p className="text-lg font-bold">No reports yet</p>
          <p className="max-w-sm font-medium text-muted-foreground">
            Technicians write a report when they finish a job. It appears here for you to review.
          </p>
        </div>
      ) : (
        <>
          <Group title="To review" icon={AlertTriangle} rows={toReview} highlight empty="All caught up. No reports waiting." />
          <Group title="In progress" icon={FileClock} rows={drafts} />
          <Group title="Reviewed" icon={FileCheck2} rows={reviewed} />
        </>
      )}
    </AppShell>
  );
}

function Group({
  title,
  icon: Icon,
  rows,
  highlight,
  empty,
}: {
  title: string;
  icon: typeof AlertTriangle;
  rows: Row[];
  highlight?: boolean;
  empty?: string;
}) {
  if (rows.length === 0 && !empty) return null;
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        <Icon className={cn("size-4", highlight && rows.length > 0 && "text-change")} aria-hidden />
        {title}
        {rows.length > 0 && <span className="text-foreground">{rows.length}</span>}
      </h2>
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-4 font-medium text-muted-foreground">{empty}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {rows.map((row) => (
            <li key={row.report.id}>
              <ReportCard {...row} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ReportCard({ report, job }: Row) {
  const { markReportReviewed } = useTechnician();
  const [busy, setBusy] = useState(false);
  const waiting = report.status === "submitted";
  return (
    <article
      className={cn(
        "flex h-full flex-col gap-3 rounded-3xl border p-5",
        waiting ? "border-change-border bg-change-surface" : "border-border bg-card",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-sm font-bold tracking-wider text-muted-foreground">{jobCode(job)}</p>
          <h3 className="mt-1 font-display text-lg leading-tight">{job.project}</h3>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-3 py-1 text-sm font-bold",
            report.status === "reviewed"
              ? "bg-success text-success-foreground"
              : waiting
                ? "bg-change-fill text-foreground"
                : "border border-border bg-card text-muted-foreground",
          )}
        >
          {REPORT_STATUS_LABELS[report.status]}
        </span>
      </div>
      <p className="line-clamp-2 font-semibold">{report.notes || (report.nothingToReport ? "Nothing to report." : "No notes yet.")}</p>
      <ul className="flex flex-wrap gap-2 text-sm font-bold">
        {report.problems.length > 0 && (
          <li className="rounded-full border border-change-border bg-card px-3 py-1 text-change-foreground">
            {report.problems.length} {report.problems.length === 1 ? "problem" : "problems"}
          </li>
        )}
        {report.followUpNeeded && (
          <li className="rounded-full border border-change-border bg-card px-3 py-1 text-change-foreground">Follow-up needed</li>
        )}
        {report.photos.length > 0 && (
          <li className="rounded-full border border-border bg-card px-3 py-1 text-muted-foreground">
            {report.photos.length} {report.photos.length === 1 ? "photo" : "photos"}
          </li>
        )}
      </ul>
      <p className="text-sm font-medium text-muted-foreground">
        {technicianName(report.technicianId)} ·{" "}
        {report.submittedAt ? `submitted ${formatTime(report.submittedAt)}` : `last saved ${formatTime(report.updatedAt)}`}
      </p>
      <div className="mt-auto grid gap-2 pt-1 sm:grid-cols-2">
        <FieldButton asChild variant="tile" className="min-h-12 flex-row py-2 text-base">
          <Link to="/supervisor/job/$jobId" params={{ jobId: job.id }} search={{ tab: "report" }}>
            Open report <ChevronRight className="size-5" />
          </Link>
        </FieldButton>
        {waiting && (
          <FieldButton
            variant="success"
            className="min-h-12 text-base"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await markReportReviewed(report.id);
              } finally {
                setBusy(false);
              }
            }}
          >
            <CheckCircle2 className="size-5" />
            {busy ? "Saving…" : "Reviewed"}
          </FieldButton>
        )}
      </div>
    </article>
  );
}
