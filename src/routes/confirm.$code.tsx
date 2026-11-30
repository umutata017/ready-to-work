import { createFileRoute } from "@tanstack/react-router";
import { CalendarClock, CheckCircle2, MapPin, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/field/AppShell";
import { FieldButton } from "@/components/field/FieldButton";
import { TextInput } from "@/components/field/inputs";
import { formatClock, formatLongDay, isSameDay } from "@/data/planning";
import { answerWorkspaceRequest, getWorkspaceRequest, type WorkspaceRequest } from "@/data/store";

export const Route = createFileRoute("/confirm/$code")({
  head: () => ({
    meta: [
      { title: "Confirm workspace — AdvantiQ" },
      { name: "description", content: "Tell the technician whether the workspace is available at the planned time." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ConfirmWorkspace,
});

/**
 * Opened by the site contact from a WhatsApp or text message. No login: the random code
 * in the link only gives access to this one question for this one job.
 */
function ConfirmWorkspace() {
  const { code } = Route.useParams();
  const [request, setRequest] = useState<WorkspaceRequest | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [answering, setAnswering] = useState<"not-free" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);

  async function load() {
    try {
      setRequest((await getWorkspaceRequest(code)) ?? null);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "The question could not be loaded.");
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  async function answer(free: boolean) {
    setBusy(true);
    setError(null);
    try {
      await answerWorkspaceRequest(code, free, free ? undefined : note);
      await load();
      setAnswered(true);
      setAnswering(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your answer could not be sent. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (loadError) {
    return (
      <AppShell title="Confirm workspace">
        <p role="alert" className="rounded-2xl border border-cancel-border bg-cancel-surface p-5 font-semibold text-cancel-foreground">
          {loadError}
        </p>
      </AppShell>
    );
  }
  if (request === undefined) return <AppShell title="Loading…" />;
  if (request === null) {
    return (
      <AppShell title="Link not valid">
        <p className="rounded-2xl border border-border bg-card p-5 font-medium shadow-card">
          This link is not valid any more. Please contact the company that sent it.
        </p>
      </AppShell>
    );
  }

  const start = request.schedule ? new Date(request.schedule.start) : undefined;
  const end = request.schedule ? new Date(request.schedule.end) : undefined;
  const state = request.workspace.state;

  return (
    <AppShell title="Is the workspace available?" subtitle={request.siteContactName ? `For ${request.siteContactName}` : undefined}>
      <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-card">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Job</p>
          <p className="text-lg font-semibold leading-snug">{request.project}</p>
          <p className="font-medium text-muted-foreground">{request.customer}</p>
        </div>
        {start && end && (
          <p className="flex items-start gap-2 rounded-xl bg-accent p-4 ring-1 ring-inset ring-border">
            <CalendarClock className="mt-0.5 size-5 shrink-0 text-brand-ink" aria-hidden />
            <span>
              <span className="block font-semibold">
                {isSameDay(start, end) ? formatLongDay(start) : `${formatLongDay(start)} – ${formatLongDay(end)}`}
              </span>
              <span className="text-2xl font-bold tabular-nums">
                {formatClock(start)} – {formatClock(end)}
              </span>
              {!isSameDay(start, end) && <span className="block text-sm font-medium text-muted-foreground">Each day</span>}
            </span>
          </p>
        )}
        <p className="flex items-start gap-2 font-semibold">
          <MapPin className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          {request.address}
        </p>
      </section>

      {request.cancelled ? (
        <p className="rounded-2xl border border-border bg-card p-5 font-medium shadow-card">
          This job was cancelled. No answer is needed.
        </p>
      ) : (
        <>
          {(answered || state !== "unconfirmed") && (
            <section
              aria-live="polite"
              className={
                state === "free"
                  ? "rounded-2xl border border-success bg-card p-5 shadow-card"
                  : "rounded-2xl border border-cancel-border bg-cancel-surface p-5 shadow-card"
              }
            >
              <p className={`flex items-center gap-2 text-lg font-bold ${state === "free" ? "text-success" : "text-cancel-foreground"}`}>
                {state === "free" ? <CheckCircle2 className="size-6" aria-hidden /> : <XCircle className="size-6" aria-hidden />}
                {state === "free" ? "Confirmed: the workspace is available" : "Noted: the workspace is not available"}
              </p>
              {request.workspace.note && <p className="mt-1 font-medium">“{request.workspace.note}”</p>}
              <p className="mt-2 text-sm font-medium text-muted-foreground">
                {answered ? "Thank you. The planner and technician can see your answer now." : "You can change your answer below if anything changes."}
              </p>
            </section>
          )}

          <section className="space-y-3">
            <p className="font-semibold">
              Will the workspace be available and reachable for the technician at this time?
            </p>
            {answering === "not-free" ? (
              <div className="space-y-3 rounded-2xl border border-cancel-border bg-cancel-surface p-4">
                <label className="block text-sm font-semibold text-cancel-foreground">
                  What is in the way? (optional)
                  <TextInput
                    className="mt-1"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Painters still working until Friday"
                  />
                </label>
                <FieldButton variant="danger" disabled={busy} onClick={() => void answer(false)}>
                  <XCircle className="size-5" /> {busy ? "Sending…" : "Send: not available"}
                </FieldButton>
                <FieldButton variant="tile" className="min-h-tap flex-row text-base" onClick={() => setAnswering(null)}>
                  Back
                </FieldButton>
              </div>
            ) : (
              <div className="grid gap-3">
                <FieldButton variant="success" disabled={busy} onClick={() => void answer(true)}>
                  <CheckCircle2 className="size-5" /> {busy ? "Sending…" : "Yes, it’s available"}
                </FieldButton>
                <FieldButton variant="tile" className="min-h-tap flex-row text-base" onClick={() => setAnswering("not-free")}>
                  <XCircle className="size-5" /> No, it’s not available
                </FieldButton>
              </div>
            )}
            {error && (
              <p role="alert" className="font-semibold text-cancel-foreground">
                {error}
              </p>
            )}
          </section>
        </>
      )}
    </AppShell>
  );
}
