import { describe, expect, it } from "vitest";
import { jobs, newDeliveries, type Job, type PartOrder } from "./jobs";

const order = (id: string, status: PartOrder["status"], deliveredAt?: string, deliverySeenAt?: string): PartOrder => ({
  id,
  seq: 1,
  part: id,
  quantity: 1,
  status,
  requestedBy: "tech-a",
  createdAt: "2026-11-20T08:00:00.000Z",
  deliveredAt,
  deliverySeenAt,
});
const job = (id: string, parts: PartOrder[], changes: Partial<Job> = {}): Job => ({ ...jobs[0]!, id, parts, ...changes });

describe("new deliveries (green count on Parts)", () => {
  const open = job("open", [
    order("later", "delivered", "2026-11-25T10:00:00.000Z"),
    order("first", "delivered", "2026-11-24T10:00:00.000Z"),
    order("seen-in-db", "delivered", "2026-11-23T10:00:00.000Z", "2026-11-23T11:00:00.000Z"),
    order("on-the-way", "ordered"),
  ]);
  const done = job("done", [order("done-job", "delivered", "2026-11-24T09:00:00.000Z")], { status: "done" });
  const cancelled = job("cancelled", [order("cancelled-job", "delivered", "2026-11-24T09:00:00.000Z")], {
    cancellation: { reason: "supervisor", at: "" },
  });

  it("counts delivered parts not seen yet, on open jobs, oldest delivery first", () => {
    expect(newDeliveries([open, done, cancelled]).map(({ order }) => order.id)).toEqual(["first", "later"]);
  });

  it("goes down by one for each part seen on this device", () => {
    expect(newDeliveries([open], new Set(["first"])).map(({ order }) => order.id)).toEqual(["later"]);
    expect(newDeliveries([open], new Set(["first", "later"]))).toEqual([]);
  });
});
