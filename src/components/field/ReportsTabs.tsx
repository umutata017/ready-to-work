import { Link } from "@tanstack/react-router";
import { BookOpenText, ChartNoAxesColumn, ClipboardList } from "lucide-react";
import { cn } from "@/lib/utils";

/** Switch between reports, the per-technician logbook, and problem insights. */
export function ReportsTabs({ current }: { current: "reports" | "logbook" | "insights" }) {
  const tabs = [
    { key: "reports", label: "Reports", icon: ClipboardList, to: "/supervisor/reports" },
    { key: "logbook", label: "Logbook", icon: BookOpenText, to: "/supervisor/logbook" },
    { key: "insights", label: "Insights", icon: ChartNoAxesColumn, to: "/supervisor/insights" },
  ] as const;
  return (
    <nav
      aria-label="Reports, logbook, or insights"
      className="inline-flex rounded-xl border border-border bg-card p-1 shadow-card"
    >
      {tabs.map(({ key, label, icon: Icon, to }) => (
        <Link
          key={key}
          to={to}
          aria-current={current === key ? "page" : undefined}
          className={cn(
            "inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition",
            current === key
              ? "bg-brand-ink text-white shadow-card"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-4" aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}
