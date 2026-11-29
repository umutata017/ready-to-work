import { describe, expect, it } from "vitest";
import { jobs, type Job } from "./jobs";
import {
  confirmLink,
  confirmMessage,
  jobReadiness,
  nextWorkingDay,
  readinessWindowLabel,
  upcomingReadiness,
  whatsappLink,
  workspaceConfirmedLine,
  workspaceNotice,
} from "./readiness";
import { readyCheckSummary } from "./store";

// Local times, so the tests pass in any timezone.
const at = (date: string, time: string) => new Date(`${date}T${time}`).toISOString();
const base: Job = {
  ...jobs[1]!, // Heat pump: not started, no items checked
  history: [],
  parts: [],
  workspace: { state: "free", by: "site", at: at("2026-12-02", "14:02") },
};
const job = (changes: Partial<Job>): Job => ({ ...base, ...changes });
const none = { hasOpenUpdate: false };

describe("job readiness", () => {
  it("is go when the workspace is confirmed and nothing is missing", () => {
    expect(jobReadiness(base, none)).toEqual({ level: "go", reasons: [] });
  });

  it("asks to check an unconfirmed workspace or an unseen change", () => {
    const result = jobReadiness(job({ workspace: { state: "unconfirmed" } }), { hasOpenUpdate: true });
    expect(result?.level).toBe("check");
    expect(result?.reasons.map((r) => r.kind)).toEqual(["workspace", "update"]);
  });

  it("is no-go when the workspace is not free, an item is missing or a part is not delivered", () => {
    const notFree = jobReadiness(job({ workspace: { state: "not-free", by: "site", note: "Painters still working" } }), none);
    expect(notFree).toEqual({
      level: "no-go",
      reasons: [{ level: "no-go", kind: "workspace", text: "Workspace not available: Painters still working" }],
    });

    const missing = jobReadiness(
      job({
        workspace: { state: "unconfirmed" },
        items: [{ id: "i1", label: "Vacuum pump", kind: "equipment", locationStatus: "missing" }],
        parts: [{ id: "p", seq: 1, part: "Wall bracket set", quantity: 1, status: "ordered", requestedBy: "tech-a", createdAt: at("2026-12-01", "09:00") }],
      }),
      none,
    );
    expect(missing?.level).toBe("no-go");
    // Most serious first.
    expect(missing?.reasons.map((r) => r.text)).toEqual([
      "Missing: Vacuum pump",
      "Not delivered yet: Wall bracket set",
      "Workspace not confirmed",
    ]);
  });

  it("uses the old yes/no before the confirmation migration", () => {
    expect(jobReadiness(job({ workspace: undefined, workspaceAvailable: false }), none)?.level).toBe("no-go");
    expect(jobReadiness(job({ workspace: undefined, workspaceAvailable: true }), none)?.level).toBe("go");
  });

  it("does not apply to cancelled, done or started jobs", () => {
    expect(jobReadiness(job({ cancellation: { reason: "supervisor", at: "" } }), none)).toBeUndefined();
    expect(jobReadiness(job({ status: "done" }), none)).toBeUndefined();
    expect(jobReadiness(job({ status: "ready", startedAt: at("2026-12-03", "09:05") }), none)).toBeUndefined();
  });

  it("needs a free workspace to pass the ready check", () => {
    const checked = base.items.map((item) => ({ ...item, checked: true, locationStatus: "available" }));
    expect(readyCheckSummary(job({ items: checked })).ready).toBe(true);
    expect(readyCheckSummary(job({ items: checked, workspace: { state: "unconfirmed" } })).ready).toBe(false);
  });

  it("shows one workspace notice: don't travel, or free again until seen", () => {
    const answer = (newValue: string, seenAt?: string) => ({
      id: `u-${newValue}`,
      at: at("2026-12-02", "14:02"),
      kind: "workspace" as const,
      field: "Workspace",
      oldValue: "Not available",
      newValue,
      notify: true,
      seenAt,
      actor: "site",
    });
    expect(workspaceNotice(job({ workspace: { state: "not-free", by: "site" } }))).toBe("not-free");
    expect(workspaceNotice(job({ history: [answer("Available")] }))).toBe("free-again");
    expect(workspaceNotice(job({ history: [answer("Available", at("2026-12-02", "15:00"))] }))).toBeUndefined();
    expect(workspaceNotice(base)).toBeUndefined();
    // Not shown once work started or for cancelled jobs.
    expect(workspaceNotice(job({ workspace: { state: "not-free" }, status: "ready", startedAt: at("2026-12-03", "09:00") }))).toBeUndefined();
    expect(workspaceNotice(job({ history: [answer("Available")], cancellation: { reason: "resident", at: "" } }))).toBeUndefined();
  });

  it("says who confirmed the workspace and when", () => {
    expect(workspaceConfirmedLine(base)).toBe(
      `Confirmed by site contact · Wed 2 Dec, ${new Date(at("2026-12-02", "14:02")).toTimeString().slice(0, 5)}`,
    );
    expect(workspaceConfirmedLine(job({ workspace: { state: "not-free", by: "tech-a" } }))).toBe("Reported by Technician A");
    expect(workspaceConfirmedLine(job({ workspace: { state: "unconfirmed" } }))).toBeUndefined();
  });
});

