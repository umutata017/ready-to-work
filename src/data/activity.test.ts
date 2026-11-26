import { describe, expect, it } from "vitest";
import { buildActivity, formatActivityTime } from "./activity";
import { jobs, type Job } from "./jobs";
import type { JobReport } from "./store";

describe("job activity", () => {
  it("builds the feed from stored history only, newest first", () => {
    const job = jobs[0]!; // created (seen) + an unseen edit
    const items = buildActivity(job);
    expect(items.map((item) => item.title)).toEqual(["Access equipment changed", "Job created"]);
    const edit = items[0]!;
    expect(edit.change).toEqual({ from: "10 m scissor lift", to: "15 m scissor lift" });
    expect(edit.note).toBe("Ceiling is higher than measured.");
    expect(edit.unseen).toBe(true);
    // The creation was never an "update to confirm", so no extra "seen" event for it.
    expect(items.some((item) => item.title === "Update seen")).toBe(false);
  });

  it("adds report, part and file events with the person stored on them", () => {
    const job: Job = {
      ...jobs[0]!,
      history: [],
      number: { year: 2026, sequence: 7 },
      parts: [
        {
          id: "p",
          seq: 1,
          part: "Flue kit",
          quantity: 2,
          status: "delivered",
          requestedBy: "tech-a",
          createdAt: "2026-11-18T08:00:00Z",
          orderedAt: "2026-11-18T09:00:00Z",
          deliveredAt: "2026-11-19T10:00:00Z",
        },
      ],
      files: [
        {
          id: "f",
          kind: "photo",
          name: "site.jpg",
          storagePath: "x",
          sizeBytes: 1,
          uploadedBy: "tech-b",
          createdAt: "2026-11-19T11:00:00Z",
        },
      ],
    };
    const report = {
      id: "r",
      technicianId: "tech-a",
      status: "submitted",
      submittedAt: "2026-11-19T12:00:00Z",
      nothingToReport: false,
      followUpNeeded: false,
    } as JobReport;
    const items = buildActivity(job, report);
    expect(items.map((item) => [item.title, item.by])).toEqual([
      ["Report submitted", "Technician A"],
      ["Photo added", "Technician B"],
      ["Part delivered", "Supervisor"],
      ["Part ordered", "Supervisor"],
      ["Part requested", "Technician A"],
    ]);
    expect(items.find((item) => item.title === "Part requested")?.detail).toBe("J26-0007-P1 · Flue kit × 2");
  });

  it("names the person stored on history rows, and falls back to the role", () => {
    const base = { notify: false, field: "Ready check", oldValue: "not-started", newValue: "Ready" };
    const job: Job = {
      ...jobs[1]!,
      parts: [],
      files: [],
      history: [
        { ...base, id: "a", at: "2026-11-20T08:00:00Z", kind: "ready", actor: "tech-b" },
        { ...base, id: "b", at: "2026-11-20T08:10:00Z", kind: "started", field: "Work", oldValue: "Ready", newValue: "In progress", actor: "tech-b" },
        { ...base, id: "c", at: "2026-11-19T08:00:00Z", kind: "ready" },
      ],
    };
    expect(buildActivity(job).map((item) => [item.title, item.by])).toEqual([
      ["Work started", "Technician B"],
      ["Ready check completed", "Technician B"],
      ["Ready check completed", "Technician"],
    ]);
  });

  it("does not invent a time for events without one", () => {
    const report = { id: "r", technicianId: "tech-a", status: "draft" } as JobReport;
    expect(buildActivity({ ...jobs[1]!, history: [] }, report)).toEqual([]);
  });

  it("formats times relative to today", () => {
    const now = new Date(2026, 10, 18, 12);
    expect(formatActivityTime(new Date(2026, 10, 18, 8, 42).toISOString(), now)).toBe("Today, 08:42");
    expect(formatActivityTime(new Date(2026, 10, 17, 17, 5).toISOString(), now)).toBe("Yesterday, 17:05");
  });
});
