import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/components/field/AppShell";
import { ClashNotice } from "@/components/field/ClashNotice";
import { upcomingClashes } from "@/data/planning";
import { FieldLabel, FieldSelect } from "@/components/field/inputs";
import { useSupervisorNav } from "@/components/field/AppNav";
import { Schedule } from "@/components/field/Schedule";
import { isAssigned, technicians } from "@/data/jobs";
import { displayStatus } from "@/data/store";
import { useTechnician } from "@/state/technician";

export const Route = createFileRoute("/supervisor/planning")({
  head: () => ({
    meta: [
      { title: "Planning — AdvantiQ" },
      { name: "description", content: "Week planning for all technicians, with double bookings flagged." },
    ],
  }),
  component: SupervisorPlanning,
});

function SupervisorPlanning() {
  const { jobs, openUpdate } = useTechnician();
  const [technician, setTechnician] = useState("all");
  const nav = useSupervisorNav();
  const shown = jobs.filter((job) => technician === "all" || isAssigned(job, technician));

  return (
    <AppShell
      title="Planning"
      subtitle="Everyone&apos;s jobs on the calendar, with double bookings flagged"
      nav={{ items: nav }}
    >
      <label className="block sm:max-w-xs">
        <FieldLabel>Technician</FieldLabel>
        <FieldSelect value={technician} onChange={(e) => setTechnician(e.target.value)}>
          <option value="all">All technicians</option>
          {technicians.map((tech) => (
            <option key={tech.id} value={tech.id}>
              {tech.name}
            </option>
          ))}
        </FieldSelect>
      </label>
      <ClashNotice pairs={upcomingClashes(shown)} role="supervisor" />
      <Schedule
        jobs={shown}
        statusOf={(job) => displayStatus(job, Boolean(openUpdate(job)))}
        detailPath="/supervisor/job/$jobId"
        supervisor
      />
    </AppShell>
  );
}