describe("upcoming readiness", () => {
  it("skips the weekend to the next working day", () => {
    expect(nextWorkingDay(new Date(2026, 11, 4, 15))).toEqual(new Date(2026, 11, 7)); // Fri → Mon
    expect(nextWorkingDay(new Date(2026, 10, 28, 10))).toEqual(new Date(2026, 10, 30)); // Sat → Mon
    expect(nextWorkingDay(new Date(2026, 11, 1, 8))).toEqual(new Date(2026, 11, 2)); // Tue → Wed
    expect(readinessWindowLabel(new Date(2026, 11, 1, 8))).toBe("Today and tomorrow");
    expect(readinessWindowLabel(new Date(2026, 11, 4, 8))).toBe("Today to Monday");
  });

  it("lists jobs up to the next working day, no-go first, then by time", () => {
    const now = new Date(2026, 11, 4, 7); // Friday 4 Dec, 07:00
    const plan = (id: string, date: string, time: string, changes: Partial<Job> = {}) =>
      job({ id, schedule: { start: at(date, time), end: at(date, "17:00") }, ...changes });
    const rows = upcomingReadiness(
      [
        plan("go-fri", "2026-12-04", "08:00"),
        plan("check-mon", "2026-12-07", "09:00", { workspace: { state: "unconfirmed" } }),
        plan("nogo-sat", "2026-12-05", "10:00", { workspace: { state: "not-free" } }),
        plan("tuesday", "2026-12-08", "08:00"),
        plan("yesterday", "2026-12-03", "08:00"),
        plan("cancelled", "2026-12-04", "09:00", { cancellation: { reason: "resident", at: "" } }),
      ],
      () => false,
      now,
    );
    expect(rows.map((row) => row.job.id)).toEqual(["nogo-sat", "check-mon", "go-fri"]);
  });
});

describe("confirmation link", () => {
  it("builds the link and the message for the site contact", () => {
    const link = confirmLink("abc123def456ghi7", "https://app.example/");
    expect(link).toBe("https://app.example/confirm/abc123def456ghi7");
    const message = confirmMessage(
      job({ siteContact: { name: "Mr. Bakker" }, schedule: { start: at("2026-12-03", "09:00"), end: at("2026-12-03", "15:00") } }),
      link,
    );
    expect(message).toBe(
      'Hello Mr. Bakker, our technician is planned for "Heat pump installation" at Kanaalstraat 88, Amersfoort on Thu 3 Dec, 09:00–15:00. ' +
        "Is the workspace available and reachable then? Please tap to answer: https://app.example/confirm/abc123def456ghi7",
    );
  });

  it("opens WhatsApp with a Dutch mobile number in international form", () => {
    expect(whatsappLink("Hi", "06 1234 5678")).toBe("https://wa.me/31612345678?text=Hi");
    expect(whatsappLink("Hi", "+31 6 1234 5678")).toBe("https://wa.me/31612345678?text=Hi");
    expect(whatsappLink("Hi", "0031612345678")).toBe("https://wa.me/31612345678?text=Hi");
    expect(whatsappLink("Hi there")).toBe("https://wa.me/?text=Hi%20there");
  });
});
