import { Link, createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FolderOpen,
  History,
  LayoutList,
  Mic,
  Package,
  Play,
} from "lucide-react";
import { useState } from "react";
import { ActivityFeed } from "@/components/field/ActivityFeed";
import type { NavItem } from "@/components/field/AppNav";
import { ActionBarContent, AppShell } from "@/components/field/AppShell";
import { CancelNotice } from "@/components/field/CancelNotice";
import { FieldButton } from "@/components/field/FieldButton";
import { DocumentsPanel } from "@/components/field/DocumentsPanel";
import {
  JobInfoCard,
  JobProgress,
  RequiredItems,
  TaskList,
  UpdateChanges,
  parseJobTab,
  type JobTab,
} from "@/components/field/JobSections";
import { PartsPanel } from "@/components/field/PartsPanel";
import { PhotosPanel } from "@/components/field/PhotosPanel";
import { ProblemsPanel } from "@/components/field/ProblemsPanel";
import { ExtraWorkPanel } from "@/components/field/ExtraWorkPanel";
import { DontTravelNotice } from "@/components/field/WorkspacePanel";
import { TeamPanel } from "@/components/field/TeamPanel";
import { canTickTasks, jobCode, openPartOrders, type Job } from "@/data/jobs";
import { nextStep } from "@/data/progress";
import { openEntries, type JobReport } from "@/data/store";
import { useTechnician } from "@/state/technician";

