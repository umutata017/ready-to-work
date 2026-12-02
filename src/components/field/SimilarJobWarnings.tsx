import { AlertTriangle } from "lucide-react";
import { jobCategoryLabel, type Job } from "@/data/jobs";
import { similarJobProblems } from "@/data/problemInsights";
import type { JobReport } from "@/data/store";

export function SimilarJobWarnings({
  job,
  jobs,
  reports,
}: {
  job: Job;
  jobs: Job[];
  reports: JobReport[];
}) {
  const patterns = similarJobProblems(job, jobs, reports);
  if (patterns.length === 0) return null;

  return (
    <section
      aria-label="Problems reported on similar jobs"
      className="rounded-2xl border border-change-border bg-change-surface p-4"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-change" aria-hidden />
        <div className="min-w-0">
          <h2 className="font-bold">From similar jobs</h2>
          <p className="text-sm font-medium text-muted-foreground">
            Earlier {jobCategoryLabel(job.jobCategory).toLowerCase()} reports mention:
          </p>
        </div>
      </div>
      <ul className="mt-3 space-y-2 pl-8">
        {patterns.map((pattern) => (
          <li key={`${pattern.jobCategory}-${pattern.tag}`} className="text-sm">
            <span className="font-bold">{pattern.tag}</span>
            <span className="font-medium text-muted-foreground">
              {" "}
              · reported on {pattern.count} previous {pattern.count === 1 ? "job" : "jobs"}
            </span>
            {pattern.latestNote && (
              <p className="mt-0.5 line-clamp-2 font-medium text-muted-foreground">
                “{pattern.latestNote}”
              </p>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 pl-8 text-xs font-medium text-muted-foreground">
        Reminder only; this does not block the ready check.
      </p>
    </section>
  );
}
