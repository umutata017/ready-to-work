import { buildActivity, type ActivityItem } from "./activity";
import { isAssigned, jobProblems, technicianName, type Job } from "./jobs";
import type { JobReport } from "./store";

/** One line in a technician's logbook: something they did, on which job. */
export type LogEntry = { item: ActivityItem; job: Job };

export type LogFilter = "all" | "problems" | "reports" | "work";
export const LOG_FILTER_LABELS: Record<LogFilter, string> = {
  all: "Everything",
  problems: "Problems",
  reports: "Reports & notes",
  work: "Work steps",
};

function category(item: ActivityItem): Exclude<LogFilter, "all"> {
  if (item.icon === "problem") return "problems";
  if (item.icon === "report") return "reports";
  return "work";
}

/**
 * Everything one technician did across all jobs, newest first: work started, ready checks,
 * problems reported, reports with their notes, parts asked for, files added, updates seen.
 * Built from the same stored data as each job's activity feed.
 */
export function technicianLog(
  jobs: Job[],
  reportsFor: (jobId: string) => JobReport[],
  technicianId: string,
  filter: LogFilter = "all",
): LogEntry[] {
  const name = technicianName(technicianId);
  return jobs
    .flatMap((job) =>
      buildActivity(job, reportsFor(job.id))
        .filter((item) => item.by === name)
        .map((item) => ({ item, job })),
    )
    .filter(({ item }) => filter === "all" || category(item) === filter)
    .sort((a, b) => new Date(b.item.at).getTime() - new Date(a.item.at).getTime());
}

export type LogSummary = { open: number; done: number; problems: number; reports: number };

/** The numbers at the top of a technician's logbook. */
export function technicianSummary(jobs: Job[], reports: JobReport[], technicianId: string): LogSummary {
  const mine = jobs.filter((job) => isAssigned(job, technicianId) && !job.cancellation);
  return {
    open: mine.filter((job) => job.status !== "done").length,
    done: mine.filter((job) => job.status === "done").length,
    problems: jobs.flatMap((job) => jobProblems(job)).filter((problem) => problem.by === technicianId).length,
    reports: reports.filter((report) => report.technicianId === technicianId && report.status !== "draft").length,
  };
}

/** Group log entries by day (entries are already newest first). */
export function groupByDay(entries: LogEntry[]): { day: string; entries: LogEntry[] }[] {
  const groups: { day: string; entries: LogEntry[] }[] = [];
  for (const entry of entries) {
    const date = new Date(entry.item.at);
    const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const last = groups.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else groups.push({ day, entries: [entry] });
  }
  return groups;
}
