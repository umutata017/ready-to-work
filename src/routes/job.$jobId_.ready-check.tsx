import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft, CheckCircle2, ClipboardCheck, Package } from "lucide-react";
import { useState } from "react";
import { AppShell, headerBackClass } from "@/components/field/AppShell";
import { CancelNotice } from "@/components/field/CancelNotice";
import { FieldButton } from "@/components/field/FieldButton";
import { jobCode, PART_ORDER_STATUS_LABELS, partOrderCode, openPartOrders, type Job } from "@/data/jobs";
import { readyCheckSummary, type ReadyCheckStatus } from "@/data/store";
import { useTechnician } from "@/state/technician";

const kindLabels = {
  equipment: "Equipment",
  personnel: "Personnel",
  material: "Materials",
} as const;

export const Route = createFileRoute("/job/$jobId_/ready-check")({
  head: () => ({
    meta: [
      { title: "Ready check — AdvantiQ" },
      {
        name: "description",
        content: "Confirm the equipment, personnel, materials and workspace for this job.",
      },
    ],
  }),
  component: ReadyCheck,
});

function ReadyCheck() {
  const { jobId } = Route.useParams();
  const { getJob, hydrated, updateRequiredItem, updateWorkspaceAvailability, markJobReady } =
    useTechnician();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const job = getJob(jobId);

  if (!job && !hydrated) return <AppShell title="Loading ready check…" />;
  if (!job) throw notFound();

  const summary = readyCheckSummary(job);
  const groupedItems = Object.entries(kindLabels)
    .map(([kind, label]) => ({
      kind: kind as keyof typeof kindLabels,
      label,
      items: job.items.filter((item) => item.kind === kind),
    }))
    .filter((group) => group.items.length > 0);

  async function save(action: () => Promise<void>) {
    setSaving(true);
    setError(null);
    try {
      await action();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "The ready check could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      title="Ready check"
      backLink={
        <Link to="/job/$jobId" params={{ jobId }} className={headerBackClass}>
          <ArrowLeft className="size-5" /> {jobCode(job)}
        </Link>
      }
    >
      {job.cancellation && <CancelNotice cancellation={job.cancellation} />}
      {job.cancellation && (
        <p className="rounded-2xl border border-cancel-border bg-cancel-surface p-4 font-bold text-cancel-foreground">
          This job was cancelled. Do not start work or complete the ready check.
        </p>
      )}
      <section className="rounded-3xl border border-border bg-card shadow-card p-5">
        <div className="flex items-center gap-3">
          <ClipboardCheck className="size-7 text-foreground" />
          <div>
            <p className="font-display text-xl">{job.project}</p>
            <p className="text-sm font-medium text-muted-foreground">
              Confirm everything before starting
            </p>
          </div>
        </div>
      </section>

      {groupedItems.map((group) => (
        <section key={group.kind} className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            {group.label}
          </h2>
          {group.items.map((item) => {
            const status: ReadyCheckStatus =
              item.locationStatus === "available"
                ? "available"
                : item.locationStatus === "missing"
                  ? "missing"
                  : "unknown";
            return (
              <div
                key={item.id}
                className={`rounded-3xl border p-4 ${status === "available" ? "border-success bg-card" : status === "missing" ? "border-change bg-change-surface" : "border-border bg-card"}`}
              >
                <div className="flex items-start gap-3">
                  {status === "available" ? (
                    <CheckCircle2 className="mt-1 size-6 shrink-0 text-success" />
                  ) : status === "missing" ? (
                    <AlertTriangle className="mt-1 size-6 shrink-0 text-change" />
                  ) : (
                    <ClipboardCheck className="mt-1 size-6 shrink-0 text-muted-foreground" />
                  )}
                  <p className="min-w-0 flex-1 text-lg font-bold">{item.label}</p>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {(["unknown", "available", "missing"] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      disabled={saving || Boolean(job.cancellation)}
                      onClick={() => void save(() => updateRequiredItem(job.id, item.id, option))}
                      className={`min-h-tap rounded-2xl px-2 text-sm font-bold ${status === option ? (option === "available" ? "bg-success text-success-foreground" : option === "missing" ? "bg-change text-change-foreground" : "bg-secondary text-secondary-foreground") : "bg-muted text-muted-foreground"}`}
                    >
                      {option === "unknown"
                        ? "Not checked"
                        : option === "available"
                          ? "On site"
                          : "Missing"}
                    </button>
                  ))}
                </div>
                {status === "missing" && item.kind !== "personnel" && !job.cancellation && (
                  <QuickOrder job={job} part={item.label} />
                )}
              </div>
            );
          })}
        </section>
      ))}

      <section
        className={`rounded-3xl border p-5 ${job.workspaceAvailable ? "border-success bg-card" : "border-change bg-change-surface"}`}
      >
        <div className="flex items-center gap-3">
          {job.workspaceAvailable ? (
            <CheckCircle2 className="size-6 text-success" />
          ) : (
            <AlertTriangle className="size-6 text-change" />
          )}
          <div className="flex-1">
            <h2 className="text-lg font-bold">Workspace</h2>
            <p className="text-sm font-medium text-muted-foreground">
              {job.workspaceAvailable ? "Workspace available" : "Workspace not available"}
            </p>
          </div>
          <button
            type="button"
            disabled={saving || Boolean(job.cancellation)}
            role="switch"
            aria-checked={job.workspaceAvailable}
            onClick={() =>
              void save(() => updateWorkspaceAvailability(job.id, !job.workspaceAvailable))
            }
            className={`min-h-tap rounded-2xl px-4 text-sm font-bold ${job.workspaceAvailable ? "bg-success text-success-foreground" : "bg-change text-change-foreground"}`}
          >
            {job.workspaceAvailable ? "Available" : "Not available"}
          </button>
        </div>
      </section>

      <section
        className={`rounded-3xl border p-5 ${summary.ready ? "border-success bg-card" : "border-change bg-change-surface"}`}
        aria-live="polite"
      >
        <p className="text-lg font-bold">{summary.ready ? "Ready to work" : "Not ready yet"}</p>
        <p className="mt-1 text-sm font-medium text-muted-foreground">
          {summary.ready
            ? "All checks are complete."
            : `${summary.checkedItems} of ${summary.totalItems} items confirmed${summary.missingItems ? ` · ${summary.missingItems} missing` : ""}.`}
        </p>
        <FieldButton
          className="mt-4"
          variant={summary.ready ? "success" : "change"}
          disabled={
            !summary.ready || saving || job.status === "ready" || Boolean(job.cancellation)
          }
          onClick={() => void save(() => markJobReady(job.id))}
        >
          {job.status === "ready" ? (
            <>
              <CheckCircle2 className="size-6" /> Ready confirmed
            </>
          ) : (
            <>
              <ClipboardCheck className="size-6" /> Mark job ready
            </>
          )}
        </FieldButton>
      </section>
      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-change bg-change-surface p-4 font-semibold text-change-foreground"
        >
          {error}
        </p>
      )}
    </AppShell>
  );
}

