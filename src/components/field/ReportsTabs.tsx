import { Link } from "@tanstack/react-router";
import { BookOpenText, ClipboardList } from "lucide-react";
import { cn } from "@/lib/utils";

/** Switch between the report inbox and the per-technician logbook (both under the Reports tab). */
export function ReportsTabs({ current }: { current: "reports" | "logbook" }) {
  const tabs = [
    { key: "reports", label: "Reports", icon: ClipboardList, to: "/supervisor/reports" },
    { key: "logbook", label: "Logbook", icon: BookOpenText, to: "/supervisor/logbook" },
  ] as const;
  return (
    <nav aria-label="Reports or logbook" className="inline-flex rounded-xl border border-border bg-card p-1 shadow-card">
      {tabs.map(({ key, label, icon: Icon, to }) => (
        <Link
          key={key}
          to={to}
          aria-current={current === key ? "page" : undefined}
          className={cn(
            "inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition",
            current === key ? "bg-brand-ink text-white shadow-card" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-4" aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}
