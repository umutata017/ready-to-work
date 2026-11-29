import { AlertTriangle, CheckCircle2, CircleHelp, Copy, MessageCircle, Phone, XCircle } from "lucide-react";
import { useState } from "react";
import { WORKSPACE_STATE_LABELS, workspaceState, type Job } from "@/data/jobs";
import {
  READINESS_LABELS,
  confirmLink,
  confirmMessage,
  whatsappLink,
  workspaceConfirmedLine,
  workspaceNotice,
  type ReadinessLevel,
} from "@/data/readiness";
import { cn } from "@/lib/utils";
import { useTechnician } from "@/state/technician";
import { FieldButton } from "./FieldButton";
import { TextInput } from "./inputs";

const LEVEL_STYLE: Record<ReadinessLevel, string> = {
  go: "bg-card text-success ring-success",
  check: "bg-change-soft text-change-foreground ring-change-border",
  "no-go": "bg-cancel-surface text-cancel-foreground ring-cancel-border",
};

/** Go / Check / No-go pill. */
export function ReadinessBadge({ level, className }: { level: ReadinessLevel; className?: string }) {
  const Icon = level === "go" ? CheckCircle2 : level === "check" ? CircleHelp : XCircle;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
        LEVEL_STYLE[level],
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {READINESS_LABELS[level]}
    </span>
  );
}

/** One line: is the workspace free, and who said so. */
export function WorkspaceLine({ job, className }: { job: Job; className?: string }) {
  const state = workspaceState(job);
  const confirmed = workspaceConfirmedLine(job);
  const Icon = state === "free" ? CheckCircle2 : state === "not-free" ? AlertTriangle : CircleHelp;
  return (
    <div className={cn("flex items-start gap-2 text-sm", className)}>
      <Icon
        className={cn(
          "mt-0.5 size-4 shrink-0",
          state === "free" ? "text-success" : state === "not-free" ? "text-cancel-foreground" : "text-change",
        )}
        aria-hidden
      />
      <p className="min-w-0">
        <span
          className={cn(
            "font-semibold",
            state === "free" ? "text-success" : state === "not-free" ? "text-cancel-foreground" : "text-change-foreground",
          )}
        >
          {state === "free" ? "Workspace available" : state === "not-free" ? "Workspace not available" : "Workspace not confirmed yet"}
        </span>
        {confirmed && <span className="block font-medium text-muted-foreground">{confirmed}</span>}
        {job.workspace?.note && <span className="block font-medium text-muted-foreground">“{job.workspace.note}”</span>}
      </p>
    </div>
  );
}

/**
 * Technician, at the top of the job: a clear stop when the workspace is not free, and a short
 * all-clear when it became free again and the technician has not marked that as seen yet.
 */
export function DontTravelNotice({ job }: { job: Job }) {
  const notice = workspaceNotice(job);
  if (!notice) return null;
  if (notice === "free-again") {
    const confirmed = workspaceConfirmedLine(job);
    return (
      <section
        role="status"
        className="rounded-2xl border border-success bg-card p-5 text-success shadow-card"
      >
        <p className="flex items-center gap-2 text-lg font-bold">
          <CheckCircle2 className="size-6 shrink-0" aria-hidden /> Workspace available again
        </p>
        {confirmed && <p className="mt-1 font-medium">{confirmed}</p>}
        {job.workspace?.note && <p className="mt-1 font-medium text-muted-foreground">“{job.workspace.note}”</p>}
        <p className="mt-2 text-sm font-medium text-muted-foreground">You can go as planned. Confirm with “Mark update as seen”.</p>
      </section>
    );
  }
  return (
    <section
      role="alert"
      className="rounded-2xl border border-cancel-border bg-cancel-surface p-5 text-cancel-foreground shadow-card"
    >
      <p className="flex items-center gap-2 text-lg font-bold">
        <XCircle className="size-6 shrink-0" aria-hidden /> Don’t travel yet: workspace not available
      </p>
      {job.workspace?.note && <p className="mt-1 font-medium">“{job.workspace.note}”</p>}
      <p className="mt-2 text-sm font-medium">Wait for the supervisor or call them before you go.</p>
    </section>
  );
}

