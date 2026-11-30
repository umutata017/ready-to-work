import { Link } from "@tanstack/react-router";
import { CheckCircle2, Eye, Send, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { formatActivityTime } from "@/data/activity";
import {
  REPORT_PROBLEM_TAGS,
  canReportProblem,
  jobCode,
  jobProblems,
  technicianName,
  type Job,
  type SiteProblem,
} from "@/data/jobs";
import { cn } from "@/lib/utils";
import { useTechnician } from "@/state/technician";
import { FieldButton } from "./FieldButton";
import { SectionTitle } from "./JobSections";
import { TextArea } from "./inputs";

/**
 * Problems on site, reported during the job instead of only in the final report.
 * Technician: report one, and see whether the supervisor saw it.
 * Supervisor: the problems on this job, with "Seen" for new ones.
 */
export function ProblemsPanel({ job, role }: { job: Job; role: "technician" | "supervisor" }) {
  const { technicianId } = useTechnician();
  const problems = jobProblems(job);
  const canReport = role === "technician" && canReportProblem(job, technicianId);
  const [open, setOpen] = useState(false);
  if (problems.length === 0 && !canReport) return null;
  const unseen = problems.filter((problem) => !problem.seenAt).length;

  return (
    <section aria-label="Problems on site" className="space-y-3">
      <SectionTitle
        aside={
          unseen > 0 ? (
            <span className="rounded-full bg-cancel-surface px-2.5 py-1 text-xs font-semibold text-cancel-foreground ring-1 ring-inset ring-cancel-border">
              {unseen} new
            </span>
          ) : undefined
        }
      >
        Problems on site
      </SectionTitle>
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-card">
        {problems.length > 0 && (
          <ul className="space-y-2">
            {problems.map((problem) => (
              <ProblemRow key={problem.id} problem={problem} role={role} />
            ))}
          </ul>
        )}
        {canReport &&
          (open ? (
            <ProblemForm job={job} onDone={() => setOpen(false)} />
          ) : (
            <>
              {problems.length === 0 && (
                <p className="text-sm font-medium text-muted-foreground">
                  Something wrong on site?
                </p>
              )}
              <FieldButton variant="tile" className="min-h-tap flex-row text-base" onClick={() => setOpen(true)}>
                <TriangleAlert className="size-5 text-cancel-foreground" /> Report a problem
              </FieldButton>
            </>
          ))}
      </div>
    </section>
  );
}

function ProblemRow({ problem, role }: { problem: SiteProblem; role: "technician" | "supervisor" }) {
  const { markProblemSeen } = useTechnician();
  const [busy, setBusy] = useState(false);
  const isNew = !problem.seenAt;
  return (
    <li
      className={cn(
        "rounded-xl p-3 ring-1 ring-inset",
        isNew ? "bg-cancel-surface ring-cancel-border" : "bg-muted/50 ring-border",
      )}
    >
      <p className={cn("flex items-start gap-2 font-semibold", isNew && "text-cancel-foreground")}>
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        {problem.tag}
      </p>
      {problem.note && <p className="mt-1 text-sm font-medium">“{problem.note}”</p>}
      <p className="mt-1 text-xs font-medium text-muted-foreground">
        {formatActivityTime(problem.at)} · {technicianName(problem.by)}
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {isNew ? (
          <span className="text-xs font-semibold text-cancel-foreground">
            {role === "technician" ? "Sent · the supervisor has not seen it yet" : "New"}
          </span>
        ) : (
          <span className="flex items-center gap-1 text-xs font-semibold text-success">
            <CheckCircle2 className="size-3.5" aria-hidden /> Seen by the supervisor
            {problem.seenAt ? ` · ${formatActivityTime(problem.seenAt)}` : ""}
          </span>
        )}
        {isNew && role === "supervisor" && (
          <FieldButton
            variant="tile"
            className="min-h-10 w-auto flex-row px-3 text-sm"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await markProblemSeen(problem.id);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Eye className="size-4" /> {busy ? "Saving…" : "Mark as seen"}
          </FieldButton>
        )}
      </div>
    </li>
  );
}

function ProblemForm({ job, onDone }: { job: Job; onDone: () => void }) {
  const { reportProblem } = useTechnician();
  const [tag, setTag] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!tag) {
      setError("Choose what kind of problem it is.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await reportProblem(job.id, { tag, note });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The problem could not be sent. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold">What is the problem?</p>
      <div className="flex flex-wrap gap-2">
        {REPORT_PROBLEM_TAGS.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={tag === option}
            onClick={() => setTag(option)}
            className={cn(
              "min-h-10 rounded-full px-3.5 text-sm font-semibold ring-1 ring-inset",
              tag === option
                ? "bg-cancel-foreground text-white ring-cancel-foreground"
                : "bg-card text-foreground ring-border hover:bg-secondary",
            )}
          >
            {option}
          </button>
        ))}
      </div>
      <label className="block text-sm font-semibold">
        What happened? (optional)
        <TextArea
          className="mt-1 min-h-24"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="e.g. The lift battery is flat, waiting for a new one"
        />
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <FieldButton variant="danger" className="text-base" disabled={busy} onClick={() => void send()}>
          <Send className="size-5" /> {busy ? "Sending…" : "Send to supervisor"}
        </FieldButton>
        <FieldButton variant="tile" className="min-h-tap flex-row text-base" disabled={busy} onClick={onDone}>
          Cancel
        </FieldButton>
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-cancel-foreground">
          {error}
        </p>
      )}
    </div>
  );
}

/** Supervisor overview: new problems across all jobs, newest first. */
export function OpenProblemsList({ items }: { items: { job: Job; problem: SiteProblem }[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-label="New problems from site" className="space-y-3">
      <SectionTitle
        aside={
          <span className="rounded-full bg-cancel-surface px-2.5 py-1 text-xs font-semibold text-cancel-foreground ring-1 ring-inset ring-cancel-border">
            {items.length} new
          </span>
        }
      >
        Problems from site
      </SectionTitle>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map(({ job, problem }) => (
          <li key={problem.id} className="space-y-2">
            <Link
              to="/supervisor/job/$jobId"
              params={{ jobId: job.id }}
              className="block rounded-xl text-sm font-semibold text-brand-ink hover:underline"
            >
              {jobCode(job)} · {job.project}
            </Link>
            <ul>
              <ProblemRow problem={problem} role="supervisor" />
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
