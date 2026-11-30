import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useTechnicianNav } from "@/components/field/AppNav";
import { AppShell } from "@/components/field/AppShell";
import { PartsOverview } from "@/components/field/PartsOverview";
import { PartsViewTabs, StockPanel, parsePartsView } from "@/components/field/StockPanel";
import { isAssigned } from "@/data/jobs";
import { useTechnician } from "@/state/technician";

export const Route = createFileRoute("/parts")({
  validateSearch: parsePartsView,
  head: () => ({
    meta: [
      { title: "My parts — AdvantiQ" },
      { name: "description", content: "Parts ordered for the technician's jobs, and what is in the warehouse." },
    ],
  }),
  component: TechnicianParts,
});

function TechnicianParts() {
  const { view = "orders" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { jobs, technicianId } = useTechnician();
  const nav = useTechnicianNav();
  return (
    <AppShell
      title="Parts"
      subtitle={view === "stock" ? "What is in stock and where to find it" : "Orders for your jobs and where they are"}
      nav={{ items: nav }}
    >
      <PartsViewTabs
        view={view}
        onChange={(next) => void navigate({ search: next === "stock" ? { view: "stock" } : {}, replace: true })}
      />
      {view === "stock" ? (
        <StockPanel role="technician" />
      ) : (
        <PartsOverview jobs={jobs.filter((job) => isAssigned(job, technicianId))} role="technician" />
      )}
    </AppShell>
  );
}
