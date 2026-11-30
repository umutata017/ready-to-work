import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useSupervisorNav } from "@/components/field/AppNav";
import { AppShell } from "@/components/field/AppShell";
import { PartsOverview } from "@/components/field/PartsOverview";
import { PartsViewTabs, StockPanel, parsePartsView } from "@/components/field/StockPanel";
import { useTechnician } from "@/state/technician";

export const Route = createFileRoute("/supervisor/parts")({
  validateSearch: parsePartsView,
  head: () => ({
    meta: [
      { title: "Parts — AdvantiQ" },
      { name: "description", content: "All part orders across jobs, and the warehouse stock." },
    ],
  }),
  component: SupervisorParts,
});

function SupervisorParts() {
  const { view = "orders" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { jobs } = useTechnician();
  const nav = useSupervisorNav();
  return (
    <AppShell
      title="Parts"
      subtitle={view === "stock" ? "Warehouse stock: amounts and locations" : "Requests from technicians, across all jobs"}
      nav={{ items: nav }}
    >
      <PartsViewTabs
        view={view}
        onChange={(next) => void navigate({ search: next === "stock" ? { view: "stock" } : {}, replace: true })}
      />
      {view === "stock" ? <StockPanel role="supervisor" /> : <PartsOverview jobs={jobs} role="supervisor" />}
    </AppShell>
  );
}
