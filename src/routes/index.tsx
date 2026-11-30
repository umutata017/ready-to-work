import { createFileRoute } from "@tanstack/react-router";
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Inbox,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { useTechnicianNav } from "@/components/field/AppNav";
import { AppShell } from "@/components/field/AppShell";
import { FieldButton } from "@/components/field/FieldButton";
import { FieldSelect, TextInput } from "@/components/field/inputs";
import { JobCard } from "@/components/field/JobCard";
import { JobTable, JobViewToggle, useJobView } from "@/components/field/JobTable";
import { UpdateBanner } from "@/components/field/UpdateBanner";
import { JOB_TYPES, isAssigned, type Job } from "@/data/jobs";
import { coversDay, formatLongDay, groupJobsForList, upcomingClashes } from "@/data/planning";
import { ClashNotice } from "@/components/field/ClashNotice";
import { JOB_SORT_LABELS, displayStatus, filterTechnicianJobs, type DisplayStatus, type JobSort } from "@/data/store";
import { useTechnician } from "@/state/technician";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Today — AdvantiQ" },
      { name: "description", content: "Today's jobs and updates for the on-site technician." },
      { property: "og:title", content: "Today — AdvantiQ" },
      { property: "og:description", content: "Today's jobs and updates for the on-site technician." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TodayScreen,
});

function TodayScreen() {
  const { technicianId, jobs, openUpdate, jobReports, hydrated } = useTechnician();
  const nav = useTechnicianNav();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<DisplayStatus | "all">("all");
  const [jobType, setJobType] = useState("all");
  const [sort, setSort] = useState<JobSort>("default");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [view, setView] = useJobView();
  const now = new Date();
  const myJobs = jobs.filter((j) => isAssigned(j, technicianId));
  const updatedJob = myJobs.find((j) => !j.cancellation && openUpdate(j));
  const filteredJobs = filterTechnicianJobs(myJobs, (job) => Boolean(openUpdate(job)), {
    search,
    status,
    jobType,
    sort,
  });
  const filtersActive = Boolean(search || status !== "all" || jobType !== "all" || sort !== "default");
  const activeFilterCount = [status !== "all", jobType !== "all", sort !== "default"].filter(Boolean).length;
  const groups = groupJobsForList(filteredJobs, now);
  // Planned for today, including jobs already under way.
  const todayCount = myJobs.filter((j) => !j.cancellation && j.status !== "done" && j.schedule && coversDay(j.schedule, now)).length;

  function resetFilters() {
    setSearch("");
    setStatus("all");
    setJobType("all");
    setSort("default");
  }

  const card = (job: Job) => (
    <JobCard
      key={job.id}
      job={job}
      status={displayStatus(job, Boolean(openUpdate(job)))}
      report={jobReports(job.id)}
    />
  );

  const list = (jobs: Job[]) =>
    view === "table" ? (
      <JobTable jobs={jobs} statusOf={(job) => displayStatus(job, Boolean(openUpdate(job)))} detailPath="/job/$jobId" />
    ) : (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{jobs.map(card)}</div>
    );

  return (
    <AppShell
      title="Today"
      subtitle={`${formatLongDay(now)} · ${todayCount === 0 ? "no jobs today" : `${todayCount} ${todayCount === 1 ? "job" : "jobs"} today`}`}
      nav={{ items: nav }}
    >
      {updatedJob ? (
        <UpdateBanner job={updatedJob} />
      ) : (
        hydrated && (
          <p className="flex items-center gap-2 rounded-2xl border border-border bg-card shadow-card px-4 py-3 text-sm font-semibold text-foreground">
            <CheckCircle2 className="size-5 text-success" /> No new updates
          </p>
        )
      )}

      <ClashNotice pairs={upcomingClashes(myJobs, now)} role="technician" />

      <section className="space-y-2" aria-label="Filter jobs">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
            <TextInput
              className="pl-12"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search, e.g. J26-0042"
              aria-label="Search jobs"
              type="search"
            />
          </div>
          <FieldButton
            type="button"
            variant="tile"
            className="min-h-tap w-auto shrink-0 flex-row rounded-2xl px-3 text-sm"
            aria-expanded={filtersOpen}
            aria-controls="job-filters"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <SlidersHorizontal className="size-5" aria-hidden />
            <span className="sr-only sm:not-sr-only">Filters</span>
            {activeFilterCount > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-primary text-xs">{activeFilterCount}</span>
            )}
          </FieldButton>
          <JobViewToggle view={view} onChange={setView} />
        </div>
        {filtersOpen && (
          <div id="job-filters" className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3">
            <label>
              <span className="sr-only">Status</span>
              <FieldSelect aria-label="Status" value={status} onChange={(event) => setStatus(event.target.value as DisplayStatus | "all")}>
                <option value="all">All statuses</option>
                <option value="updated">Updated</option>
                <option value="not-started">Not started</option>
                <option value="ready">Ready</option>
                <option value="in-progress">In progress</option>
                <option value="done">Done</option>
                <option value="cancelled">Cancelled</option>
              </FieldSelect>
            </label>
            <label>
              <span className="sr-only">Job type</span>
              <FieldSelect aria-label="Job type" value={jobType} onChange={(event) => setJobType(event.target.value)}>
                <option value="all">All job types</option>
                {JOB_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </FieldSelect>
            </label>
            <label className="col-span-2 sm:col-span-1">
              <span className="sr-only">Sort</span>
              <FieldSelect aria-label="Sort" value={sort} onChange={(event) => setSort(event.target.value as JobSort)}>
                <option value="default">By day</option>
                {(["newest", "oldest", "planned", "project"] as const).map((key) => (
                  <option key={key} value={key}>
                    {JOB_SORT_LABELS[key]}
                  </option>
                ))}
              </FieldSelect>
            </label>
          </div>
        )}
        {filtersActive && (
          <button
            type="button"
            className="inline-flex min-h-10 items-center gap-1 px-1 text-sm font-bold text-muted-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={resetFilters}
          >
            <RotateCcw className="size-4" aria-hidden /> Reset filters
          </button>
        )}
      </section>

      {sort !== "default" ? (
        <JobGroup title={`All jobs · ${JOB_SORT_LABELS[sort].toLocaleLowerCase()}`} icon={Inbox} jobs={filteredJobs} render={list} />
      ) : (
        <>
          <JobGroup
            foldable
            title="Today"
            icon={Clock3}
            tone="today"
            jobs={groups.today}
            render={list}
            empty={filtersActive ? undefined : "Nothing planned for today."}
          />
          <JobGroup
            foldable
            title="In progress"
            icon={Play}
            tone="today"
            jobs={groups.inProgress}
            render={list}
            empty={filtersActive ? undefined : "No work in progress from other days."}
          />
          <JobGroup
            foldable
            title="Coming up"
            icon={CalendarDays}
            jobs={groups.upcoming}
            render={list}
            empty={filtersActive ? undefined : "Nothing planned for the coming days."}
          />
          <JobGroup title="Not planned yet" icon={Inbox} jobs={groups.unplanned} render={list} />
          <Collapsible title="Earlier, not finished" jobs={groups.earlier} render={list} attention />
          <Collapsible title="Completed" jobs={groups.completed} render={list} />
        </>
      )}
      {hydrated && filteredJobs.length === 0 && (
        <p className="py-5 text-center font-medium text-muted-foreground">No matching jobs</p>
      )}
    </AppShell>
  );
}

