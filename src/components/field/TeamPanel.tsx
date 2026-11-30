import { CheckCircle2, CircleDashed, Flag, PencilLine } from "lucide-react";
import { useState } from "react";
import { technicianName, type Job } from "@/data/jobs";
import { formatTime, latestReports, type JobReport } from "@/data/store";
import { cn } from "@/lib/utils";
import { useTechnician } from "@/state/technician";
import { FieldButton } from "./FieldButton";

/**
 * Team job: everyone is equal and does their own part. Shows who has finished their part
 * (report handed in), and lets someone whose part is done close the whole job.
 * Only shown when more than one technician is on the job.
 */
export function TeamPanel({ job, reports, me }: { job: Job; reports: JobReport[]; me?: string | undefined }) {
  const { completeJob } = useTechnician();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (job.technicianIds.length < 2) return null;

  // The latest part counts: back for extra work means not done again until that report is in.
  const reportOf = (id: string) => latestReports(reports).find((report) => report.technicianId === id);
  const partDone = (id: string) => {
    const status = reportOf(id)?.status;
    return status === "submitted" || status === "reviewed";
  };
  const stillWorking = job.technicianIds.filter((id) => !partDone(id));
  const done = job.status === "done";
  const canClose = Boolean(me && !done && !job.cancellation && partDone(me));

  return (
    <section aria-label="Team" className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Team</h2>
      <div className="rounded-2xl border border-border bg-card shadow-card">
        <ul className="divide-y divide-border">
          {job.technicianIds.map((id) => {
            const report = reportOf(id);
            const finished = partDone(id);
            return (
              <li key={id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0 font-semibold">
                  {technicianName(id)}
                  {id === me && <span className="ml-1.5 text-sm font-medium text-muted-foreground">(you)</span>}
                </span>
                <span
                  className={cn(
                    "flex shrink-0 items-center gap-1.5 text-sm font-semibold",
                    finished ? "text-success" : "text-muted-foreground",
                  )}
                >
                  {finished ? (
                    <CheckCircle2 className="size-4" aria-hidden />
                  ) : report ? (
                    <PencilLine className="size-4" aria-hidden />
                  ) : (
                    <CircleDashed className="size-4" aria-hidden />
                  )}
                  {finished
                    ? `Part done${report?.submittedAt ? ` · ${formatTime(report.submittedAt)}` : ""}`
                    : report
                      ? "Writing report"
                      : "Not finished yet"}
                </span>
              </li>
            );
          })}
        </ul>

        {done ? (
          <p className="flex items-center gap-2 border-t border-border px-4 py-3 text-sm font-semibold text-success">
            <Flag className="size-4 shrink-0" aria-hidden />
            Whole job completed
            {job.completedBy ? ` by ${technicianName(job.completedBy)}` : ""}
            {job.completedAt ? ` · ${formatTime(job.completedAt)}` : ""}
          </p>
        ) : (
          canClose && (
            <div className="space-y-2 border-t border-border p-4">
              {confirming ? (
                <>
                  <p className="text-sm font-semibold">
                    {stillWorking.length === 0
                      ? "Everyone has finished their part. Mark the whole job done?"
                      : `Still working: ${stillWorking.map(technicianName).join(", ")}. Mark the whole job done anyway?`}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <FieldButton
                      variant="success"
                      className="text-base"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        setError(null);
                        try {
                          await completeJob(job.id);
                          setConfirming(false);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : "The job could not be completed.");
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <Flag className="size-5" />
                      {busy ? "Saving…" : "Yes, the whole job is done"}
                    </FieldButton>
                    <FieldButton variant="tile" className="min-h-tap flex-row text-base" onClick={() => setConfirming(false)}>
                      Not yet
                    </FieldButton>
                  </div>
                </>
              ) : (
                <FieldButton variant="tile" className="min-h-tap flex-row text-base" onClick={() => setConfirming(true)}>
                  <Flag className="size-5" />
                  Mark whole job done
                </FieldButton>
              )}
              <p className="text-sm font-medium text-muted-foreground">
                Your part is done. The last one to finish closes the job.
              </p>
              {error && (
                <p role="alert" className="text-sm font-semibold text-cancel-foreground">
                  {error}
                </p>
              )}
            </div>
          )
        )}
      </div>
    </section>
  );
}
