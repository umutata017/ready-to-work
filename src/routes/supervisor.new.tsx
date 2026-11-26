import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { AppShell, headerBackClass } from "@/components/field/AppShell";
import { JobForm, emptyJobInput } from "@/components/field/JobForm";
import { useTechnician } from "@/state/technician";

export const Route = createFileRoute("/supervisor/new")({
  head: () => ({
    meta: [
      { title: "New job — AdvantiQ" },
      { name: "description", content: "Create and assign an AdvantiQ technician job." },
      { property: "og:title", content: "New job — AdvantiQ" },
      { property: "og:description", content: "Create and assign an AdvantiQ technician job." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewJob,
});
function NewJob() {
  const { createJob } = useTechnician();
  const navigate = useNavigate();
  return (
    <AppShell
      title="New job"
      subtitle="Plan a job and assign a technician"
      wide
      backLink={
        <Link to="/supervisor" className={headerBackClass}>
          <ArrowLeft className="size-5" /> Jobs
        </Link>
      }
    >
      <JobForm
        initial={emptyJobInput}
        onSave={async (input) => {
          const job = await createJob(input);
          await navigate({ to: "/supervisor/job/$jobId", params: { jobId: job.id } });
        }}
      />
    </AppShell>
  );
}
