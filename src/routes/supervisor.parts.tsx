import { createFileRoute } from "@tanstack/react-router";
import { useSupervisorNav } from "@/components/field/AppNav";
import { AppShell } from "@/components/field/AppShell";
import { PartsOverview } from "@/components/field/PartsOverview";
import { useTechnician } from "@/state/technician";

export const Route = createFileRoute("/supervisor/parts")({
  head: () => ({
    meta: [
      { title: "Parts — AdvantiQ" },
      { name: "description", content: "All part orders across jobs: to order, on the way and delivered." },
    ],
  }),
  component: SupervisorParts,
});

function SupervisorParts() {
  const { jobs } = useTechnician();
  const nav = useSupervisorNav();
  return (
    <AppShell title="Parts" subtitle="Requests from technicians, across all jobs" nav={{ items: nav }}>
      <PartsOverview jobs={jobs} role="supervisor" />
    </AppShell>
  );
}
