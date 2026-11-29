import { describe, expect, it } from "vitest";
import { isInProgress, jobStages, nextStep } from "./progress";

const job = (status: "not-started" | "ready" | "done", cancelled = false) => ({
  status,
  cancellation: cancelled ? { reason: "resident" as const, at: "2026-11-20T09:00:00Z" } : undefined,
});

describe("next step on a job", () => {
  it("asks to confirm an unseen update before anything else", () => {
    expect(nextStep(job("not-started"), { hasOpenUpdate: true }).kind).toBe("confirm-update");
    expect(nextStep(job("ready"), { hasOpenUpdate: true }).kind).toBe("confirm-update");
  });

  it("goes ready check → report → view report", () => {
    expect(nextStep(job("not-started"), { hasOpenUpdate: false })).toMatchObject({ kind: "ready-check", label: "Start ready check" });
    expect(nextStep(job("ready"), { hasOpenUpdate: false })).toMatchObject({ kind: "report", label: "Write report" });
    expect(nextStep(job("ready"), { hasOpenUpdate: false, reportStatus: "draft" })).toMatchObject({
      kind: "report",
      label: "Continue report",
    });
    expect(nextStep(job("done"), { hasOpenUpdate: false }).kind).toBe("view-report");
  });

  it("offers nothing on a cancelled job", () => {
    expect(nextStep(job("not-started", true), { hasOpenUpdate: true }).kind).toBe("none");
  });

  it("shows exactly one current stage, with done stages before it and open ones after", () => {
    expect(jobStages(job("not-started")).map((s) => s.state)).toEqual(["current", "todo", "todo"]);
    expect(jobStages(job("ready")).map((s) => s.state)).toEqual(["done", "current", "todo"]);
    expect(jobStages(job("ready"), "draft").map((s) => s.state)).toEqual(["done", "current", "todo"]);
    expect(jobStages(job("done"), "submitted").map((s) => s.state)).toEqual(["done", "done", "done"]);
  });

  it("asks to start work after the ready check when start times are tracked", () => {
    const ready = { ...job("ready"), startedAt: null };
    const started = { ...job("ready"), startedAt: "2026-11-20T08:15:00Z" };
    expect(nextStep(ready, { hasOpenUpdate: false })).toMatchObject({ kind: "start-work", label: "Start work" });
    expect(nextStep(started, { hasOpenUpdate: false })).toMatchObject({ kind: "report", label: "Write report" });
    expect(isInProgress(ready)).toBe(false);
    expect(isInProgress(started)).toBe(true);
    expect(jobStages({ ...job("not-started"), startedAt: null }).map((s) => s.label)).toEqual([
      "Ready check",
      "Started",
      "Report",
      "Done",
    ]);
    expect(jobStages(ready).map((s) => s.state)).toEqual(["done", "current", "todo", "todo"]);
    expect(jobStages(started).map((s) => s.state)).toEqual(["done", "done", "current", "todo"]);
    expect(jobStages({ ...job("done"), startedAt: null }, "submitted").map((s) => s.state)).toEqual([
      "done",
      "done",
      "done",
      "done",
    ]);
  });
});

describe("team jobs", () => {
  it("tells a technician whose part is done that they are finished, while the job stays open", async () => {
    const { nextStep } = await import("./progress");
    const step = nextStep({ status: "ready", startedAt: "2026-11-29T08:00:00Z", cancellation: undefined }, {
      hasOpenUpdate: false,
      reportStatus: "submitted",
    });
    expect(step).toMatchObject({ kind: "view-report", hint: "Your part is done" });
  });

  it("sums up the reports of a team: to review first, then drafts, then reviewed", async () => {
    const { teamReportStatus } = await import("./store");
    const r = (status: "draft" | "submitted" | "reviewed") => ({ status }) as Parameters<typeof teamReportStatus>[0][number];
    expect(teamReportStatus([])).toBeUndefined();
    expect(teamReportStatus([r("reviewed"), r("submitted")])).toBe("submitted");
    expect(teamReportStatus([r("reviewed"), r("draft")])).toBe("draft");
    expect(teamReportStatus([r("reviewed"), r("reviewed")])).toBe("reviewed");
  });
});
