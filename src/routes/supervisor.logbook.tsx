import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { BookOpenText, Briefcase, CheckCircle2, FileText, TriangleAlert } from "lucide-react";
import { ActivityRow } from "@/components/field/ActivityFeed";
import { useSupervisorNav } from "@/components/field/AppNav";
import { AppShell } from "@/components/field/AppShell";
import { ReportsTabs } from "@/components/field/ReportsTabs";
import { jobCode, technicians } from "@/data/jobs";
import {
  LOG_FILTER_LABELS,
  groupByDay,
  technicianLog,
  technicianSummary,
  type LogFilter,
} from "@/data/logbook";
import { formatLongDay, relativeDayLabel } from "@/data/planning";
import { cn } from "@/lib/utils";
import { useTechnician } from "@/state/technician";

type LogSearch = { tech?: string; show?: LogFilter | undefined };

export const Route = createFileRoute("/supervisor/logbook")({
  validateSearch: (search: Record<string, unknown>): LogSearch => ({
    ...(typeof search.tech === "string" && technicians.some((t) => t.id === search.tech) ? { tech: search.tech } : {}),
    ...(typeof search.show === "string" && search.show in LOG_FILTER_LABELS && search.show !== "all"
      ? { show: search.show as LogFilter }
      : {}),
  }),
  head: () => ({
    meta: [
      { title: "Logbook — AdvantiQ" },
      { name: "description", content: "Everything a technician did and wrote, across all jobs." },
    ],
  }),
  component: SupervisorLogbook,
});

function SupervisorLogbook() {
  const { tech = technicians[0]!.id, show = "all" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { jobs, reports, jobReports, hydrated } = useTechnician();
  // This screen lives under the Reports tab.
  const nav = useSupervisorNav().map((item) => ({ ...item, active: item.key === "reports" }));
  const entries = technicianLog(jobs, jobReports, tech, show);
  const summary = technicianSummary(jobs, reports, tech);
  const now = new Date();
  const go = (next: LogSearch) => void navigate({ search: (current) => ({ ...current, ...next }), replace: true });

  return (
    <AppShell title="Logbook" subtitle="Everything a technician did and wrote, across all jobs" nav={{ items: nav }}>
      <ReportsTabs current="logbook" />

      <section aria-label="Technician" className="flex flex-wrap gap-2">
        {technicians.map((technician) => (
          <button
            key={technician.id}
            type="button"
            aria-pressed={technician.id === tech}
            onClick={() => go({ tech: technician.id })}
            className={cn(
              "min-h-tap rounded-2xl px-4 text-sm font-semibold ring-1 ring-inset transition",
              technician.id === tech
                ? "bg-brand-ink text-white ring-brand-ink"
                : "bg-card text-foreground ring-border hover:bg-secondary",
            )}
          >
            {technician.name}
          </button>
        ))}
      </section>

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Open jobs", value: summary.open, icon: Briefcase },
          { label: "Jobs done", value: summary.done, icon: CheckCircle2 },
          { label: "Problems reported", value: summary.problems, icon: TriangleAlert },
          { label: "Reports sent", value: summary.reports, icon: FileText },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-card">
            <span className="grid size-9 place-items-center rounded-lg bg-accent text-brand-ink">
              <Icon className="size-[1.125rem]" aria-hidden />
            </span>
            <span>
              <span className="block text-[1.75rem] font-bold leading-none tabular-nums">{value}</span>
              <span className="mt-1.5 block text-sm font-medium text-muted-foreground">{label}</span>
            </span>
          </div>
        ))}
      </section>

      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        {(Object.keys(LOG_FILTER_LABELS) as LogFilter[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={show === key}
            onClick={() => go({ show: key === "all" ? undefined : key })}
            className={cn(
              "min-h-10 rounded-full px-3.5 text-sm font-semibold ring-1 ring-inset",
              show === key ? "bg-foreground text-background ring-foreground" : "bg-card text-foreground ring-border hover:bg-secondary",
            )}
          >
            {LOG_FILTER_LABELS[key]}
          </button>
        ))}
      </div>

      {hydrated && entries.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border px-6 py-12 text-center">
          <BookOpenText className="size-10 text-muted-foreground" aria-hidden />
          <p className="text-lg font-bold">Nothing logged yet</p>
          <p className="max-w-sm font-medium text-muted-foreground">
            Work steps, problems and reports from this technician show up here.
          </p>
        </div>
      ) : (
        <div className="max-w-3xl space-y-6">
          {groupByDay(entries).map((group) => {
            const day = new Date(`${group.day}T12:00`);
            const label = relativeDayLabel(day, now);
            return (
              <section key={group.day} aria-label={formatLongDay(day)} className="space-y-3">
                <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  {label === "Today" || label === "Yesterday" ? `${label} · ${formatLongDay(day)}` : formatLongDay(day)}
                </h2>
                <ol className="rounded-2xl border border-border bg-card p-5 shadow-card">
                  {group.entries.map(({ item, job }, index) => (
                    <ActivityRow
                      key={`${job.id}-${item.id}`}
                      item={item}
                      last={index === group.entries.length - 1}
                      job={
                        <Link
                          to="/supervisor/job/$jobId"
                          params={{ jobId: job.id }}
                          className="text-xs font-semibold text-brand-ink hover:underline"
                        >
                          {jobCode(job)} · {job.project}
                        </Link>
                      }
                    />
                  ))}
                </ol>
              </section>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
