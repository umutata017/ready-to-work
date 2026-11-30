import { Link, useRouterState } from "@tanstack/react-router";
import { useState, type PointerEvent } from "react";
import {
  ArrowLeft,
  Briefcase,
  CalendarDays,
  ClipboardList,
  Home,
  Package,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { isAssigned, newDeliveries, openExtraWork, openPartOrders, openProblems, technicianName } from "@/data/jobs";
import { upcomingClashes } from "@/data/planning";
import { cn } from "@/lib/utils";
import { useTechnician } from "@/state/technician";
import { BrandMark } from "./BrandMark";

/** Top-level screens reachable from the bar. */
export type NavPath =
  | "/"
  | "/planning"
  | "/parts"
  | "/account"
  | "/supervisor"
  | "/supervisor/planning"
  | "/supervisor/parts"
  | "/supervisor/reports"
  | "/supervisor/account";

export type NavItem = {
  key: string;
  label: string;
  icon: LucideIcon;
  /** A screen to go to, or an action (used for the sections inside a job). */
  to?: NavPath;
  onSelect?: () => void;
  active?: boolean;
  /** Small count on the icon. "attention" (yellow) means someone needs to act. */
  badge?: number;
  badgeTone?: "attention" | "neutral";
  /** A second, green count: something good arrived (e.g. delivered parts). */
  goodBadge?: number;
  /** Words for screen readers, e.g. "ordered" → "3 ordered". */
  badgeLabel?: string;
  goodBadgeLabel?: string;
};

/** The leading "Back" entry on detail screens. */
export type NavBack = { label: string; to: NavPath };

export function isSupervisorPath(pathname: string): boolean {
  return pathname === "/supervisor" || pathname.startsWith("/supervisor/");
}

/** Technician tabs: Today · Planning · Parts · Account, with counts of what needs attention. */
export function useTechnicianNav(): NavItem[] {
  const { jobs, technicianId, openUpdate, seenDeliveries } = useTechnician();
  const mine = jobs.filter((job) => isAssigned(job, technicianId) && !job.cancellation);
  const unseenUpdates = mine.filter((job) => openUpdate(job)).length;
  const openOrders = mine.flatMap((job) => openPartOrders(job)).length;
  // Parts that arrived for open jobs and that the technician has not looked at yet.
  const delivered = newDeliveries(mine, seenDeliveries).length;
  return [
    { key: "today", label: "Today", icon: Home, to: "/", badge: unseenUpdates, badgeTone: "attention" },
    {
      key: "planning",
      label: "Planning",
      icon: CalendarDays,
      to: "/planning",
      badge: upcomingClashes(mine).length,
      badgeTone: "attention",
      badgeLabel: "planning clashes",
    },
    {
      key: "parts",
      label: "Parts",
      icon: Package,
      to: "/parts",
      badge: openOrders,
      badgeTone: "neutral",
      badgeLabel: "ordered",
      goodBadge: delivered,
      goodBadgeLabel: "arrived",
    },
    { key: "account", label: "Account", icon: UserRound, to: "/account" },
  ];
}

/** Supervisor tabs: Jobs · Planning · Parts · Reports · Account. */
export function useSupervisorNav(): NavItem[] {
  const { jobs, reports } = useTechnician();
  const toOrder = jobs
    .filter((job) => !job.cancellation)
    .flatMap((job) => job.parts ?? [])
    .filter((order) => order.status === "requested").length;
  const toReview = reports.filter((report) => report.status === "submitted").length;
  return [
    {
      key: "jobs",
      label: "Jobs",
      icon: Briefcase,
      to: "/supervisor",
      badge: openProblems(jobs).length + openExtraWork(jobs).length,
      badgeTone: "attention",
      badgeLabel: "new problems or extra work to plan",
    },
    {
      key: "planning",
      label: "Planning",
      icon: CalendarDays,
      to: "/supervisor/planning",
      badge: upcomingClashes(jobs).length,
      badgeTone: "attention",
      badgeLabel: "planning clashes",
    },
    { key: "parts", label: "Parts", icon: Package, to: "/supervisor/parts", badge: toOrder, badgeTone: "attention" },
    { key: "reports", label: "Reports", icon: ClipboardList, to: "/supervisor/reports", badge: toReview, badgeTone: "attention" },
    { key: "account", label: "Account", icon: UserRound, to: "/supervisor/account" },
  ];
}

type BadgeTone = NonNullable<NavItem["badgeTone"]> | "good";

const BADGE_COLORS: Record<BadgeTone, string> = {
  attention: "bg-change text-white",
  neutral: "bg-foreground text-background",
  good: "bg-success text-success-foreground",
};

/** Count on a bar icon: the main one top-right, the green one right under it. */
function Badge({
  count,
  tone = "attention",
  label,
}: {
  count?: number | undefined;
  tone?: BadgeTone | undefined;
  label?: string | undefined;
}) {
  if (!count) return null;
  return (
    <span
      className={cn(
        "absolute -right-1 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full px-1 text-[10px] font-bold leading-none ring-2 ring-card",
        tone === "good" ? "top-3" : "-top-1.5",
        BADGE_COLORS[tone],
      )}
      aria-label={`${count} ${label ?? (tone === "attention" ? "need attention" : "open")}`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** The same counts as pills, for the laptop sidebar. */
function SidebarBadge({ count, tone, label }: { count?: number | undefined; tone: BadgeTone; label?: string | undefined }) {
  if (!count) return null;
  return (
    <span
      className={cn(
        "grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold",
        tone === "neutral" ? "bg-muted text-foreground" : BADGE_COLORS[tone],
      )}
      aria-label={label ? `${count} ${label}` : undefined}
    >
      {count}
    </span>
  );
}

function useIsActive() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return (item: NavItem) => item.active ?? (item.to !== undefined && pathname === item.to);
}

/** delay: how far the wave already got on the previous bar (ms), so it continues instead of restarting. */
type Glow = { id: number; x: number; y: number; delay: number };

/** Same as the animation length in .nav-glow (styles.css). */
const GLOW_MS = 1000;

/**
 * Every screen draws its own bar, so a tab switch replaces the bar mid-wave. Recent taps are
 * kept here, and the new bar continues every wave that is still running from where it was
 * (a negative animation delay), so quick taps on two tabs show two waves side by side.
 */
let recentTaps: { x: number; y: number; at: number }[] = [];
let glowIds = 0;

/** Bottom bar on phones. A tap sends a wave out from behind the icon (see .nav-glow). */
export function NavBottomBar({ items, back }: { items: NavItem[]; back?: NavBack | undefined }) {
  const isActive = useIsActive();
  const columns = items.length + (back ? 1 : 0);
  const [glows, setGlows] = useState<Glow[]>(() => {
    const now = Date.now();
    return recentTaps
      .filter((tap) => now - tap.at < GLOW_MS - 50)
      .map((tap) => ({ id: glowIds++, x: tap.x, y: tap.y, delay: now - tap.at }));
  });

  function glow(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0) return;
    const bar = event.currentTarget.getBoundingClientRect();
    // The wave starts behind the tapped icon, not where the finger happened to land.
    const icon = (event.target as HTMLElement).closest("li")?.querySelector("span")?.getBoundingClientRect();
    if (!icon) return;
    const now = Date.now();
    const point = { x: icon.left + icon.width / 2 - bar.left, y: icon.top + icon.height / 2 - bar.top, at: now };
    recentTaps = [...recentTaps.filter((tap) => now - tap.at < GLOW_MS), point].slice(-4);
    const tap = { id: glowIds++, x: point.x, y: point.y, delay: 0 };
    setGlows((list) => [...list.slice(-3), tap]);
  }

  return (
    <nav
      aria-label="Main"
      onPointerDown={glow}
      className="relative overflow-hidden bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-bar backdrop-blur-md lg:hidden [&_a]:[-webkit-tap-highlight-color:transparent]"
    >
      {glows.map((g) => (
        <span
          key={g.id}
          aria-hidden
          className="nav-glow"
          style={{ left: g.x, top: g.y, animationDelay: `-${g.delay}ms` }}
          onAnimationEnd={() => setGlows((list) => list.filter((item) => item.id !== g.id))}
        />
      ))}
      <ul className="relative mx-auto grid max-w-3xl" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {back && (
          <li className="border-r border-border">
            <Link to={back.to} className={barItemClass(false)}>
              <span className="grid h-8 w-14 place-items-center">
                <ArrowLeft className="size-[1.65rem]" strokeWidth={1.75} aria-hidden />
              </span>
              <span className="truncate">{back.label}</span>
            </Link>
          </li>
        )}
        {items.map((item) => (
          <li key={item.key}>
            <BarItem item={item} active={isActive(item)} />
          </li>
        ))}
      </ul>
    </nav>
  );
}

const barItemClass = (active: boolean) =>
  cn(
    "flex min-h-[4.8rem] w-full flex-col items-center justify-center gap-1 px-1 text-[13px] font-semibold tracking-wide transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring/30",
    active ? "text-brand-ink" : "text-muted-foreground hover:text-foreground",
  );

function BarItem({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  const content = (
    <>
      <span
        className={cn(
          "relative grid h-8 w-16 place-items-center",
        )}
      >
        <Icon className="size-[1.65rem]" strokeWidth={active ? 2.25 : 1.75} aria-hidden />
        <Badge count={item.badge} tone={item.badgeTone} label={item.badgeLabel} />
        <Badge count={item.goodBadge} tone="good" label={item.goodBadgeLabel} />
      </span>
      <span className="max-w-full truncate">{item.label}</span>
    </>
  );
  if (item.to) {
    return (
      <Link to={item.to} className={barItemClass(active)} aria-current={active ? "page" : undefined}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={item.onSelect} className={barItemClass(active)} aria-current={active ? "true" : undefined}>
      {content}
    </button>
  );
}

/** Left sidebar on laptops: same items, plus the logo and who is signed in. */
export function NavSidebar({ items, back }: { items: NavItem[]; back?: NavBack | undefined }) {
  const isActive = useIsActive();
  const { technicianId } = useTechnician();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const supervisor = isSupervisorPath(pathname);
  const name = supervisor ? "Supervisor" : technicianName(technicianId);
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-sidebar-border bg-card px-3 pb-4 pt-6 lg:flex">
      <div className="flex h-10 items-center px-3">
        <BrandMark className="text-[1.375rem]" />
      </div>
      <nav aria-label="Main" className="mt-8 flex-1">
        <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {back ? "This job" : "Menu"}
        </p>
        {back && (
          <Link
            to={back.to}
            className="mb-3 flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
          >
            <ArrowLeft className="size-5" aria-hidden />
            {back.label}
          </Link>
        )}
        <ul className="space-y-0.5">
          {items.map((item) => {
            const active = isActive(item);
            const Icon = item.icon;
            const className = cn(
              "relative flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/30",
              active
                ? "bg-sidebar-accent text-brand-ink before:absolute before:inset-y-2 before:-left-3 before:w-1 before:rounded-r-full before:bg-brand-ink"
                : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground",
            );
            const content = (
              <>
                <Icon className="size-[1.125rem] shrink-0" strokeWidth={active ? 2.25 : 1.75} aria-hidden />
                <span className="flex-1 truncate">{item.label}</span>
                <SidebarBadge count={item.badge} tone={item.badgeTone ?? "attention"} label={item.badgeLabel} />
                <SidebarBadge count={item.goodBadge} tone="good" label={item.goodBadgeLabel} />
              </>
            );
            return (
              <li key={item.key}>
                {item.to ? (
                  <Link to={item.to} className={className} aria-current={active ? "page" : undefined}>
                    {content}
                  </Link>
                ) : (
                  <button type="button" onClick={item.onSelect} className={className} aria-current={active ? "true" : undefined}>
                    {content}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
      <Link
        to={supervisor ? "/supervisor/account" : "/account"}
        className="flex items-center gap-3 rounded-xl border border-sidebar-border p-2.5 transition-colors hover:bg-sidebar-accent"
      >
        <Avatar name={name} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{name}</span>
          <span className="block text-xs font-medium text-muted-foreground">
            {supervisor ? "Planning & office" : "Field technician"}
          </span>
        </span>
      </Link>
    </aside>
  );
}

export function Avatar({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const initials = name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-brand font-semibold text-foreground ring-1 ring-inset ring-input",
        size === "lg" ? "size-14 text-lg" : "size-9 text-xs",
      )}
    >
      {initials}
    </span>
  );
}

