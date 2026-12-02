import { Link, createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Briefcase, Tags } from "lucide-react";
import { AppShell } from "@/components/field/AppShell";
import { ReportsTabs } from "@/components/field/ReportsTabs";
import { useSupervisorNav } from "@/components/field/AppNav";
import { JOB_CATEGORIES, jobCategoryLabel, jobCode } from "@/data/jobs";
import { problemInsights } from "@/data/problemInsights";
import { useTechnician } from "@/state/technician";

export const Route = createFileRoute("/supervisor/insights")({
  head: () => ({
    meta: [
      { title: "Problem insights — AdvantiQ" },
      { name: "description", content: "Patterns in problems reported on similar work." },
    ],
  }),
  component: SupervisorInsights,
});

function SupervisorInsights() {
  const { jobs, reports, getJob } = useTechnician();
  const nav = useSupervisorNav().map((item) => ({ ...item, active: item.key === "reports" }));
  const insights = problemInsights(jobs, reports);
  const affectedJobs = new Set(insights.flatMap((insight) => insight.affectedJobIds));
  const categories = JOB_CATEGORIES.map((category) => ({
    ...category,
    patterns: insights.filter((insight) => insight.jobCategory === category.value),
  })).filter((category) => category.patterns.length > 0);

  return (
    <AppShell
      title="Problem insights"
      subtitle="Problems from submitted reports, grouped by work category"
      nav={{ items: nav }}
      wide
    >
      <ReportsTabs current="insights" />
      <section aria-label="Summary" className="grid grid-cols-2 gap-3 sm:grid-cols-2">
        {[
          { label: "Jobs with problems", value: affectedJobs.size, icon: Briefcase },
          { label: "Problem patterns", value: insights.length, icon: Tags },
        ].map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-card"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-brand-ink">
              <Icon className="size-5" aria-hidden />
            </span>
            <span>
              <span className="block text-2xl font-bold leading-none tabular-nums">{value}</span>
              <span className="mt-1 block text-sm font-medium text-muted-foreground">{label}</span>
            </span>
          </div>
        ))}
      </section>

      <p className="rounded-2xl border border-border bg-card p-4 text-sm font-medium text-muted-foreground">
        Only submitted and reviewed reports are included. Jobs are counted once per problem, even
        when multiple technicians report the same issue.
      </p>

      {categories.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border px-6 py-12 text-center">
          <AlertTriangle className="size-10 text-muted-foreground" aria-hidden />
          <p className="text-lg font-bold">No problem history yet</p>
          <p className="max-w-sm font-medium text-muted-foreground">
            Problems from submitted reports will appear here once jobs have a work category.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {categories.map((category) => (
            <section key={category.value} aria-label={category.label} className="space-y-3">
              <h2 className="text-lg font-bold">{jobCategoryLabel(category.value)}</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {category.patterns.map((pattern) => (
                  <li
                    key={`${pattern.jobCategory}-${pattern.tag}`}
                    className="rounded-2xl border border-border bg-card p-4 shadow-card"
                  >
                    <h3 className="font-bold">{pattern.tag}</h3>
                    <p className="mt-1 text-sm font-medium text-muted-foreground">
                      Reported on {pattern.count} {pattern.count === 1 ? "job" : "jobs"}
                    </p>
                    {pattern.latestNote && (
                      <p className="mt-2 line-clamp-3 text-sm font-medium text-muted-foreground">
                        “{pattern.latestNote}”
                      </p>
                    )}
                    <ul className="mt-3 space-y-1">
                      {pattern.affectedJobIds.map((jobId) => {
                        const job = getJob(jobId);
                        return job ? (
                          <li key={job.id}>
                            <Link
                              to="/supervisor/job/$jobId"
                              params={{ jobId: job.id }}
                              search={{ tab: "report" }}
                              className="text-sm font-semibold text-brand-ink underline-offset-2 hover:underline"
                            >
                              {jobCode(job)} · {job.project}
                            </Link>
                          </li>
                        ) : null;
                      })}
                    </ul>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </AppShell>
  );
}
