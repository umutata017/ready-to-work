import { CalendarDays, List } from "lucide-react";
import { useState } from "react";
import type { Job } from "@/data/jobs";
import { startOfDay, startOfMonth, startOfWeek } from "@/data/planning";
import type { DisplayStatus } from "@/data/store";
import { cn } from "@/lib/utils";
import { Agenda } from "./Agenda";
import { MonthCalendar } from "./MonthCalendar";

type View = "month" | "week";

/** The planning screen body: a month calendar (default) or the week list, for technician and supervisor. */
export function Schedule({
  jobs,
  statusOf,
  detailPath,
  supervisor = false,
}: {
  jobs: Job[];
  statusOf: (job: Job) => DisplayStatus;
  detailPath: "/job/$jobId" | "/supervisor/job/$jobId";
  supervisor?: boolean;
}) {
  const [view, setView] = useState<View>("month");
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState(() => startOfDay(new Date()));
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));

  const options: { key: View; label: string; icon: typeof List }[] = [
    { key: "month", label: "Month", icon: CalendarDays },
    { key: "week", label: "Week list", icon: List },
  ];

  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="Calendar view" className="inline-flex rounded-xl border border-border bg-card p-1 shadow-card">
        {options.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={view === key}
            onClick={() => {
              setView(key);
              // Keep both views on the same place in time.
              if (key === "week") setWeekStart(startOfWeek(selected));
            }}
            className={cn(
              "inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition",
              view === key ? "bg-brand-ink text-white shadow-card" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {view === "month" ? (
        <MonthCalendar
          jobs={jobs}
          month={month}
          onMonthChange={(next) => {
            setMonth(next);
            // Show the first day of the new month, or today when coming back to this month.
            const today = new Date();
            setSelected(next.getMonth() === today.getMonth() && next.getFullYear() === today.getFullYear() ? startOfDay(today) : next);
          }}
          selected={selected}
          onSelect={(day) => {
            setSelected(day);
            if (day.getMonth() !== month.getMonth() || day.getFullYear() !== month.getFullYear()) setMonth(startOfMonth(day));
          }}
          statusOf={statusOf}
          detailPath={detailPath}
          supervisor={supervisor}
        />
      ) : (
        <Agenda
          jobs={jobs}
          weekStart={weekStart}
          onWeekChange={setWeekStart}
          statusOf={statusOf}
          detailPath={detailPath}
          supervisor={supervisor}
        />
      )}
    </div>
  );
}
