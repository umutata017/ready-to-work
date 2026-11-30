import { describe, expect, it } from "vitest";
import { buildActivity } from "./activity";
import { canTickTasks, extraDaysLabel, jobExtraWork, jobs, openExtraWork, taskProgress, type Job } from "./jobs";
import {
  coversDay,
  extendScheduleDraft,
  dayOfJob,
  formatSchedule,
  formatScheduleAbsolute,
  groupJobsForList,
  jobDayCount,
  jobsOnDay,
  scheduleClashes,
  scheduleDraftFromJob,
  scheduleFromDraft,
  upcomingClashes,
} from "./planning";
import { confirmMessage } from "./readiness";
import { latestReports, type JobReport } from "./store";

const at = (date: string, time: string) => new Date(`${date}T${time}`).toISOString();
const base: Job = { ...jobs[1]!, history: [], parts: [], files: [], technicianIds: ["tech-a"] };
const job = (changes: Partial<Job>): Job => ({ ...base, ...changes });
const threeDays = { start: at("2026-12-01", "08:00"), end: at("2026-12-03", "16:00") };

describe("jobs over several days", () => {
  it("turns the form's first and last day into one planned period", () => {
    expect(scheduleFromDraft({ date: "2026-12-01", endDate: "2026-12-03", start: "08:00", end: "16:00" })).toEqual(threeDays);
    expect(scheduleDraftFromJob({ schedule: threeDays })).toEqual({ date: "2026-12-01", endDate: "2026-12-03", start: "08:00", end: "16:00" });
    // One day: no last day in the form.
    expect(scheduleDraftFromJob({ schedule: { start: at("2026-12-01", "08:00"), end: at("2026-12-01", "12:00") } }).endDate).toBeUndefined();
    expect(() => scheduleFromDraft({ date: "2026-12-03", endDate: "2026-12-01", start: "08:00", end: "16:00" })).toThrow("on or after");
    expect(() => scheduleFromDraft({ date: "2026-12-01", endDate: "2026-12-03", start: "16:00", end: "08:00" })).toThrow("after the start");
    expect(() => scheduleFromDraft({ date: "2026-12-01", endDate: "2027-02-01", start: "08:00", end: "16:00" })).toThrow("at most");
  });

  it("knows the days it covers and which day it is", () => {
    expect(jobDayCount(threeDays)).toBe(3);
    expect(coversDay(threeDays, new Date(2026, 11, 2))).toBe(true);
    expect(coversDay(threeDays, new Date(2026, 11, 4))).toBe(false);
    expect(dayOfJob(threeDays, new Date(2026, 11, 3))).toBe(3);
    const long = job({ id: "long", schedule: threeDays });
    expect(jobsOnDay([long], new Date(2026, 11, 2)).map((j) => j.id)).toEqual(["long"]);
    expect(groupJobsForList([long], new Date(2026, 11, 2, 10)).today.map((j) => j.id)).toEqual(["long"]);
  });

  it("writes the period in words", () => {
    expect(formatScheduleAbsolute(threeDays)).toBe("Tue 1 Dec – Thu 3 Dec · 08:00 – 16:00");
    expect(formatSchedule(threeDays, new Date(2026, 11, 1, 7))).toBe("Today – Thu 3 Dec · 08:00 – 16:00 · 3 days");
    expect(confirmMessage(job({ schedule: threeDays, siteContact: {} }), "L")).toContain("on Tue 1 Dec to Thu 3 Dec, 08:00–16:00 each day.");
  });
});

describe("planning clashes", () => {
  const long = job({ id: "long", schedule: threeDays });
  const middle = job({ id: "middle", schedule: { start: at("2026-12-02", "09:00"), end: at("2026-12-02", "11:00") } });
  const otherTech = job({ id: "other", technicianIds: ["tech-b"], schedule: middle.schedule });
  const done = job({ id: "done", status: "done", schedule: middle.schedule });

  it("finds the same technician twice at the same time, also inside a job over several days", () => {
    expect(scheduleClashes([long, middle, otherTech, done], { technicianIds: ["tech-a"], schedule: middle.schedule! }).map((j) => j.id)).toEqual([
      "long",
      "middle",
    ]);
    // Editing a job: it does not clash with itself.
    expect(scheduleClashes([long, middle], { id: "middle", technicianIds: ["tech-a"], schedule: middle.schedule! }).map((j) => j.id)).toEqual(["long"]);
  });

  it("lists each clash once, until its time has passed", () => {
    expect(upcomingClashes([long, middle, otherTech], new Date(2026, 11, 1)).map(([a, b]) => [a.id, b.id])).toEqual([["long", "middle"]]);
    expect(upcomingClashes([long, middle], new Date(2026, 11, 2, 12))).toEqual([]);
  });
});