export const Route = createFileRoute("/job/$jobId")({
  validateSearch: parseJobTab,
  head: ({ params }) => ({
    meta: [
      { title: `Job ${params.jobId} — AdvantiQ` },
      { name: "description", content: "Job details, tasks and latest changes for the on-site technician." },
      { property: "og:title", content: `Job ${params.jobId} — AdvantiQ` },
      { property: "og:description", content: "Job details, tasks and latest changes for the on-site technician." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: JobDetail,
});

function JobDetail() {
  const { jobId } = Route.useParams();
  const { tab = "details" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { getJob, getReport, jobReports, hydrated } = useTechnician();
  const job = getJob(jobId);
  if (!job && !hydrated) return <AppShell title="Loading job…" />;
  if (!job) throw notFound();

  const open = job.cancellation ? [] : openEntries(job);
  // My own report (team jobs: each technician writes one), and the whole team's.
  const report = getReport(job.id);
  const reports = jobReports(job.id);
  const select = (next: JobTab) =>
    void navigate({ search: next === "details" ? {} : { tab: next }, replace: true });

  const items: NavItem[] = [
    { key: "details", label: "Details", icon: LayoutList, active: tab === "details", onSelect: () => select("details"), badge: open.length ? 1 : 0, badgeTone: "attention" },
    { key: "parts", label: "Parts", icon: Package, active: tab === "parts", onSelect: () => select("parts"), badge: openPartOrders(job).length, badgeTone: "neutral" },
    { key: "files", label: "Files", icon: FolderOpen, active: tab === "files", onSelect: () => select("files"), badge: (job.files ?? []).length, badgeTone: "neutral" },
    { key: "history", label: "History", icon: History, active: tab === "history" || tab === "report", onSelect: () => select("history") },
  ];

  return (
    <AppShell
      title={job.project}
      eyebrow={jobCode(job)}
      nav={{ items, back: { label: "Jobs", to: "/" } }}
      // The next-step button (ready check, mark as seen, start work, report…) belongs to the Details tab only.
      action={tab === "details" ? <NextStepBar job={job} hasOpenUpdate={open.length > 0} reportStatus={report?.status} /> : undefined}
    >
      {job.cancellation && <CancelNotice cancellation={job.cancellation} />}

      {tab === "details" && <DetailsTab job={job} report={report} reports={reports} onShowHistory={() => select("history")} />}
      {tab === "parts" && <PartsPanel job={job} role="technician" />}
      {tab === "files" && (
        <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
          <DocumentsPanel job={job} role="technician" />
          <PhotosPanel job={job} role="technician" />
        </div>
      )}
      {(tab === "history" || tab === "report") && (
        <div className="max-w-3xl">
          <ActivityFeed job={job} report={reports} title="Job history" />
        </div>
      )}
    </AppShell>
  );
}

/**
 * Two columns on laptops (details left, progress + activity right); one column on phones,
 * in the order a technician reads it: info, progress, update, tasks, items, activity.
 * `contents` lets each column's children join the single phone column with their own `order`.
 */
function DetailsTab({
  job,
  report,
  reports,
  onShowHistory,
}: {
  job: Job;
  report: JobReport | undefined;
  reports: JobReport[];
  onShowHistory: () => void;
}) {
  const { technicianId } = useTechnician();
  const open = job.cancellation ? [] : openEntries(job);
  const changed = new Set(open.map((entry) => entry.taskId));
  // An answer from the site already shows as the "Don't travel" notice at the top, so it is not repeated here.
  const supervisorUpdates = open.filter((entry) => entry.actor !== "site");
  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start lg:gap-6">
      <div className="contents lg:flex lg:flex-col lg:gap-6">
        <div className="order-1 space-y-5 lg:space-y-6">
          <DontTravelNotice job={job} />
          <JobInfoCard job={job} showContact />
        </div>
        {supervisorUpdates.length > 0 && (
          <section className="order-3 rounded-2xl border border-change-border bg-change-surface p-5 shadow-card" aria-live="polite">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-5 text-change" aria-hidden />
              <h2 className="text-base font-semibold">New update from the supervisor</h2>
            </div>
            <UpdateChanges entries={supervisorUpdates} seen={false} />
            <p className="mt-4 text-sm font-medium text-change-foreground">
              Read the change, then confirm it with “Mark update as seen”.
            </p>
          </section>
        )}
        <div className="order-3 empty:hidden">
          <TeamPanel job={job} reports={reports} me={technicianId} />
        </div>
        <div className="order-4">
          <TaskList job={job} changed={changed} canTick={canTickTasks(job, technicianId)} />
        </div>
        <div className="order-5">
          <RequiredItems job={job} />
        </div>
      </div>
      <div className="contents lg:sticky lg:top-6 lg:flex lg:flex-col lg:gap-6">
        {!job.cancellation && (
          <div className="order-2">
            <JobProgress job={job} reportStatus={report?.status} linkSteps />
          </div>
        )}
        <div className="order-2 empty:hidden">
          <ProblemsPanel job={job} role="technician" />
        </div>
        <div className="order-2 empty:hidden">
          <ExtraWorkPanel job={job} role="technician" />
        </div>
        <div className="order-6">
          <ActivityFeed
            job={job}
            report={reports}
            limit={4}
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

/** The action bar: the one thing to do next on this job, with a short explanation. */
function NextStepBar({
  job,
  hasOpenUpdate,
  reportStatus,
}: {
  job: Job;
  hasOpenUpdate: boolean;
  reportStatus?: JobReport["status"] | undefined;
}) {
  const { markUpdateSeen, startJob } = useTechnician();
  const [busy, setBusy] = useState(false);
  const step = nextStep(job, { hasOpenUpdate, reportStatus });
  if (step.kind === "none") return null;

  let button;
  if (step.kind === "confirm-update") {
    button = (
      <FieldButton
        variant="change"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await markUpdateSeen(job.id);
          } finally {
            setBusy(false);
          }
        }}
      >
        <CheckCircle2 className="size-5" />
        {busy ? "Saving…" : step.label}
      </FieldButton>
    );
  } else if (step.kind === "start-work") {
    button = (
      <FieldButton
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await startJob(job.id);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Play className="size-5" />
        {busy ? "Starting…" : step.label}
      </FieldButton>
    );
  } else if (step.kind === "ready-check") {
    button = (
      <FieldButton asChild>
        <Link to="/job/$jobId/ready-check" params={{ jobId: job.id }}>
          <ClipboardCheck className="size-5" />
          {step.label}
        </Link>
      </FieldButton>
    );
  } else {
    button = (
      <FieldButton asChild variant={step.kind === "view-report" ? "tile" : "primary"} className="min-h-tap flex-row text-base">
        <Link to="/job/$jobId/report" params={{ jobId: job.id }}>
          {step.kind === "view-report" ? <FileText className="size-5" /> : <Mic className="size-5" />}
          {step.label}
        </Link>
      </FieldButton>
    );
  }
  return <ActionBarContent hint={step.hint}>{button}</ActionBarContent>;
}
