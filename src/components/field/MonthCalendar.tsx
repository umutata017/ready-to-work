import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { crewNames, type Job } from "@/data/jobs";
import {
  addMonths,
  findOverlaps,
  formatClock,
  formatLongDay,
  formatMonth,
  isSameDay,
  jobsOnDay,
  monthGridDays,
  startOfMonth,
} from "@/data/planning";
import type { DisplayStatus } from "@/data/store";
import { jobReadiness } from "@/data/readiness";
import { useRef } from "react";
import { cn } from "@/lib/utils";
import { AgendaEntry } from "./Agenda";
import { FieldButton } from "./FieldButton";

type DetailPath = "/job/$jobId" | "/supervisor/job/$jobId";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Calendar colours follow the status badges: grey to do, blue under way, green done, amber changed, red cancelled. */
const CHIP: Record<DisplayStatus, string> = {
  "not-started": "bg-muted text-foreground",
  ready: "bg-accent text-brand-ink",
  "in-progress": "bg-accent text-brand-ink",
  done: "bg-success/10 text-success",
  updated: "bg-change-soft text-change-foreground",
  cancelled: "bg-cancel-surface text-cancel-foreground line-through",
};
const DOT: Record<DisplayStatus, string> = {
  "not-started": "bg-muted-foreground",
  ready: "bg-brand-ink",
  "in-progress": "bg-brand-ink",
  done: "bg-success",
  updated: "bg-change",
  cancelled: "bg-cancel-foreground",
};
const LEGEND: { label: string; status: DisplayStatus }[] = [
  { label: "Not started", status: "not-started" },
  { label: "Ready / in progress", status: "in-progress" },
  { label: "Done", status: "done" },
  { label: "Updated", status: "updated" },
  { label: "Cancelled", status: "cancelled" },
];
const READINESS_LEGEND = [
  { label: "No-go", className: "bg-cancel-foreground" },
  { label: "To check", className: "bg-change" },
];

/** Supervisor: a red or amber mark on jobs that are not ready to go ahead yet. */
function ReadinessMark({ job, status }: { job: Job; status: DisplayStatus }) {
  const readiness = jobReadiness(job, { hasOpenUpdate: status === "updated" });
  if (!readiness || readiness.level === "go") return null;
  return (
    <span
      className={cn(
        "mr-1 inline-block size-2 rounded-full align-middle ring-1 ring-white",
        readiness.level === "no-go" ? "bg-cancel-foreground" : "bg-change",
      )}
    />
  );
}

/**
 * Month calendar: every day of the month with its jobs, coloured by status.
 * Tap a day to list its jobs underneath (beside it on a laptop).
 */