function JobGroup({
  title,
  icon: Icon,
  tone,
  jobs,
  render,
  empty,
  foldable = false,
}: {
  title: string;
  icon: LucideIcon;
  tone?: "today";
  jobs: Job[];
  /** Draws the group's jobs: as cards or as a table. */
  render: (jobs: Job[]) => React.ReactNode;
  empty?: string | undefined;
  /** With jobs, the section folds like Earlier / Completed; empty, it keeps showing its message. */
  foldable?: boolean;
}) {
  const [open, setOpen] = useFoldState(title);
  if (jobs.length === 0 && !empty) return null;
  const badge = (
    <span
      className={
        tone === "today"
          ? "grid size-6 place-items-center rounded-md bg-brand-ink text-white"
          : "grid size-6 place-items-center rounded-md bg-accent text-brand-ink"
      }
    >
      <Icon className="size-3.5" aria-hidden />
    </span>
  );
  if (foldable && jobs.length > 0) {
    return (
      <details
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
        className="group rounded-2xl border border-border bg-card shadow-card"
      >
        <summary className="flex min-h-tap cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            {badge}
            {title}
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
              {jobs.length}
            </span>
          </span>
          <ChevronDown className="size-5 text-muted-foreground transition group-open:rotate-180" aria-hidden />
        </summary>
        <div className="border-t border-border p-3">{render(jobs)}</div>
      </details>
    );
  }
  return (
    <section aria-label={title} className="space-y-3">
      {/* Foldable sections: indent the heading to line up with the titles inside the folded cards. */}
      <h2 className={cn("flex items-center gap-2 text-sm font-semibold", foldable && "px-[17px]")}>
        {badge}
        {title}
        {jobs.length > 0 && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
            {jobs.length}
          </span>
        )}
      </h2>
      {jobs.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm font-medium text-muted-foreground">
          {empty}
        </p>
      ) : (
        render(jobs)
      )}
    </section>
  );
}

/** Whether a folded section is open, remembered on this device (closed until opened once). */
function useFoldState(title: string): [boolean, (open: boolean) => void] {
  const key = `advantiq.fold.${title}`;
  const [open, setOpenState] = useState(false);
  useEffect(() => {
    try {
      setOpenState(window.localStorage.getItem(key) === "open");
    } catch {
      // Private mode: start closed.
    }
  }, [key]);
  const setOpen = (next: boolean) => {
    setOpenState(next);
    try {
      window.localStorage.setItem(key, next ? "open" : "closed");
    } catch {
      // Not remembered in private mode.
    }
  };
  return [open, setOpen];
}

/** A folded group (earlier / completed) so today stays at the top of the screen. */
function Collapsible({
  title,
  jobs,
  render,
  attention = false,
}: {
  title: string;
  jobs: Job[];
  /** Draws the group's jobs: as cards or as a table. */
  render: (jobs: Job[]) => React.ReactNode;
  attention?: boolean;
}) {
  if (jobs.length === 0) return null;
  return (
    <details className="group rounded-2xl border border-border bg-card shadow-card">
      <summary className="flex min-h-tap cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold">
        <span className="flex items-center gap-2">
          {attention ? (
            <span className="size-2 rounded-full bg-change" aria-hidden />
          ) : (
            <CheckCircle2 className="size-4 text-success" aria-hidden />
          )}
          {title}
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
            {jobs.length}
          </span>
        </span>
        <ChevronDown className="size-5 text-muted-foreground transition group-open:rotate-180" aria-hidden />
      </summary>
      <div className="border-t border-border p-3">{render(jobs)}</div>
    </details>
  );
}
