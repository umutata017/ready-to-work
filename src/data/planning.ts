import type { Job, JobSchedule } from "./jobs";
import { isInProgress } from "./progress";

/**
 * What the job form edits, as the inputs give them: the first day, optionally the last day
 * (for work over several days), and the working hours. "2026-11-17", "2026-11-19", "08:00", "16:00".
 * A job over several days is stored from the start time on the first day to the end time on the last.
 */
export type ScheduleDraft = { date: string; endDate?: string | undefined; start: string; end: string };

/** Longest job the form accepts, in calendar days. */
export const MAX_JOB_DAYS = 31;

const pad = (n: number) => String(n).padStart(2, "0");

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Monday 00:00 of the week that contains `date`. */
export function startOfWeek(date: Date): Date {
  const day = startOfDay(date);
  const sinceMonday = (day.getDay() + 6) % 7;
  return addDays(day, -sinceMonday);
}

export function weekDays(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

export function isSameDay(a: Date, b: Date): boolean {
  return startOfDay(a).getTime() === startOfDay(b).getTime();
}

export function formatClock(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "Mon 17 Nov" */
export function formatShortDay(date: Date): string {
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/** "Monday 17 November" */
export function formatLongDay(date: Date): string {
  return date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}

/** "17 – 23 Nov 2026" or "29 Dec 2026 – 4 Jan 2027" */
export function formatWeekRange(weekStart: Date): string {
  const end = addDays(weekStart, 6);
  const sameYear = weekStart.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && weekStart.getMonth() === end.getMonth();
  const startLabel = weekStart.toLocaleDateString("en-GB", {
    day: "numeric",
    ...(sameMonth ? {} : { month: "short" }),
    ...(sameYear ? {} : { year: "numeric" }),
  });
  const endLabel = end.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return `${startLabel} – ${endLabel}`;
}

/** "Today", "Tomorrow", "Yesterday", otherwise "Mon 17 Nov". */
export function relativeDayLabel(date: Date, now = new Date()): string {
  const diff = Math.round((startOfDay(date).getTime() - startOfDay(now).getTime()) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return formatShortDay(date);
}

/** Calendar days the job covers: 1 for a job within one day. */
export function jobDayCount(schedule: JobSchedule): number {
  const start = startOfDay(new Date(schedule.start));
  const end = startOfDay(new Date(schedule.end));
  return Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

export function isMultiDay(schedule: JobSchedule): boolean {
  return jobDayCount(schedule) > 1;
}

/** Whether the job's planned time touches this calendar day. */
export function coversDay(schedule: JobSchedule, day: Date): boolean {
  const from = startOfDay(day);
  const to = addDays(from, 1);
  return new Date(schedule.start) < to && new Date(schedule.end) > from;
}

/** Which day of the job this is (1 = first day), or undefined when the job is not on that day. */
export function dayOfJob(schedule: JobSchedule, day: Date): number | undefined {
  if (!coversDay(schedule, day)) return undefined;
  return Math.round((startOfDay(day).getTime() - startOfDay(new Date(schedule.start)).getTime()) / 86_400_000) + 1;
}

/**
 * "Today · 08:00 – 12:30"; over several days "Today – Wed 2 Dec · 08:00 – 16:00 · 3 days".
 * Always current, unlike the stored text.
 */
export function formatSchedule(schedule: JobSchedule, now = new Date()): string {
  const start = new Date(schedule.start);
  const end = new Date(schedule.end);
  const hours = `${formatClock(start)} – ${formatClock(end)}`;
  if (!isMultiDay(schedule)) return `${relativeDayLabel(start, now)} · ${hours}`;
  return `${relativeDayLabel(start, now)} – ${relativeDayLabel(end, now)} · ${hours} · ${jobDayCount(schedule)} days`;
}

/** "Mon 17 Nov · 08:00 – 12:30" or "Mon 17 Nov – Wed 19 Nov · 08:00 – 16:00" — stored in the database and history. */
export function formatScheduleAbsolute(schedule: JobSchedule): string {
  const start = new Date(schedule.start);
  const end = new Date(schedule.end);
  const hours = `${formatClock(start)} – ${formatClock(end)}`;
  if (!isMultiDay(schedule)) return `${formatShortDay(start)} · ${hours}`;
  return `${formatShortDay(start)} – ${formatShortDay(end)} · ${hours}`;
}

/** The timeslot to show for a job: from its planned times, or its old text if it has none. */
export function jobTimeslot(job: Pick<Job, "schedule" | "timeslot">, now = new Date()): string {
  return job.schedule ? formatSchedule(job.schedule, now) : job.timeslot;
}

export function scheduleDraftFromJob(job: Pick<Job, "schedule">): ScheduleDraft {
  if (!job.schedule) return { date: "", start: "08:00", end: "12:00" };
  const start = new Date(job.schedule.start);
  const end = new Date(job.schedule.end);
  const isoDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return {
    date: isoDay(start),
    ...(isMultiDay(job.schedule) ? { endDate: isoDay(end) } : {}),
    start: formatClock(start),
    end: formatClock(end),
  };
}

/** Turns the form's date and times into stored timestamps, or explains what is wrong. */
export function scheduleFromDraft(draft: ScheduleDraft): JobSchedule {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) throw new Error("Choose the date of the job.");
  if (!/^\d{2}:\d{2}$/.test(draft.start) || !/^\d{2}:\d{2}$/.test(draft.end)) {
    throw new Error("Choose a start and end time.");
  }
  const lastDay = draft.endDate || draft.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lastDay)) throw new Error("Choose the last day of the job.");
  if (lastDay < draft.date) throw new Error("The last day must be on or after the first day.");
  const start = new Date(`${draft.date}T${draft.start}`);
  const end = new Date(`${lastDay}T${draft.end}`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Error("The date or time is not valid.");
  }
  // The hours are the working hours of each day.
  if (draft.end <= draft.start) throw new Error("The end time must be after the start time.");
  const schedule = { start: start.toISOString(), end: end.toISOString() };
  if (jobDayCount(schedule) > MAX_JOB_DAYS) throw new Error(`A job can take at most ${MAX_JOB_DAYS} days.`);
  return schedule;
}

/** Jobs planned on this day (also jobs over several days that include it), earliest first. */
export function jobsOnDay(jobs: Job[], day: Date): Job[] {
  return jobs
    .filter((job) => job.schedule && coversDay(job.schedule, day))
    .sort((a, b) => a.schedule!.start.localeCompare(b.schedule!.start));
}

/**
 * For each job, the other jobs of the same technician whose times overlap it.
 * Cancelled jobs are ignored: they no longer block the technician's time.
 */
export function findOverlaps(jobs: Job[]): Map<string, Job[]> {
  const overlaps = new Map<string, Job[]>();
  for (const job of jobs) {
    if (!job.schedule || job.cancellation || job.status === "done") continue;
    const clashes = scheduleClashes(jobs, { id: job.id, technicianIds: job.technicianIds, schedule: job.schedule });
    if (clashes.length) overlaps.set(job.id, clashes);
  }
  return overlaps;
}

/**
 * The jobs that clash with a planned time for these technicians: a shared technician and
 * overlapping times. Cancelled and finished jobs block no one. `id` leaves out the job itself.
 */
export function scheduleClashes(
  jobs: Job[],
  plan: { id?: string | undefined; technicianIds: string[]; schedule: JobSchedule },
): Job[] {
  return jobs.filter(
    (other) =>
      other.id !== plan.id &&
      other.schedule !== undefined &&
      !other.cancellation &&
      other.status !== "done" &&
      other.technicianIds.some((id) => plan.technicianIds.includes(id)) &&
      other.schedule.start < plan.schedule.end &&
      plan.schedule.start < other.schedule.end,
  );
}

/** Each clashing pair once, earliest first: the planning conflicts to sort out. */
export function clashPairs(jobs: Job[]): [Job, Job][] {
  const pairs: [Job, Job][] = [];
  for (const [id, others] of findOverlaps(jobs)) {
    const job = jobs.find((candidate) => candidate.id === id)!;
    for (const other of others) if (job.id < other.id) pairs.push([job, other]);
  }
  return pairs.sort((a, b) => a[0].schedule!.start.localeCompare(b[0].schedule!.start));
}

/**
 * How the technician's job list is split up:
 * - today: planned today and not finished, including work already started today
 * - inProgress: work started ("Start work") and not finished, planned on another day
 * - upcoming: planned later and not finished
 * - unplanned: no date yet and not finished
 * - earlier: planned on a past day but not finished (needs attention)
 * - completed: done, whatever the date
 * Cancelled jobs stay in their day's group so the technician still sees the red notice.
 * Lists are in time order; earlier and completed show the most recent first.
 */
export function groupJobsForList(jobs: Job[], now = new Date()) {
  const inProgress: Job[] = [];
  const today: Job[] = [];
  const upcoming: Job[] = [];
  const unplanned: Job[] = [];
  const earlier: Job[] = [];
  const completed: Job[] = [];
  for (const job of jobs) {
    if (job.status === "done" && !job.cancellation) completed.push(job);
    else if (job.schedule && coversDay(job.schedule, now)) today.push(job);
    else if (isInProgress(job)) inProgress.push(job);
    else if (!job.schedule) unplanned.push(job);
    else {
      const start = new Date(job.schedule.start);
      if (start > startOfDay(now)) upcoming.push(job);
      else earlier.push(job);
    }
  }
  const start = (job: Job) => job.schedule?.start ?? "";
  const ascending = (a: Job, b: Job) => start(a).localeCompare(start(b));
  inProgress.sort(ascending);
  today.sort(ascending);
  upcoming.sort(ascending);
  earlier.sort((a, b) => ascending(b, a));
  completed.sort((a, b) => ascending(b, a));
  return { inProgress, today, upcoming, unplanned, earlier, completed };
}

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

/** First day of the month `months` away from the month of `date`. */
export function addMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

/** "November 2026" */
export function formatMonth(date: Date): string {
  return date.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

/** Every day a month calendar shows: whole weeks, Monday first, covering the whole month. */
export function monthGridDays(month: Date): Date[] {
  const first = startOfMonth(month);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  const start = startOfWeek(first);
  const end = addDays(startOfWeek(last), 6);
  const days: Date[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
  return days;
}

/** Clashes that still matter: the overlapping time has not passed yet. */
export function upcomingClashes(jobs: Job[], now = new Date()): [Job, Job][] {
  return clashPairs(jobs).filter(([a, b]) => {
    const overlapEnd = a.schedule!.end < b.schedule!.end ? a.schedule!.end : b.schedule!.end;
    return new Date(overlapEnd) > now;
  });
}

/** `days` working days after `date` (Saturday and Sunday are skipped). */
export function addWorkingDays(date: Date, days: number): Date {
  let next = startOfDay(date);
  for (let added = 0; added < days; ) {
    next = addDays(next, 1);
    if (next.getDay() !== 0 && next.getDay() !== 6) added += 1;
  }
  return next;
}

/** The form's planned time with the last day moved `extraDays` working days further. */
export function extendScheduleDraft(draft: ScheduleDraft, extraDays: number | undefined): ScheduleDraft {
  if (!extraDays || !/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) return draft;
  const last = new Date(`${draft.endDate || draft.date}T12:00`);
  const moved = addWorkingDays(last, extraDays);
  return { ...draft, endDate: `${moved.getFullYear()}-${pad(moved.getMonth() + 1)}-${pad(moved.getDate())}` };
}
