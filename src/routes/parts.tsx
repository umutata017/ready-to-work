import { createFileRoute } from "@tanstack/react-router";
import { useTechnicianNav } from "@/components/field/AppNav";
import { AppShell } from "@/components/field/AppShell";
import { PartsOverview } from "@/components/field/PartsOverview";
import { isAssigned } from "@/data/jobs";
import { useTechnician } from "@/state/technician";

export const Route = createFileRoute("/parts")({
  head: () => ({
    meta: [
      { title: "My parts — AdvantiQ" },
      { name: "description", content: "Parts ordered for the technician's jobs and where they are." },
    ],
  }),
  component: TechnicianParts,
});

function TechnicianParts() {
  const { jobs, technicianId } = useTechnician();
  const nav = useTechnicianNav();
  return (
    <AppShell title="Parts" subtitle="Orders for your jobs and where they are" nav={{ items: nav }}>
      <PartsOverview jobs={jobs.filter((job) => isAssigned(job, technicianId))} role="technician" />
    </AppShell>
  );
}
