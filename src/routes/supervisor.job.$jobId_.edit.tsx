import { Link, createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ClipboardPlus } from "lucide-react";
import { useState } from "react";
import { latestReports } from "@/data/store";
import { AppShell, headerBackClass } from "@/components/field/AppShell";
import { JobForm } from "@/components/field/JobForm";
import { extraDaysLabel, jobCode, jobExtraWork, technicianName, workspaceState } from "@/data/jobs";
import { extendScheduleDraft, scheduleDraftFromJob } from "@/data/planning";
import { useTechnician } from "@/state/technician";

export const Route = createFileRoute("/supervisor/job/$jobId_/edit")({
  // ?extra=<request id>: plan extra work a technician asked for, by extending this job.
  validateSearch: (search: Record<string, unknown>): { extra?: string } =>
    typeof search.extra === "string" && search.extra ? { extra: search.extra } : {},
  head: ({ params }) => ({
    meta: [
      { title: `Edit job ${params.jobId} — AdvantiQ` },
      {
        name: "description",
        content: "Edit job requirements, reassign technicians and publish updates.",
      },
      { property: "og:title", content: `Edit job ${params.jobId} — AdvantiQ` },
      {
        property: "og:description",
        content: "Edit job requirements, reassign technicians and publish updates.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EditJob,
});
function EditJob() {
  const { jobId } = Route.useParams();
  const { extra } = Route.useSearch();
  const { getJob, editJob, reassignJob, planExtraWork, jobReports, hydrated } = useTechnician();
  // Technicians on the job who already handed in their report: does any of them do the extra work?
  const [comingBack, setComingBack] = useState<string[] | null>(null);
  const navigate = useNavigate();
  const job = getJob(jobId);
  if (!hydrated) return <AppShell title="Loading job…" wide />;
  if (!job) throw notFound();
  const request = extra ? jobExtraWork(job).find((r) => r.id === extra && !r.plannedAt) : undefined;
  const schedule = scheduleDraftFromJob(job);
  const reported = latestReports(jobReports(job.id))
    .filter((r) => r.status !== "draft" && job.technicianIds.includes(r.technicianId))
    .map((r) => r.technicianId);
  // The one who asked comes back by default when they said they can do it themselves.
  const selfDo = request?.needs ? /\b(me|myself|i|same)\b/i.test(request.needs) : false;
  const back = comingBack ?? (request && selfDo ? reported.filter((id) => id === request.by) : []);
  return (
    <AppShell
      title="Edit job"
      subtitle={job.project}
      wide
      backLink={
        <Link to="/supervisor/job/$jobId" params={{ jobId }} className={headerBackClass}>
          <ArrowLeft className="size-5" /> {jobCode(job)}
        </Link>
      }
    >
      {request && (
        <section className="rounded-2xl border border-change-border bg-change-surface p-5 shadow-card">
          <p className="flex items-center gap-2 font-semibold">
            <ClipboardPlus className="size-5 text-change" aria-hidden /> Extra work from {technicianName(request.by)}
          </p>
          <p className="mt-1 text-sm font-medium">
            {request.tasks.join(", ")} · {extraDaysLabel(request.extraDays)}
            {request.needs && ` · Needs: ${request.needs}`}
          </p>
          <p className="mt-2 text-sm font-medium text-change-foreground">
            The tasks are added below{request.extraDays ? " and the last day is moved" : ""}. Add the technician who should do it, check the
            clash warning, then save. Everyone on the job gets the update.
          </p>
          {reported.length > 0 && (
            <fieldset className="mt-3 space-y-2">
              <legend className="text-sm font-semibold">Does someone who already finished come back for it?</legend>
              {reported.map((id) => (
                <label
                  key={id}
                  className="flex min-h-tap cursor-pointer items-center gap-3 rounded-xl bg-card px-4 py-2 ring-1 ring-inset ring-border"
                >
                  <input
                    type="checkbox"
                    className="size-5 accent-success"
                    checked={back.includes(id)}
                    onChange={(e) => setComingBack(e.target.checked ? [...back, id] : back.filter((x) => x !== id))}
                  />
                  <span className="font-semibold">{technicianName(id)}</span>
                  <span className="text-sm font-medium text-muted-foreground">gets a second report to write</span>
                </label>
              ))}
            </fieldset>
          )}
        </section>
      )}
      <JobForm
        key={`${job.id}-${request?.id ?? ""}`}
        editing
        jobId={job.id}
        initial={{
          ...job,
          jobCategory: job.jobCategory ?? "other",
          schedule: request ? extendScheduleDraft(schedule, request.extraDays) : schedule,
          tasks: [...job.tasks.map((task) => task.label), ...(request?.tasks ?? [])],
          workspace: workspaceState(job),
          siteContactName: job.siteContact?.name ?? "",
          siteContactPhone: job.siteContact?.phone ?? "",
        }}
        onSave={async (input, options) => {
          await editJob(jobId, input, options);
          await reassignJob(jobId, input.technicianIds, options);
          if (request) {
            await planExtraWork(
              jobId,
              request.id,
              back.filter((id) => input.technicianIds.includes(id)),
            );
          }
          await navigate({ to: "/supervisor/job/$jobId", params: { jobId } });
        }}
      />
    </AppShell>
  );
}