/** For a missing item: order it in one tap, or show the order that is already open for it. */
function QuickOrder({ job, part }: { job: Job; part: string }) {
  const { orderPart, technicianId } = useTechnician();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const existing = openPartOrders(job).find(
    (order) => order.part.trim().toLowerCase() === part.trim().toLowerCase(),
  );

  if (existing) {
    return (
      <p className="mt-3 flex items-center gap-2 rounded-2xl border border-input bg-accent px-4 py-3 text-sm font-bold">
        <Package className="size-5 shrink-0" />
        <span>
          {PART_ORDER_STATUS_LABELS[existing.status]} · {partOrderCode(job, existing)}
        </span>
      </p>
    );
  }

  return (
    <div className="mt-3">
      <FieldButton
        variant="change"
        className="text-base"
        disabled={saving}
        onClick={async () => {
          setSaving(true);
          setError(null);
          try {
            await orderPart(job.id, {
              part,
              quantity: 1,
              note: "Missing during ready check",
              requestedBy: technicianId,
            });
          } catch (err) {
            setError(err instanceof Error ? err.message : "The part could not be ordered.");
          } finally {
            setSaving(false);
          }
        }}
      >
        <Package className="size-5" />
        {saving ? "Ordering…" : "Order this part"}
      </FieldButton>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-cancel-foreground">
          {error}
        </p>
      )}
    </div>
  );
}
