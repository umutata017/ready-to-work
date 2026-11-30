import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/field/AppShell";
import { ClashNotice } from "@/components/field/ClashNotice";
import { upcomingClashes } from "@/data/planning";
import { useTechnicianNav } from "@/components/field/AppNav";
import { Schedule } from "@/components/field/Schedule";
import { displayStatus } from "@/data/store";
import { isAssigned } from "@/data/jobs";
import { useTechnician } from "@/state/technician";

export const Route = createFileRoute("/planning")({
  head: () => ({
    meta: [
      { title: "My planning — AdvantiQ" },
      { name: "description", content: "The technician's jobs on a month calendar or as a week list." },
    ],
  }),
  component: TechnicianPlanning,
});

function TechnicianPlanning() {
  const { technicianId, jobs, openUpdate } = useTechnician();
  const nav = useTechnicianNav();
  const myJobs = jobs.filter((job) => isAssigned(job, technicianId));

  return (
    <AppShell
      title="My planning"
      subtitle="Your jobs on the calendar"
      nav={{ items: nav }}
    >
      <ClashNotice pairs={upcomingClashes(myJobs)} role="technician" />
      <Schedule
        jobs={myJobs}
        statusOf={(job) => displayStatus(job, Boolean(openUpdate(job)))}
        detailPath="/job/$jobId"
      />
    </AppShell>
  );
}