export function MonthCalendar({
  jobs,
  month,
  onMonthChange,
  selected,
  onSelect,
  statusOf,
  detailPath,
  supervisor = false,
}: {
  jobs: Job[];
  month: Date;
  onMonthChange: (month: Date) => void;
  selected: Date;
  onSelect: (day: Date) => void;
  statusOf: (job: Job) => DisplayStatus;
  detailPath: DetailPath;
  supervisor?: boolean;
}) {
  const today = new Date();
  const days = monthGridDays(month);
  const overlaps = supervisor ? findOverlaps(jobs) : new Map<string, Job[]>();
  const inMonth = (day: Date) => day.getMonth() === month.getMonth();
  const plannedThisMonth = days.filter(inMonth).reduce((count, day) => count + jobsOnDay(jobs, day).length, 0);
  const selectedJobs = jobsOnDay(jobs, selected);
  const isThisMonth = startOfMonth(today).getTime() === startOfMonth(month).getTime();
  const dayList = useRef<HTMLElement>(null);
  const calendar = useRef<HTMLElement>(null);
  const releaseTimer = useRef<number | undefined>(undefined);

  /**
   * Phones and tablets: the day's jobs are under the calendar. A day with jobs scrolls down to them;
   * a day without jobs glides back up to the calendar. The list keeps its old height while the page
   * scrolls and then shrinks smoothly, so the page never jumps when the list gets shorter.
   */
  function selectDay(day: Date) {
    const list = dayList.current;
    const narrow = !window.matchMedia("(min-width: 1024px)").matches;
    if (list && narrow) {
      window.clearTimeout(releaseTimer.current);
      list.style.transition = "none";
      list.style.minHeight = `${list.offsetHeight}px`;
    }
    onSelect(day);
    if (!list || !narrow) return;

    const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    const hasJobs = jobsOnDay(jobs, day).length > 0;
    requestAnimationFrame(() => {
      if (hasJobs) list.scrollIntoView({ behavior, block: "nearest" });
      else if (calendar.current && calendar.current.getBoundingClientRect().top < 80) {
        calendar.current.scrollIntoView({ behavior, block: "start" });
      }
      const release = () => {
        window.clearTimeout(releaseTimer.current);
        list.style.transition = "min-height 350ms ease";
        list.style.minHeight = "0px";
      };
      window.addEventListener("scrollend", release, { once: true });
      releaseTimer.current = window.setTimeout(release, 700);
    });
  }

  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:items-start lg:gap-6">
      <section
        ref={calendar}
        aria-label="Month calendar"
        className="scroll-mt-20 rounded-2xl border border-border bg-card shadow-card"
      >
        <div className="flex items-center gap-2 border-b border-border p-3 sm:p-4">
          <FieldButton
            variant="tile"
            aria-label="Previous month"
            className="min-h-11 w-11 p-0"
            onClick={() => onMonthChange(addMonths(month, -1))}
          >
            <ChevronLeft className="size-5" />
          </FieldButton>
          <div className="min-w-0 flex-1 text-center">
            <h2 className="text-lg font-semibold leading-tight">{formatMonth(month)}</h2>
            <p className="text-sm font-medium text-muted-foreground">
              {plannedThisMonth === 0
                ? "Nothing planned"
                : `${plannedThisMonth} ${plannedThisMonth === 1 ? "job" : "jobs"} planned`}
            </p>
          </div>
          <FieldButton
            variant="tile"
            aria-label="Next month"
            className="min-h-11 w-11 p-0"
            onClick={() => onMonthChange(addMonths(month, 1))}
          >
            <ChevronRight className="size-5" />
          </FieldButton>
        </div>

        <div className="grid grid-cols-7 border-b border-border text-center text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {WEEKDAYS.map((name) => (
            <div key={name} className="py-2">
              {name}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {days.map((day, index) => {
            const dayJobs = jobsOnDay(jobs, day);
            const isToday = isSameDay(day, today);
            const isSelected = isSameDay(day, selected);
            const clash = dayJobs.some((job) => overlaps.has(job.id));
            const weekend = index % 7 >= 5;
            return (
              <button
                key={day.toISOString()}
                type="button"
                onClick={() => selectDay(day)}
                aria-pressed={isSelected}
                aria-label={`${formatLongDay(day)}: ${dayJobs.length === 0 ? "no jobs" : `${dayJobs.length} ${dayJobs.length === 1 ? "job" : "jobs"}`}`}
                className={cn(
                  "relative flex min-h-16 flex-col items-stretch gap-1 border-b border-r border-border p-1 text-left transition sm:min-h-24 sm:p-1.5 lg:min-h-28",
                  index % 7 === 6 && "border-r-0",
                  index >= days.length - 7 && "border-b-0",
                  !inMonth(day) && "bg-secondary/50 text-muted-foreground",
                  inMonth(day) && weekend && "bg-secondary/30",
                  dayJobs.length > 0 && inMonth(day) && "bg-accent/80",
                  isSelected && "z-10 outline outline-2 -outline-offset-2 outline-brand-ink",
                  "hover:bg-accent/60 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring/40",
                )}
              >
                <span className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      "grid size-7 place-items-center rounded-full text-sm font-semibold tabular-nums",
                      isToday && "bg-brand-ink text-white",
                      !isToday && !inMonth(day) && "opacity-60",
                    )}
                  >
                    {day.getDate()}
                  </span>
                  {clash && <AlertTriangle className="size-3.5 text-change" aria-label="Double booking" />}
                </span>

                {/* Phones: one dot per job. */}
                {dayJobs.length > 0 && (
                  <span className="flex flex-wrap justify-center gap-1 sm:hidden" aria-hidden>
                    {dayJobs.slice(0, 4).map((job) => (
                      <span key={job.id} className={cn("size-2 rounded-full", DOT[statusOf(job)])} />
                    ))}
                  </span>
                )}

                {/* Tablets and laptops: time and job name. */}
                <span className="hidden min-w-0 flex-col gap-1 sm:flex" aria-hidden>
                  {dayJobs.slice(0, 3).map((job) => (
                    <span
                      key={job.id}
                      title={supervisor ? `${job.project} · ${crewNames(job)}` : job.project}
                      className={cn(
                        "block truncate rounded-md px-1.5 py-0.5 text-[11px] font-semibold leading-tight",
                        CHIP[statusOf(job)],
                      )}
                    >
                      {supervisor && <ReadinessMark job={job} status={statusOf(job)} />}
                      {job.schedule &&
                        (isSameDay(new Date(job.schedule.start), day) ? (
                          <span className="tabular-nums">{formatClock(new Date(job.schedule.start))} </span>
                        ) : (
                          <span aria-label="continues">↳ </span>
                        ))}
                      {job.project}
                    </span>
                  ))}
                  {dayJobs.length > 3 && (
                    <span className="px-1.5 text-[11px] font-semibold text-muted-foreground">
                      +{dayJobs.length - 3} more
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-border px-4 py-3 text-xs font-medium text-muted-foreground">
          {LEGEND.map((item) => (
            <li key={item.status} className="flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", DOT[item.status])} aria-hidden />
              {item.label}
            </li>
          ))}
          {supervisor &&
            READINESS_LEGEND.map((item) => (
              <li key={item.label} className="hidden items-center gap-1.5 sm:flex">
                <span className={cn("size-2 rounded-full ring-1 ring-border", item.className)} aria-hidden />
                Mark: {item.label.toLowerCase()}
              </li>
            ))}
        </ul>
      </section>

      <section
        ref={dayList}
        aria-label={formatLongDay(selected)}
        className="scroll-mb-28 scroll-mt-20 space-y-3 lg:sticky lg:top-6"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            {formatLongDay(selected)}
            {isSameDay(selected, today) && (
              <span className="ml-2 rounded-full bg-brand-ink px-2 py-0.5 text-xs text-white">Today</span>
            )}
          </h2>
          {!isThisMonth || !isSameDay(selected, today) ? (
            <button
              type="button"
              onClick={() => {
                onMonthChange(startOfMonth(today));
                onSelect(today);
              }}
              className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline"
            >
              <CalendarDays className="size-4" aria-hidden /> Today
            </button>
          ) : null}
        </div>
        {selectedJobs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm font-medium text-muted-foreground">
            No jobs planned on this day.
          </p>
        ) : (
          <ol className="space-y-2">
            {selectedJobs.map((job) => (
              <li key={job.id}>
                <AgendaEntry
                  job={job}
                  status={statusOf(job)}
                  detailPath={detailPath}
                  supervisor={supervisor}
                  clashes={overlaps.get(job.id) ?? []}
                  day={selected}
                />
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
