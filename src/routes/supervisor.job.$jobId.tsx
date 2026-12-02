import { Link, createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  FolderOpen,
  History,
  LayoutList,
  Package,
  Pencil,
} from "lucide-react";
import { useState } from "react";
import { ActivityFeed } from "@/components/field/ActivityFeed";
import type { NavItem } from "@/components/field/AppNav";
import { ActionBarContent, AppShell } from "@/components/field/AppShell";
import { CancelNotice } from "@/components/field/CancelNotice";
import { FieldButton } from "@/components/field/FieldButton";
import { DocumentsPanel } from "@/components/field/DocumentsPanel";
import { StatusBadge } from "@/components/field/JobCard";
import {
  JobInfoCard,
  JobProgress,
  RequiredItems,
  SectionTitle,
  TaskList,
  UpdateChanges,
  parseJobTab,
  type JobTab,
} from "@/components/field/JobSections";
import { PartsPanel } from "@/components/field/PartsPanel";
import { PhotosPanel } from "@/components/field/PhotosPanel";
import { ProblemsPanel } from "@/components/field/ProblemsPanel";
import { ExtraWorkPanel } from "@/components/field/ExtraWorkPanel";
import { RemoveJobPanel } from "@/components/field/RemoveJobPanel";
import { ReadinessBadge, WorkspacePanel } from "@/components/field/WorkspacePanel";
import { TeamPanel } from "@/components/field/TeamPanel";
import { jobReadiness } from "@/data/readiness";
import { crewNames, extraDaysLabel, jobCode, openPartOrders, technicianName, type Job } from "@/data/jobs";
import { REPORT_STATUS_LABELS, displayStatus, latestReports, teamReportStatus, formatTime, openEntries, type JobReport } from "@/data/store";
import { cn } from "@/lib/utils";
import { useTechnician } from "@/state/technician";

