import { Link } from "@tanstack/react-router";
import { BellRing, ChevronRight } from "lucide-react";
import { jobCode, type Job } from "@/data/jobs";

/** Home-screen banner shown when the selected technician has a job with an unseen update. */
export function UpdateBanner({ job }: { job: Job }) {
  return (
    <Link
      to="/job/$jobId"
      params={{ jobId: job.id }}
      className="group relative flex items-center gap-3 overflow-hidden rounded-2xl border border-change-border bg-change-surface py-3 pl-4 pr-3 text-foreground shadow-card transition hover:shadow-raised focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/30"
      aria-live="polite"
    >
      <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-change" />
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-change-fill text-change-foreground">
        <BellRing className="size-[1.125rem]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold uppercase tracking-[0.08em] text-change-foreground">
          Job updated · {jobCode(job)}
        </span>
        <span className="mt-0.5 block truncate font-semibold">{job.project}</span>
        <span className="hidden text-sm font-medium text-muted-foreground sm:block">Open the job to see what changed</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-change-foreground transition group-hover:translate-x-0.5" />
    </Link>
  );
}
