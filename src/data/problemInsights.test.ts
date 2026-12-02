import { describe, expect, it } from "vitest";
import { problemInsights, similarJobProblems } from "./problemInsights";

describe("problem insights", () => {
  it("uses submitted history, deduplicates team reports by job, and excludes the current job", () => {
    const jobs = [
      { id: "past-a", jobCategory: "boiler_work" as const },
      { id: "past-b", jobCategory: "boiler_work" as const },
      { id: "current", jobCategory: "boiler_work" as const },
      { id: "unclassified" },
    ];
    const reports = [
      {
        jobId: "past-a",
        status: "submitted" as const,
        problems: [{ tag: "Missing equipment", note: "The spare pump was not on site." }],
        submittedAt: "2026-01-03T10:00:00Z",
        updatedAt: "2026-01-03T10:00:00Z",
      },
      {
        jobId: "past-a",
        status: "reviewed" as const,
        problems: [{ tag: "Missing equipment", note: "A second technician noted the same issue." }],
        submittedAt: "2026-01-03T11:00:00Z",
        updatedAt: "2026-01-03T11:00:00Z",
      },
      {
        jobId: "past-b",
        status: "reviewed" as const,
        problems: [{ tag: "Missing equipment" }],
        submittedAt: "2026-01-04T10:00:00Z",
        updatedAt: "2026-01-04T10:00:00Z",
      },
      {
        jobId: "current",
        status: "submitted" as const,
        problems: [{ tag: "Missing equipment" }],
        submittedAt: "2026-01-05T10:00:00Z",
        updatedAt: "2026-01-05T10:00:00Z",
      },
      {
        jobId: "past-b",
        status: "draft" as const,
        problems: [{ tag: "Workspace not available" }],
        updatedAt: "2026-01-06T10:00:00Z",
      },
      {
        jobId: "unclassified",
        status: "submitted" as const,
        problems: [{ tag: "Missing equipment" }],
        submittedAt: "2026-01-07T10:00:00Z",
        updatedAt: "2026-01-07T10:00:00Z",
      },
    ];

    expect(problemInsights(jobs, reports, "current")).toEqual([
      {
        jobCategory: "boiler_work",
        tag: "Missing equipment",
        affectedJobIds: ["past-a", "past-b"],
        count: 2,
        latestNote: "A second technician noted the same issue.",
        latestAt: "2026-01-04T10:00:00Z",
      },
    ]);
  });

  it("does not treat the catch-all category as similar work", () => {
    const jobs = [
      { id: "past", jobCategory: "other" as const },
      { id: "current", jobCategory: "other" as const },
    ];
    const reports = [
      {
        jobId: "past",
        status: "reviewed" as const,
        problems: [{ tag: "Missing equipment" }],
        submittedAt: "2026-01-03T10:00:00Z",
        updatedAt: "2026-01-03T10:00:00Z",
      },
    ];

    expect(similarJobProblems(jobs[1]!, jobs, reports)).toEqual([]);
  });
});