/**
 * Supervisor: the workspace for this job, the site contact, and the ways to confirm it:
 * send the site contact a link (WhatsApp), or record a phone call.
 */
export function WorkspacePanel({ job }: { job: Job }) {
  const { setWorkspace } = useTechnician();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [reportingNotFree, setReportingNotFree] = useState(false);
  const [note, setNote] = useState("");
  const state = workspaceState(job);
  const closed = Boolean(job.cancellation) || job.status === "done" || typeof job.startedAt === "string";
  const tracked = job.workspace !== undefined;
  const link =
    job.confirmCode && typeof window !== "undefined" ? confirmLink(job.confirmCode, window.location.origin) : undefined;
  const contact = job.siteContact;

  async function save(next: "free" | "not-free", withNote?: string) {
    setBusy(true);
    setError(null);
    try {
      await setWorkspace(job.id, next, {
        by: "supervisor",
        note: withNote ?? (next === "free" ? "Confirmed by phone" : undefined),
      });
      setReportingNotFree(false);
      setNote("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The workspace could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Workspace" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Workspace</h2>
        <span
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
              state === "free"
                ? LEVEL_STYLE.go
                : state === "not-free"
                  ? LEVEL_STYLE["no-go"]
                  : LEVEL_STYLE.check,
            )}
          >
            {WORKSPACE_STATE_LABELS[state]}
          </span>
      </div>
      <div className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-card">
        <WorkspaceLine job={job} />

        {tracked && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
            <span className="font-medium text-muted-foreground">
              Site contact:{" "}
              <span className="font-semibold text-foreground">{contact?.name || "not set"}</span>
            </span>
            {contact?.phone && (
              <a
                href={`tel:${contact.phone}`}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 font-semibold text-brand-ink hover:bg-accent"
              >
                <Phone className="size-4" aria-hidden /> {contact.phone}
              </a>
            )}
          </div>
        )}

        {!closed && tracked && (
          <>
            {link && (
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                <FieldButton asChild className="text-base">
                  <a href={whatsappLink(confirmMessage(job, link), contact?.phone)} target="_blank" rel="noreferrer">
                    <MessageCircle className="size-5" />
                    Ask site contact via WhatsApp
                  </a>
                </FieldButton>
                <FieldButton
                  variant="tile"
                  className="min-h-tap flex-row text-base"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(link);
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 2500);
                    } catch {
                      setError(`Copy did not work. The link is: ${link}`);
                    }
                  }}
                >
                  <Copy className="size-5" />
                  {copied ? "Link copied" : "Copy link"}
                </FieldButton>
              </div>
            )}

            {reportingNotFree ? (
              <div className="space-y-2 rounded-xl bg-cancel-surface p-3">
                <label className="block text-sm font-semibold text-cancel-foreground">
                  Why is it not available? (optional)
                  <TextInput
                    className="mt-1"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Painters still working until Friday"
                  />
                </label>
                <div className="grid gap-2 sm:grid-cols-2">
                  <FieldButton variant="danger" className="text-base" disabled={busy} onClick={() => void save("not-free", note)}>
                    <XCircle className="size-5" /> {busy ? "Saving…" : "Mark not available"}
                  </FieldButton>
                  <FieldButton variant="tile" className="min-h-tap flex-row text-base" onClick={() => setReportingNotFree(false)}>
                    Cancel
                  </FieldButton>
                </div>
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {state !== "free" && (
                  <FieldButton variant="success" className="text-base" disabled={busy} onClick={() => void save("free")}>
                    <CheckCircle2 className="size-5" /> {busy ? "Saving…" : "Available: confirmed by phone"}
                  </FieldButton>
                )}
                {state !== "not-free" && (
                  <FieldButton variant="tile" className="min-h-tap flex-row text-base" onClick={() => setReportingNotFree(true)}>
                    <XCircle className="size-5" /> Not available
                  </FieldButton>
                )}
              </div>
            )}
          </>
        )}

        {!tracked && (
          <p className="text-sm font-medium text-muted-foreground">
            Run the workspace-confirmation migration to ask the site before the day.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm font-semibold text-cancel-foreground">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
