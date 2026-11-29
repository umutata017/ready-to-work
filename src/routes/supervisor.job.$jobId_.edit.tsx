import { Link, createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { AppShell, headerBackClass } from "@/components/field/AppShell";
import { JobForm } from "@/components/field/JobForm";
import { jobCode, workspaceState } from "@/data/jobs";
import { scheduleDraftFromJob } from "@/data/planning";
import { useTechnician } from "@/state/technician";

export const Route = createFileRoute("/supervisor/job/$jobId_/edit")({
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
  const { getJob, editJob, reassignJob, hydrated } = useTechnician();
  const navigate = useNavigate();
  const job = getJob(jobId);
  if (!hydrated) return <AppShell title="Loading job…" wide />;
  if (!job) throw notFound();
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
      <JobForm
        key={job.id}
        editing
        initial={{
          ...job,
          schedule: scheduleDraftFromJob(job),
          tasks: job.tasks.map((task) => task.label),
          workspace: workspaceState(job),
          siteContactName: job.siteContact?.name ?? "",
          siteContactPhone: job.siteContact?.phone ?? "",
        }}
        onSave={async (input, options) => {
          await editJob(jobId, input, options);
          await reassignJob(jobId, input.technicianIds, options);
          await navigate({ to: "/supervisor/job/$jobId", params: { jobId } });
        }}
      />
    </AppShell>
  );
}