describe("ticking off tasks", () => {
  const tasks = [
    { id: "t1", label: "Drain circuit", doneAt: "2026-12-01T09:00:00Z", doneBy: "tech-a" },
    { id: "t2", label: "Mount boiler" },
  ];

  it("counts the progress", () => {
    expect(taskProgress(job({ tasks }))).toEqual({ done: 1, total: 2 });
  });

  it("lets the assigned technician tick once the work has started", () => {
    expect(canTickTasks(job({ status: "ready", startedAt: "2026-12-01T08:00:00Z" }), "tech-a")).toBe(true);
    expect(canTickTasks(job({ status: "ready", startedAt: null }), "tech-a")).toBe(false);
    expect(canTickTasks(job({ status: "ready", startedAt: "2026-12-01T08:00:00Z" }), "tech-b")).toBe(false);
    expect(canTickTasks(job({ status: "done", startedAt: "2026-12-01T08:00:00Z" }), "tech-a")).toBe(false);
    // Before the job-start migration: after the ready check.
    expect(canTickTasks(job({ status: "ready", startedAt: undefined }), "tech-a")).toBe(true);
  });

  it("shows a ticked task in the activity, with who did it", () => {
    const items = buildActivity(job({ tasks }));
    expect(items.map((item) => [item.title, item.detail, item.by])).toEqual([["Task done", "Drain circuit", "Technician A"]]);
  });
});

describe("extra work found on site", () => {
  const request = (id: string, at: string, oldValue: string, seenAt?: string) => ({
    id,
    at,
    kind: "extra-work" as const,
    field: "Extra work",
    oldValue,
    newValue: "Replace corroded pipe\nRe-route flue\n",
    message: "an electrician",
    notify: false,
    actor: "tech-a",
    seenAt,
  });

  it("reads the request: tasks, extra days and who is needed", () => {
    const withRequests = job({ history: [request("x1", "2026-12-01T10:00:00Z", "2"), request("x2", "2026-12-01T11:00:00Z", "", "2026-12-01T12:00:00Z")] });
    expect(jobExtraWork(withRequests).map((r) => [r.id, r.tasks, r.extraDays, r.needs, Boolean(r.plannedAt)])).toEqual([
      ["x2", ["Replace corroded pipe", "Re-route flue"], undefined, "an electrician", true],
      ["x1", ["Replace corroded pipe", "Re-route flue"], 2, "an electrician", false],
    ]);
    expect(openExtraWork([withRequests]).map((o) => o.request.id)).toEqual(["x1"]);
    expect([extraDaysLabel(undefined), extraDaysLabel(0), extraDaysLabel(1), extraDaysLabel(3)]).toEqual([
      "Not sure how long",
      "Fits in the planned time",
      "1 extra day",
      "3 extra days",
    ]);
    expect(buildActivity(withRequests).map((item) => item.title)).toEqual(["Extra work planned", "Extra work requested", "Extra work requested"]);
  });

  it("moves the last day by working days, skipping the weekend", () => {
    // Thu 3 Dec + 2 working days = Mon 7 Dec.
    expect(extendScheduleDraft({ date: "2026-12-03", start: "08:00", end: "16:00" }, 2).endDate).toBe("2026-12-07");
    expect(extendScheduleDraft({ date: "2026-12-01", endDate: "2026-12-02", start: "08:00", end: "16:00" }, 1).endDate).toBe("2026-12-03");
    expect(extendScheduleDraft({ date: "2026-12-01", start: "08:00", end: "16:00" }, undefined).endDate).toBeUndefined();
  });
});

describe("a second report for extra work", () => {
  const report = (id: string, technicianId: string, part: number, status: JobReport["status"], submittedAt?: string) =>
    ({ id, jobId: base.id, technicianId, part, status, submittedAt, notes: "", problems: [], materials: [], photos: [], nothingToReport: false, followUpNeeded: false }) as unknown as JobReport;

  it("counts each technician's latest part", () => {
    const reports = [report("a1", "tech-a", 1, "reviewed"), report("a2", "tech-a", 2, "draft"), report("b1", "tech-b", 1, "submitted")];
    expect(latestReports(reports).map((r) => r.id).sort()).toEqual(["a2", "b1"]);
  });

  it("names the second report in the history", () => {
    const items = buildActivity(job({ technicianIds: ["tech-a"] }), [
      report("a1", "tech-a", 1, "submitted", "2026-12-01T10:00:00Z"),
      report("a2", "tech-a", 2, "submitted", "2026-12-03T10:00:00Z"),
    ]);
    expect(items.map((item) => item.title)).toEqual(["Extra work done, report 2 submitted", "Report submitted"]);
  });
});
