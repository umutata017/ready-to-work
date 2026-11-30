import { Link } from "@tanstack/react-router";
import { CalendarX2 } from "lucide-react";
import { jobCode, technicianName, type Job } from "@/data/jobs";
import { formatSchedule } from "@/data/planning";

/**
 * Planning clashes: the same technician has two jobs at the same time.
 * Supervisor: every clash, to fix in the planning. Technician: their own, to ask about.
 */
export function ClashNotice({ pairs, role }: { pairs: [Job, Job][]; role: "technician" | "supervisor" }) {
  if (pairs.length === 0) return null;
  const path = role === "supervisor" ? "/supervisor/job/$jobId" : "/job/$jobId";
  return (
    <section role="alert" className="rounded-2xl border border-change-border bg-change-surface p-5 shadow-card">
      <p className="flex items-center gap-2 text-base font-semibold">
        <CalendarX2 className="size-5 shrink-0 text-change" aria-hidden />
        {role === "supervisor"
          ? `${pairs.length} planning ${pairs.length === 1 ? "clash" : "clashes"}`
          : pairs.length === 1
            ? "Two of your jobs are planned at the same time"
            : `${pairs.length} of your jobs overlap`}
      </p>
      <ul className="mt-3 space-y-3">
        {pairs.map(([a, b]) => {
          const shared = a.technicianIds.filter((id) => b.technicianIds.includes(id));
          return (
            <li key={`${a.id}-${b.id}`} className="rounded-xl bg-card/70 p-3 text-sm ring-1 ring-inset ring-change-border">
              {role === "supervisor" && (
                <p className="font-semibold text-change-foreground">{shared.map(technicianName).join(", ")}</p>
              )}
              {[a, b].map((job) => (
                <Link
                  key={job.id}
                  to={path}
                  params={{ jobId: job.id }}
                  className="mt-1 flex min-h-10 flex-col justify-center rounded-lg px-1 hover:bg-card"
                >
                  <span className="font-semibold text-brand-ink">
                    {jobCode(job)} · {job.project}
                  </span>
                  <span className="font-medium text-muted-foreground">{formatSchedule(job.schedule!)}</span>
                </Link>
              ))}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm font-medium text-change-foreground">
        {role === "supervisor"
          ? "Move one of the jobs or give it to another technician."
          : "Ask the supervisor which one comes first."}
      </p>
    </section>
  );
}
