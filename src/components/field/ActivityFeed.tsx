import {
  ArrowRight,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  DoorOpen,
  Eye,
  FileText,
  FileUp,
  ClipboardPlus,
  ImagePlus,
  ListChecks,
  Package,
  PackageCheck,
  PencilLine,
  PlayCircle,
  PlusCircle,
  TriangleAlert,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { buildActivity, formatActivityTime, type ActivityIcon, type ActivityItem, type ActivityTone } from "@/data/activity";
import type { Job } from "@/data/jobs";
import type { JobReport } from "@/data/store";
import { cn } from "@/lib/utils";
import { SectionTitle } from "./JobSections";

const ICONS: Record<ActivityIcon, LucideIcon> = {
  created: PlusCircle,
  edited: PencilLine,
  assigned: UserRound,
  ready: ClipboardCheck,
  started: PlayCircle,
  cancelled: Ban,
  workspace: DoorOpen,
  seen: Eye,
  report: FileText,
  reviewed: CheckCircle2,
  part: Package,
  delivered: PackageCheck,
  file: FileUp,
  photo: ImagePlus,
  problem: TriangleAlert,
  task: ListChecks,
  extra: ClipboardPlus,
};

const TONES: Record<ActivityTone, string> = {
  info: "bg-accent text-brand-ink ring-border",
  success: "bg-card text-success ring-success/40",
  attention: "bg-change-soft text-change-foreground ring-change-border",
  danger: "bg-cancel-surface text-cancel-foreground ring-cancel-border",
};

/**
 * Job activity as a timeline: what happened, old → new, when and by whom.
 * Built from stored data only (see buildActivity). `limit` shows the latest few with a link to all.
 */
export function ActivityFeed({
  job,
  report,
  limit,
  title = "Activity",
  footer,
  bare = false,
}: {
  job: Job;
  /** One report, or every report of a team job. */
  report?: JobReport | JobReport[] | undefined;
  limit?: number;
  title?: string;
  footer?: ReactNode;
  /** Without the card frame, for use inside another card. */
  bare?: boolean;
}) {
  const all = buildActivity(job, report);
  const items = limit ? all.slice(0, limit) : all;
  const body =
    items.length === 0 ? (
      <p className="text-sm font-medium text-muted-foreground">No activity yet.</p>
    ) : (
      <ol className="relative">
        {items.map((item, index) => (
          <ActivityRow key={item.id} item={item} last={index === items.length - 1} />
        ))}
      </ol>
    );

  if (bare) return body;
  return (
    <section aria-label={title} className="rounded-2xl border border-border bg-card p-5 shadow-card">
      <SectionTitle
        aside={
          limit && all.length > limit ? (
            <span className="text-xs font-medium text-muted-foreground">
              {limit} of {all.length}
            </span>
          ) : undefined
        }
      >
        {title}
      </SectionTitle>
      <div className="mt-4">{body}</div>
      {footer && <div className="mt-2 border-t border-border pt-3">{footer}</div>}
    </section>
  );
}

/** One timeline row. `job`: shown above the title when the list mixes jobs (the logbook). */
export function ActivityRow({ item, last, job }: { item: ActivityItem; last: boolean; job?: ReactNode }) {
  const Icon = ICONS[item.icon];
  const meta = [formatActivityTime(item.at), item.by].filter(Boolean).join(" · ");
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      {!last && <span aria-hidden className="absolute bottom-0 left-[0.9375rem] top-9 w-px bg-border" />}
      <span className={cn("relative grid size-[1.875rem] shrink-0 place-items-center rounded-full ring-1 ring-inset", TONES[item.tone])}>
        <Icon className="size-[0.9375rem]" strokeWidth={2.25} aria-hidden />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        {job && <div className="mb-0.5">{job}</div>}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-[0.8125rem] font-semibold uppercase tracking-[0.04em] text-foreground">{item.title}</p>
          {item.unseen && (
            <span className="rounded-full bg-change-soft px-2 py-0.5 text-[11px] font-semibold text-change-foreground ring-1 ring-inset ring-change-border">
              Not seen yet
            </span>
          )}
        </div>
        {item.change && (
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm">
            <span className="text-muted-foreground line-through decoration-1">{item.change.from}</span>
            <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden />
            <span className="font-semibold">{item.change.to}</span>
          </p>
        )}
        {item.detail && <p className="mt-1 break-words text-sm font-medium">{item.detail}</p>}
        {item.note && <p className="mt-1 text-sm text-muted-foreground">“{item.note}”</p>}
        {meta && <p className="mt-1 text-xs font-medium text-muted-foreground">{meta}</p>}
      </div>
    </li>
  );
}
