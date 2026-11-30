import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft, CheckCircle2, ClipboardCheck, Download, FileText, Package } from "lucide-react";
import { StockLine } from "@/components/field/StockPanel";
import { useState } from "react";
import { AppShell, headerBackClass } from "@/components/field/AppShell";
import { CancelNotice } from "@/components/field/CancelNotice";
import { FieldButton } from "@/components/field/FieldButton";
import { jobCode, PART_ORDER_STATUS_LABELS, partOrderCode, openPartOrders, workspaceState, type Job } from "@/data/jobs";
import { WorkspaceLine } from "@/components/field/WorkspacePanel";
import { currentDocuments, directlyReplaced, documentVersion } from "@/data/documents";
import { jobFileDownloadUrl, readyCheckSummary, type ReadyCheckStatus } from "@/data/store";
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
  const { getJob, hydrated, updateRequiredItem, setWorkspace, markJobReady, confirmDocument } = useTechnician();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const job = getJob(jobId);

  if (!job && !hydrated) return <AppShell title="Loading ready check…" />;
  if (!job) throw notFound();

  const summary = readyCheckSummary(job);
  const workspace = workspaceState(job);
  // Documents that replaced older ones: the technician confirms having the new version.
  const updatedDocuments = currentDocuments(job).filter((doc) => directlyReplaced(job, doc.id).length > 0);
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
                  <div className="min-w-0 flex-1">
                    <p className="text-lg font-bold">{item.label}</p>
                    <StockLine item={item} className="mt-0.5 text-sm" />
                  </div>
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

      {updatedDocuments.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">New document versions</h2>
          {updatedDocuments.map((doc) => {
            const confirmed = Boolean(doc.document.confirmedAt);
            const replaced = directlyReplaced(job, doc.id);
            return (
              <div
                key={doc.id}
                className={`rounded-3xl border p-4 ${confirmed ? "border-success bg-card" : "border-change bg-change-surface"}`}
              >
                <div className="flex items-start gap-3">
                  {confirmed ? (
                    <CheckCircle2 className="mt-1 size-6 shrink-0 text-success" />
                  ) : (
                    <FileText className="mt-1 size-6 shrink-0 text-change" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-lg font-bold">
                      {doc.document.title} · v{documentVersion(job, doc.id)}
                    </p>
                    <p className="text-sm font-semibold text-change-foreground">
                      Outdated, don’t use: {replaced.map((r) => r.document.title).join(", ")}
                    </p>
                    {doc.document.changeNote && (
                      <p className="text-sm font-medium text-muted-foreground">“{doc.document.changeNote}”</p>
                    )}
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void save(async () => {
                        window.location.href = await jobFileDownloadUrl(doc);
                      })
                    }
                    className="inline-flex min-h-tap items-center gap-1.5 rounded-2xl bg-muted px-4 text-sm font-bold text-foreground"
                  >
                    <Download className="size-4" /> Open
                  </button>
                  <button
                    type="button"
                    disabled={saving || Boolean(job.cancellation)}
                    aria-pressed={confirmed}
                    onClick={() => void save(() => confirmDocument(doc.id, !confirmed))}
                    className={`min-h-tap rounded-2xl px-3 text-sm font-bold ${confirmed ? "bg-success text-success-foreground" : "bg-brand-ink text-white shadow-card"}`}
                  >
                    {confirmed ? "I have the new version" : "Confirm I have the new version"}
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      <section
        className={`rounded-3xl border p-5 ${workspace === "free" ? "border-success bg-card" : workspace === "not-free" ? "border-change bg-change-surface" : "border-border bg-card"}`}
      >
        <h2 className="text-lg font-bold">Workspace</h2>
        <WorkspaceLine job={job} className="mt-2" />
        <p className="mt-3 text-sm font-medium text-muted-foreground">Is the workspace available and reachable now?</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(["free", "not-free"] as const).map((option) => (
            <button
              key={option}
              type="button"
              disabled={saving || Boolean(job.cancellation)}
              aria-pressed={workspace === option}
              onClick={() => void save(() => setWorkspace(job.id, option))}
              className={`min-h-tap rounded-2xl px-2 text-sm font-bold ${workspace === option ? (option === "free" ? "bg-success text-success-foreground" : "bg-cancel-foreground text-white") : "bg-muted text-muted-foreground"}`}
            >
              {option === "free" ? "Available" : "Not available"}
            </button>
          ))}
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
            : `${summary.checkedItems} of ${summary.totalItems} items confirmed${summary.missingItems ? ` · ${summary.missingItems} missing` : ""}${workspace === "not-free" ? " · workspace not available" : workspace === "unconfirmed" ? " · workspace not confirmed" : ""}${summary.unconfirmedDocuments ? ` · ${summary.unconfirmedDocuments} new ${summary.unconfirmedDocuments === 1 ? "version" : "versions"} to confirm` : ""}.`}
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
