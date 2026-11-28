import { Link } from "@tanstack/react-router";
import { ArrowDown, ChevronRight, PackageCheck, PackageOpen, Truck } from "lucide-react";
import { useEffect, useState } from "react";
import { jobCode, newDeliveries, technicianName, type Job, type PartOrder } from "@/data/jobs";
import { cn } from "@/lib/utils";
import { useTechnician } from "@/state/technician";
import { PartOrderCard } from "./PartsPanel";

type Row = { job: Job; order: PartOrder };

/**
 * Every part order across jobs, grouped by what happens next:
 * to order (supervisor acts), on the way, delivered. Cancelled jobs are left out.
 */
export function PartsOverview({ jobs, role }: { jobs: Job[]; role: "technician" | "supervisor" }) {
  const { seenDeliveries, markDeliverySeen } = useTechnician();
  const [showAllDelivered, setShowAllDelivered] = useState(false);
  // Technician: parts that arrived and were not looked at yet, oldest first.
  const arrivals = role === "technician" ? newDeliveries(jobs, seenDeliveries) : [];
  const newIds = new Set(arrivals.map(({ order }) => order.id));
  const [jumped, setJumped] = useState(false);
  const [scrollTo, setScrollTo] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  // Scroll after the list has rendered (it may first have to show all delivered orders).
  useEffect(() => {
    if (!scrollTo) return;
    const element = document.getElementById(`part-${scrollTo}`);
    if (!element) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    setScrollTo(null);
    setFlash(element.id);
  }, [scrollTo, showAllDelivered]);

  // The highlight fades after a moment.
  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 2500);
    return () => window.clearTimeout(timer);
  }, [flash]);

  function showNextArrival() {
    const next = arrivals[0];
    if (!next) return;
    setShowAllDelivered(true);
    setJumped(true);
    setScrollTo(next.order.id);
    void markDeliverySeen(next.order.id);
  }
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
      <Group title="Delivered" icon={PackageCheck} rows={shownDelivered} role={role} newIds={newIds} flash={flash} />
      {delivered.length > shownDelivered.length && (
        <button
          type="button"
          onClick={() => setShowAllDelivered(true)}
          className="min-h-11 w-full rounded-2xl text-sm font-bold text-muted-foreground underline-offset-2 hover:underline"
        >
          Show all {delivered.length} delivered orders
        </button>
      )}
      {arrivals.length > 0 && (
        <button
          type="button"
          onClick={showNextArrival}
          className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex min-h-12 items-center gap-2 rounded-full bg-success px-5 font-semibold text-success-foreground shadow-raised transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-success/40 active:scale-[0.98] motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 lg:bottom-8 lg:right-8"
        >
          <PackageCheck className="size-5" aria-hidden />
          {jumped ? "Next arrived part" : arrivals.length === 1 ? "A part arrived" : "Parts arrived"}
          <span className="grid h-6 min-w-6 place-items-center rounded-full bg-white/25 px-1.5 text-sm font-bold">
            {arrivals.length}
          </span>
          <ArrowDown className="size-4" aria-hidden />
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
  newIds,
  flash,
}: {
  title: string;
  icon: typeof Truck;
  rows: Row[];
  role: "technician" | "supervisor";
  highlight?: boolean | undefined;
  empty?: string | undefined;
  /** Delivered orders the technician has not looked at yet: marked "New". */
  newIds?: ReadonlySet<string> | undefined;
  /** Element id of the order to highlight for a moment after jumping to it. */
  flash?: string | null | undefined;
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
            <li
              key={order.id}
              id={`part-${order.id}`}
              className={cn(
                "scroll-mb-28 scroll-mt-24 space-y-1.5 rounded-[1.75rem] transition-shadow duration-500",
                flash === `part-${order.id}` && "ring-4 ring-success/50 ring-offset-4 ring-offset-background",
              )}
            >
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
                {newIds?.has(order.id) && (
                  <span className="shrink-0 rounded-full bg-success px-2 py-0.5 text-xs font-bold text-success-foreground">
                    New
                  </span>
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
