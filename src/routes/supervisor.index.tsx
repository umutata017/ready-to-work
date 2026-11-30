import { Link, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  BellRing,
  CalendarDays,
  ClipboardList,
  Package,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { AppShell } from "@/components/field/AppShell";
import { FieldButton } from "@/components/field/FieldButton";
import { FieldSelect, TextInput } from "@/components/field/inputs";
import { JobCard } from "@/components/field/JobCard";
import { JobTable, JobViewToggle, useJobView } from "@/components/field/JobTable";
import { useSupervisorNav } from "@/components/field/AppNav";
import { OpenProblemsList } from "@/components/field/ProblemsPanel";
import { ReadinessBoard } from "@/components/field/ReadinessBoard";
import { SummaryTiles } from "@/components/field/SummaryTiles";
import { isAssigned, openExtraWork, openProblems, technicians } from "@/data/jobs";
import { OpenExtraWorkList } from "@/components/field/ExtraWorkPanel";
import { coversDay, formatLongDay, upcomingClashes } from "@/data/planning";
import { ClashNotice } from "@/components/field/ClashNotice";
import { JOB_SORT_LABELS, displayStatus, matchesJobSearch, sortJobs, teamReportStatus, type JobSort } from "@/data/store";
import { useTechnician } from "@/state/technician";

export const Route = createFileRoute("/supervisor/")({
  head: () => ({
    meta: [
      { title: "Jobs — AdvantiQ" },
      {
        name: "description",
        content: "Manage technician assignments and job updates in the AdvantiQ prototype.",
      },
      { property: "og:title", content: "Supervisor jobs — AdvantiQ" },
      {
        property: "og:description",
        content: "Manage technician assignments and job updates in the AdvantiQ prototype.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SupervisorJobs,
});

function SupervisorJobs() {
  const { jobs, reports, openUpdate, jobReports } = useTechnician();
  const nav = useSupervisorNav();
  const [search, setSearch] = useState("");
  const [technician, setTechnician] = useState("all");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState<JobSort>("default");
  const [view, setView] = useJobView();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersActive = Boolean(search || technician !== "all" || status !== "all" || sort !== "default");
  const activeFilterCount = [technician !== "all", status !== "all", sort !== "default"].filter(Boolean).length;
  const filtered = sortJobs(jobs, sort).filter(
    (job) =>
      matchesJobSearch(job, search) &&
      (technician === "all" || isAssigned(job, technician)) &&
      (status === "all" || displayStatus(job, Boolean(openUpdate(job))) === status),
  );

  function resetFilters() {
    setSearch("");
    setTechnician("all");
    setStatus("all");
    setSort("default");
  }

  return (
    <AppShell
      title="Jobs"
      subtitle={formatLongDay(new Date())}
      nav={{ items: nav }}
      headerRight={
        <FieldButton asChild className="min-h-12 w-auto px-5 text-base">
          <Link to="/supervisor/new">
            <Plus className="size-5" />
            New job
          </Link>
        </FieldButton>
      }
    >
      <SummaryTiles
        tiles={[
          {
            label: "Jobs today",
            value: jobs.filter((job) => !job.cancellation && job.schedule && coversDay(job.schedule, new Date())).length,
            icon: CalendarDays,
            to: "/supervisor/planning",
          },
          {
            label: "Updates not seen",
            value: jobs.filter((job) => !job.cancellation && openUpdate(job)).length,
            icon: BellRing,
            attention: true,
            onClick: () => {
              setStatus("updated");
              setFiltersOpen(true);
            },
          },
          {
            label: "Parts to order",
            value: jobs.filter((job) => !job.cancellation).flatMap((job) => job.parts ?? []).filter((order) => order.status === "requested").length,
            icon: Package,
            attention: true,
            to: "/supervisor/parts",
          },
          {
            label: "Reports to review",
            value: reports.filter((report) => report.status === "submitted").length,
            icon: ClipboardList,
            attention: true,
            to: "/supervisor/reports",
          },
        ]}
      />
      <OpenProblemsList items={openProblems(jobs)} />
      <OpenExtraWorkList items={openExtraWork(jobs)} />
      <ClashNotice pairs={upcomingClashes(jobs)} role="supervisor" />
      <ReadinessBoard jobs={jobs} hasOpenUpdate={(job) => Boolean(openUpdate(job))} />
      <section className="space-y-2" aria-label="Filter jobs">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
            <TextInput
              className="pl-12"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search, e.g. J26-0042 or customer"
              aria-label="Search jobs by job number, customer, address or part"
              type="search"
            />
          </div>
          <FieldButton
            type="button"
            variant="tile"
            className="min-h-tap w-auto shrink-0 flex-row rounded-2xl px-3 text-sm"
            aria-expanded={filtersOpen}
            aria-controls="supervisor-job-filters"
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
          <div id="supervisor-job-filters" className="grid gap-2 pt-1 sm:grid-cols-3">
            <label>
              <span className="sr-only">Technician</span>
              <FieldSelect aria-label="Technician" value={technician} onChange={(e) => setTechnician(e.target.value)}>
                <option value="all">All technicians</option>
                {technicians.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.name}
                  </option>
                ))}
              </FieldSelect>
            </label>
            <label>
              <span className="sr-only">Status</span>
              <FieldSelect aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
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
              <span className="sr-only">Sort</span>
              <FieldSelect aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as JobSort)}>
                <option value="default">Default order</option>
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
      {view === "table" ? (
        <JobTable
          jobs={filtered}
          statusOf={(job) => displayStatus(job, Boolean(openUpdate(job)))}
          hasOpenUpdate={(job) => Boolean(openUpdate(job))}
          detailPath="/supervisor/job/$jobId"
          supervisor
        />
      ) : (
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((job) => (
          <JobCard
            key={job.id}
            job={job}
            status={displayStatus(job, Boolean(openUpdate(job)))}
            reportStatus={teamReportStatus(jobReports(job.id))}
            report={jobReports(job.id)}
            detailPath="/supervisor/job/$jobId"
          />
        ))}
      </section>
      )}
      {filtered.length === 0 && jobs.length > 0 && (
        <p className="py-5 text-center text-muted-foreground">No matching jobs</p>
      )}
    </AppShell>
  );
}
