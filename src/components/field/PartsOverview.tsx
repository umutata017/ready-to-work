import { Link } from "@tanstack/react-router";
import { ChevronRight, PackageCheck, PackageOpen, Truck } from "lucide-react";
import { useState } from "react";
import { jobCode, technicianName, type Job, type PartOrder } from "@/data/jobs";
import { cn } from "@/lib/utils";
import { PartOrderCard } from "./PartsPanel";

type Row = { job: Job; order: PartOrder };

/**
 * Every part order across jobs, grouped by what happens next:
 * to order (supervisor acts), on the way, delivered. Cancelled jobs are left out.
 */
export function PartsOverview({ jobs, role }: { jobs: Job[]; role: "technician" | "supervisor" }) {
  const [showAllDelivered, setShowAllDelivered] = useState(false);
  const rows: Row[] = jobs
    .filter((job) => !job.cancellation)
    .flatMap((job) => (job.parts ?? []).map((order) => ({ job, order })));
  const by = (status: PartOrder["status"]) =>
    rows
      .filter((row) => row.order.status === status)
      .sort((a, b) => b.order.createdAt.localeCompare(a.order.createdAt));
  const requested = by("requested");
  const ordered = by("ordered");
  const delivered = by("delivered");
  const shownDelivered = showAllDelivered ? delivered : delivered.slice(0, 5);
  const supervisor = role === "supervisor";

  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border px-6 py-12 text-center">
        <PackageOpen className="size-10 text-muted-foreground" aria-hidden />
        <p className="text-lg font-bold">No parts ordered yet</p>
        <p className="max-w-sm font-medium text-muted-foreground">
          {supervisor
            ? "When a technician orders a part from a job, it appears here for you to order."
            : "Order a part from a job’s Parts section, or from a missing item in the ready check."}
        </p>
      </div>
    );
  }

  return (
    <>
      <Group
        title={supervisor ? "To order" : "Waiting for the supervisor"}
        icon={PackageOpen}
        rows={requested}
        role={role}
        highlight={supervisor}
        empty={supervisor ? "Nothing to order. All requests are handled." : undefined}
      />
      <Group title="On the way" icon={Truck} rows={ordered} role={role} />
      <Group title="Delivered" icon={PackageCheck} rows={shownDelivered} role={role} />
      {delivered.length > shownDelivered.length && (
        <button
          type="button"
          onClick={() => setShowAllDelivered(true)}
          className="min-h-11 w-full rounded-2xl text-sm font-bold text-muted-foreground underline-offset-2 hover:underline"
        >
          Show all {delivered.length} delivered orders
        </button>
      )}
    </>
  );
}

function Group({
  title,
  icon: Icon,
  rows,
  role,
  highlight,
  empty,
}: {
  title: string;
  icon: typeof Truck;
  rows: Row[];
  role: "technician" | "supervisor";
  highlight?: boolean | undefined;
  empty?: string | undefined;
}) {
  if (rows.length === 0 && !empty) return null;
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        <Icon className={cn("size-4", highlight && rows.length > 0 && "text-change")} aria-hidden />
        {title}
        {rows.length > 0 && <span className="text-foreground">{rows.length}</span>}
      </h2>
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-4 font-medium text-muted-foreground">{empty}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {rows.map(({ job, order }) => (
            <li key={order.id} className="space-y-1.5">
              <Link
                to={role === "supervisor" ? "/supervisor/job/$jobId" : "/job/$jobId"}
                params={{ jobId: job.id }}
                search={{ tab: "parts" }}
                className="flex items-center gap-2 px-1 text-sm font-bold text-muted-foreground hover:text-foreground"
              >
                <span className="font-mono tracking-wider">{jobCode(job)}</span>
                <span className="min-w-0 truncate">· {job.project}</span>
                {role === "supervisor" && (
                  <span className="hidden shrink-0 sm:inline">· {technicianName(job.technicianId)}</span>
                )}
                <ChevronRight className="ml-auto size-4 shrink-0" aria-hidden />
              </Link>
              <PartOrderCard job={job} order={order} role={role} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
