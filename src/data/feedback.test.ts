import { describe, expect, it } from "vitest";
import { buildActivity } from "./activity";
import { filterInventory, stockFor, stockLabel, stockLevel, type InventoryItem } from "./inventory";
import { canReportProblem, jobProblems, jobs, openProblems, type Job, type UpdateEntry } from "./jobs";
import { groupByDay, technicianLog, technicianSummary } from "./logbook";
import { sortJobs, type JobReport } from "./store";

const base: Job = { ...jobs[0]!, history: [], parts: [], files: [], technicianIds: ["tech-a", "tech-b"] };
const job = (changes: Partial<Job>): Job => ({ ...base, ...changes });
const problem = (id: string, at: string, by: string, seenAt?: string): UpdateEntry => ({
  id,
  at,
  kind: "problem",
  field: "Missing equipment",
  oldValue: "",
  newValue: id === "p1" ? "Lift battery flat" : "",
  notify: false,
  actor: by,
  seenAt,
});

describe("problems during the job", () => {
  const withProblems = job({
    history: [problem("p1", "2026-11-30T09:00:00Z", "tech-a"), problem("p2", "2026-11-30T10:00:00Z", "tech-b", "2026-11-30T10:05:00Z")],
  });

  it("lists the job's problems newest first, and the unseen ones across jobs", () => {
    expect(jobProblems(withProblems).map((p) => [p.id, p.tag, p.note, p.by])).toEqual([
      ["p2", "Missing equipment", undefined, "tech-b"],
      ["p1", "Missing equipment", "Lift battery flat", "tech-a"],
    ]);
    expect(openProblems([withProblems, job({ id: "x", history: [problem("p3", "2026-11-30T11:00:00Z", "tech-a")], cancellation: { reason: "supervisor", at: "" } })]).map((o) => o.problem.id)).toEqual(["p1"]);
  });

  it("only lets an assigned technician report on an open job", () => {
    expect(canReportProblem(base, "tech-b")).toBe(true);
    expect(canReportProblem(base, "tech-x")).toBe(false);
    expect(canReportProblem(job({ status: "done" }), "tech-a")).toBe(false);
    expect(canReportProblem(job({ cancellation: { reason: "resident", at: "" } }), "tech-a")).toBe(false);
  });

  it("shows a problem and the supervisor seeing it in the activity", () => {
    const items = buildActivity(withProblems);
    expect(items.map((item) => [item.title, item.by])).toEqual([
      ["Problem seen", "Supervisor"],
      ["Problem reported", "Technician B"],
      ["Problem reported", "Technician A"],
    ]);
    expect(items.at(-1)?.note).toBe("Lift battery flat");
  });
});

describe("sorting jobs", () => {
  const added = (id: string, at: string, start?: string): Job =>
    job({
      id,
      project: id.toUpperCase(),
      history: [{ id: `${id}-c`, at, kind: "created", field: "Job", oldValue: "", newValue: id, notify: false }],
      schedule: start ? { start, end: start } : undefined,
    });
  const list = [
    added("b", "2026-11-02T08:00:00Z", "2026-12-01T08:00:00Z"),
    added("c", "2026-11-03T08:00:00Z"),
    added("a", "2026-11-01T08:00:00Z", "2026-12-05T08:00:00Z"),
  ];
  it("orders by when the job was added, planned date or name", () => {
    expect(sortJobs(list, "newest").map((j) => j.id)).toEqual(["c", "b", "a"]);
    expect(sortJobs(list, "oldest").map((j) => j.id)).toEqual(["a", "b", "c"]);
    expect(sortJobs(list, "planned").map((j) => j.id)).toEqual(["b", "a", "c"]);
    expect(sortJobs(list, "project").map((j) => j.id)).toEqual(["a", "b", "c"]);
    expect(sortJobs(list, "default")).toBe(list);
  });
});

describe("warehouse stock", () => {
  const stock = (name: string, quantity: number, kind: InventoryItem["kind"] = "material"): InventoryItem => ({
    id: name,
    name,
    kind,
    location: `Rack ${name.length}`,
    quantity,
    updatedAt: "",
  });
  const inventory = [stock("Switchboard 40A", 0), stock("Pipe", 9), stock("Pipe insulation 15 mm", 2), stock("Vacuum pump", 4, "equipment")];

  it("finds the stock for a job's item by name", () => {
    expect(stockFor({ label: "vacuum pump", kind: "equipment" }, inventory)?.name).toBe("Vacuum pump");
    expect(stockFor({ label: "New switchboard 40A", kind: "material" }, inventory)?.name).toBe("Switchboard 40A");
    expect(stockFor({ label: "Pipe insulation 15 mm", kind: "material" }, inventory)?.name).toBe("Pipe insulation 15 mm");
    expect(stockFor({ label: "2 technicians", kind: "personnel" }, inventory)).toBeUndefined();
    expect(stockFor({ label: "Ladder", kind: "equipment" }, inventory)).toBeUndefined();
  });

  it("labels and filters the stock", () => {
    expect([stockLabel(inventory[0]!), stockLevel(inventory[0]!), stockLevel(inventory[2]!), stockLevel(inventory[1]!)]).toEqual([
      "Out of stock",
      "out",
      "low",
      "ok",
    ]);
    expect(filterInventory(inventory, { search: "pipe" }).map((i) => i.name)).toEqual(["Pipe", "Pipe insulation 15 mm"]);
    expect(filterInventory(inventory, { onlyLow: true }).map((i) => i.name)).toEqual(["Pipe insulation 15 mm", "Switchboard 40A"]);
    expect(filterInventory(inventory, { kind: "equipment" }).map((i) => i.name)).toEqual(["Vacuum pump"]);
  });
});

describe("technician logbook", () => {
  const a = job({
    id: "a",
    history: [
      { id: "s", at: "2026-11-30T08:00:00Z", kind: "started", field: "Work", oldValue: "Ready", newValue: "In progress", notify: false, actor: "tech-a" },
      problem("p1", "2026-11-30T09:00:00Z", "tech-a"),
      problem("p2", "2026-11-29T09:00:00Z", "tech-b"),
    ],
  });
  const report = {
    id: "r",
    jobId: "a",
    technicianId: "tech-a",
    status: "submitted",
    submittedAt: "2026-11-30T15:00:00Z",
    notes: "Pipes connected, pressure test ok",
    nothingToReport: false,
    problems: [{ tag: "Missing equipment" }],
    followUpNeeded: false,
  } as JobReport;

  it("collects what one technician did across jobs, newest first", () => {
    const log = technicianLog([a], () => [report], "tech-a");
    expect(log.map((entry) => entry.item.title)).toEqual(["Part done, report submitted", "Problem reported", "Work started"]);
    expect(log[0]!.item.note).toBe("Pipes connected, pressure test ok");
    expect(log[0]!.item.detail).toBe("Problems: Missing equipment");
    expect(technicianLog([a], () => [report], "tech-a", "problems").map((e) => e.item.id)).toEqual(["p1"]);
    expect(technicianLog([a], () => [], "tech-b").map((e) => e.item.id)).toEqual(["p2"]);
    expect(groupByDay(log).map((g) => g.entries.length)).toEqual([3]);
  });

  it("counts open and done jobs, problems and reports", () => {
    expect(technicianSummary([a, job({ id: "d", status: "done" })], [report], "tech-a")).toEqual({
      open: 1,
      done: 1,
      problems: 1,
      reports: 1,
    });
  });
});