export const Route = createFileRoute("/supervisor/job/$jobId")({
  validateSearch: parseJobTab,
  head: ({ params }) => ({
    meta: [
      { title: `Job ${params.jobId} — AdvantiQ` },
      { name: "description", content: "Job details, requirements, parts, files and report." },
      { property: "og:title", content: `Job ${params.jobId} — AdvantiQ` },
      { property: "og:description", content: "Job details, requirements, parts, files and report." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SupervisorJob,
});

function SupervisorJob() {
  const { jobId } = Route.useParams();
  const { tab = "details" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { getJob, jobReports, hydrated } = useTechnician();
  const job = getJob(jobId);
  if (!job && !hydrated) return <AppShell title="Loading job…" wide />;
  if (!job) throw notFound();

  // One report per technician; the action bar offers the first one waiting for review.
  const reports = jobReports(job.id);
  const report = reports.find((r) => r.status === "submitted") ?? reports[0];
  const toReview = reports.filter((r) => r.status === "submitted").length;
  const select = (next: JobTab) =>
    void navigate({ search: next === "details" ? {} : { tab: next }, replace: true });
  const items: NavItem[] = [
    { key: "details", label: "Details", icon: LayoutList, active: tab === "details", onSelect: () => select("details") },
    { key: "parts", label: "Parts", icon: Package, active: tab === "parts", onSelect: () => select("parts"), badge: (job.parts ?? []).filter((order) => order.status === "requested").length, badgeTone: "attention" },
    { key: "files", label: "Files", icon: FolderOpen, active: tab === "files", onSelect: () => select("files"), badge: (job.files ?? []).length, badgeTone: "neutral" },
    { key: "report", label: "Report", icon: ClipboardList, active: tab === "report", onSelect: () => select("report"), badge: toReview, badgeTone: "attention" },
    { key: "history", label: "History", icon: History, active: tab === "history", onSelect: () => select("history") },
  ];

  return (
    <AppShell
      title={job.project}
      eyebrow={jobCode(job)}
      nav={{ items, back: { label: "Jobs", to: "/supervisor" } }}
      // The bottom button belongs to Details; reviewing a report can also be done where it is read.
      action={
        tab === "details" || (tab === "report" && report?.status === "submitted") ? (
          <SupervisorAction job={job} report={report} />
        ) : undefined
      }
    >
      {job.cancellation && <CancelNotice cancellation={job.cancellation} />}
      {tab === "details" && <DetailsTab job={job} reports={reports} onShowHistory={() => select("history")} />}
      {tab === "parts" && <PartsPanel job={job} role="supervisor" />}
      {tab === "files" && (
        <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
          <DocumentsPanel job={job} role="supervisor" />
          <PhotosPanel job={job} role="supervisor" />
        </div>
      )}
      {tab === "report" && (
        <div className="max-w-3xl">
          <div className="space-y-8">
            {job.technicianIds.map((id) => (
              <TechnicianReports key={id} job={job} technicianId={id} reports={reports.filter((r) => r.technicianId === id)} />
            ))}
          </div>
        </div>
      )}
      {tab === "history" && (
        <div className="max-w-3xl">
          <ActivityFeed job={job} report={reports} title="Job history" />
        </div>
      )}
    </AppShell>
  );
}

/** Two columns on laptops: the job on the left, progress and activity on the right. */
function DetailsTab({ job, reports, onShowHistory }: { job: Job; reports: JobReport[]; onShowHistory: () => void }) {
  const reportStatus = teamReportStatus(reports);
  const { openUpdate } = useTechnician();
  const updates = job.cancellation ? [] : openEntries(job);
  const changed = new Set(updates.map((entry) => entry.taskId));
  const openOrders = openPartOrders(job).length;
  const readiness = jobReadiness(job, { hasOpenUpdate: Boolean(openUpdate(job)) });
  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start lg:gap-6">
      <div className="contents lg:flex lg:flex-col lg:gap-6">
        <div className="order-1">
          <JobInfoCard job={job} />
        </div>
        <section aria-label="Assignment" className="order-2 rounded-2xl border border-border bg-card shadow-card">
          <dl className="grid grid-cols-2 divide-border sm:grid-cols-4 sm:divide-x">
            {[
              [job.technicianIds.length > 1 ? "Technicians" : "Technician", crewNames(job)],
              ["Job type", job.jobType],
              ["Parts", openOrders ? `${openOrders} open` : "None open"],
              [job.technicianIds.length > 1 ? "Reports" : "Report", job.technicianIds.length > 1 ? `${latestReports(reports).filter((r) => r.status !== "draft").length} of ${job.technicianIds.length} in` : reportStatus ? REPORT_STATUS_LABELS[reportStatus] : "Not started"],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0 px-5 py-4">
                <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 truncate font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
            <span className="text-sm font-medium text-muted-foreground">Status</span>
            <StatusBadge status={displayStatus(job, Boolean(openUpdate(job)))} />
          </div>
          {readiness && (
            <div className="border-t border-border px-5 py-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-muted-foreground">Ready to go ahead?</span>
                <ReadinessBadge level={readiness.level} />
              </div>
              {readiness.reasons.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm font-medium">
                  {readiness.reasons.map((reason) => (
                    <li key={reason.text} className={reason.level === "no-go" ? "text-cancel-foreground" : "text-change-foreground"}>
                      • {reason.text}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
        <div className="order-2 empty:hidden">
          <ExtraWorkPanel job={job} role="supervisor" />
        </div>
        <div className="order-2 empty:hidden">
          <ProblemsPanel job={job} role="supervisor" />
        </div>
        <div className="order-2">
          <WorkspacePanel job={job} />
        </div>
        {updates.length > 0 && (
          <section className="order-4 rounded-2xl border border-change-border bg-change-surface p-5 shadow-card">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-5 text-change" aria-hidden />
              <h2 className="text-base font-semibold">Update not seen by the technician yet</h2>
            </div>
            <UpdateChanges entries={updates} seen={false} />
          </section>
        )}
        <div className="order-4 empty:hidden">
          <TeamPanel job={job} reports={reports} />
        </div>
        <div className="order-5">
          <TaskList job={job} changed={changed} />
        </div>
        <div className="order-6">
          <RequiredItems job={job} showWorkspace={false} />
        </div>
        {!job.cancellation && (
          <section className="order-8 space-y-3 border-t border-border pt-5">
            <SectionTitle>Danger zone</SectionTitle>
            <RemoveJobPanel jobId={job.id} />
          </section>
        )}
      </div>
      <div className="contents lg:sticky lg:top-6 lg:flex lg:flex-col lg:gap-6">
        {!job.cancellation && (
          <div className="order-3">
            <JobProgress job={job} reportStatus={job.technicianIds.length > 1 ? (job.status === "done" ? "submitted" : undefined) : reportStatus} linkSteps={false} />
          </div>
        )}
        <div className="order-7">
          <ActivityFeed
            job={job}
            report={reports}
            limit={5}
            title="Recent activity"
            footer={
              <button
                type="button"
                onClick={onShowHistory}
                className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-brand-ink hover:underline"
              >
                View full history <ChevronRight className="size-4" aria-hidden />
              </button>
            }
          />
        </div>
      </div>
    </div>
  );
}

/** All report parts of one technician, latest first (part 2 = back for extra work). */
function TechnicianReports({ job, technicianId, reports }: { job: Job; technicianId: string; reports: JobReport[] }) {
  if (reports.length <= 1) return <ReportTab job={job} technicianId={technicianId} report={reports[0]} />;
  return (
    <div className="space-y-6">
      {[...reports]
        .sort((a, b) => b.part - a.part)
        .map((report) => (
          <ReportTab key={report.id} job={job} technicianId={technicianId} report={report} part={report.part} />
        ))}
    </div>
  );
}

function ReportTab({
  job,
  technicianId,
  report,
  part,
}: {
  job: Job;
  technicianId: string;
  report: JobReport | undefined;
  part?: number | undefined;
}) {
  return (
    <section className="space-y-3">
      <SectionTitle
        aside={
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-semibold",
              !report
                ? "bg-muted text-muted-foreground"
                : report.status === "reviewed"
                  ? "bg-card text-success ring-1 ring-inset ring-success"
                  : report.status === "submitted"
                    ? "bg-change-soft text-change-foreground ring-1 ring-inset ring-change-border"
                    : "bg-card text-muted-foreground ring-1 ring-inset ring-border",
            )}
          >
            {report ? REPORT_STATUS_LABELS[report.status] : "No report"}
          </span>
        }
      >
        {job.technicianIds.length > 1 ? `Report · ${technicianName(technicianId)}` : `Report · ${jobCode(job)}`}
        {part ? ` · part ${part}${part > 1 ? " (extra work)" : ""}` : ""}
      </SectionTitle>
      {!report && (
        <p className="rounded-2xl border border-dashed border-border p-4 font-medium text-muted-foreground">
          No report started yet by {technicianName(technicianId)}.
        </p>
      )}
      {report && (
        <div className="divide-y divide-border rounded-2xl border border-border bg-card shadow-card">
          <div className="p-5">
            <p className="text-xs font-medium text-muted-foreground">What was done</p>
            <p className="mt-1 whitespace-pre-wrap font-medium">{report.notes || "Nothing recorded."}</p>
            {report.nothingToReport && <p className="mt-2 text-sm font-semibold text-success">Nothing to report</p>}
          </div>
          {report.problems.length > 0 && (
            <div className="p-5">
              <p className="text-xs font-medium text-muted-foreground">Problems found</p>
              <ul className="mt-2 space-y-1.5">
                {report.problems.map((problem) => (
                  <li key={problem.tag} className="flex gap-2 text-sm">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-change" aria-hidden />
                    <span>
                      <span className="font-semibold">{problem.tag}</span>
                      {problem.note && <span className="text-muted-foreground"> — {problem.note}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {report.materials.length > 0 && (
            <div className="p-5">
              <p className="text-xs font-medium text-muted-foreground">Materials</p>
              <ul className="mt-2 space-y-1.5">
                {report.materials.map((material) => (
                  <li key={`${material.name}-${material.isExtra}`} className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium">{material.name}</span>
                    <span className={material.used ? "font-semibold text-success" : "text-muted-foreground"}>
                      {material.used ? "Used" : "Not used"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {report.photos.length > 0 && (
            <div className="p-5">
              <p className="text-xs font-medium text-muted-foreground">Photos added to the report</p>
              <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {report.photos.map((photo) => (
                  <img key={photo.id} src={photo.url} alt="Report attachment" className="aspect-square rounded-lg object-cover" />
                ))}
              </div>
            </div>
          )}
          {report.followUpNeeded && (
            <div className="bg-change-surface p-5">
              <p className="text-xs font-semibold text-change-foreground">Extra work needed</p>
              <p className="mt-1 whitespace-pre-wrap font-medium">{report.followUpText || "No details given"}</p>
              <p className="mt-1 text-sm font-medium text-change-foreground">
                {extraDaysLabel(report.followUpDays)}
                {report.followUpNeeds && ` · Who should come: ${report.followUpNeeds}`}
              </p>
            </div>
          )}
          <div className="flex flex-wrap gap-x-6 gap-y-1 p-5 text-sm text-muted-foreground">
            {(report.startedAt || report.endedAt) && (
              <span>
                Time on site: <span className="font-semibold text-foreground">{report.startedAt || "—"} – {report.endedAt || "—"}</span>
              </span>
            )}
            <span>{report.submittedAt ? `Submitted ${formatTime(report.submittedAt)}` : "Draft, not submitted yet"}</span>
            {report.reviewedAt && <span>Reviewed {formatTime(report.reviewedAt)}</span>}
          </div>
        </div>
      )}
      {(job.files ?? []).some((file) => file.kind === "photo") && (
        <p className="text-sm font-medium text-muted-foreground">Site photos for this job are under Files.</p>
      )}
    </section>
  );
}

/** Action bar: review a submitted report first, otherwise edit the job. */
function SupervisorAction({ job, report }: { job: Job; report: JobReport | undefined }) {
  const { markReportReviewed } = useTechnician();
  const [busy, setBusy] = useState(false);
  if (report?.status === "submitted") {
    return (
      <ActionBarContent hint={`${technicianName(report.technicianId)} submitted the report`}>
        <FieldButton
          variant="success"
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
          {busy ? "Saving…" : "Mark report as reviewed"}
        </FieldButton>
      </ActionBarContent>
    );
  }
  if (job.cancellation) return null;
  return (
    <ActionBarContent hint="Change the plan, tasks or technician. The technician is notified.">
      <FieldButton asChild>
        <Link to="/supervisor/job/$jobId/edit" params={{ jobId: job.id }}>
          <Pencil className="size-5" />
          Edit job
        </Link>
      </FieldButton>
    </ActionBarContent>
  );
}
