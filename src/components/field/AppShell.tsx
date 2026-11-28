import { Link, useRouterState } from "@tanstack/react-router";
import { RefreshCw, WifiOff } from "lucide-react";
import type { ReactNode } from "react";
import { technicianName } from "@/data/jobs";
import { cn } from "@/lib/utils";
import { useTechnician } from "@/state/technician";
import {
  Avatar,
  NavBottomBar,
  NavSidebar,
  isSupervisorPath,
  type NavBack,
  type NavItem,
} from "./AppNav";
import { BrandMark } from "./BrandMark";

export { BrandMark } from "./BrandMark";

/**
 * Shared screen frame.
 * - `nav`: the bar — bottom tabs on phones, a left sidebar on laptops. Main screens pass the
 *   role's tabs; a job passes its own sections plus a `back` entry.
 * - `action`: one main button pinned just above the bar (e.g. "Start ready check").
 * - `backLink`: a back link in the header, for step screens without a bar (ready check, report, forms).
 * - `bottom`: a sticky footer for screens without a bar.
 * `wide` lets screens use more room on a laptop.
 */
export function AppShell({
  title,
  subtitle,
  eyebrow,
  headerRight,
  backLink,
  children,
  bottom,
  action,
  nav,
  wide,
}: {
  title: string;
  subtitle?: ReactNode;
  eyebrow?: string;
  headerRight?: ReactNode;
  backLink?: ReactNode;
  children?: ReactNode;
  bottom?: ReactNode;
  action?: ReactNode;
  nav?: { items: NavItem[]; back?: NavBack };
  wide?: boolean;
}) {
  // Room under the content so the fixed bars never cover it.
  const paddingBottom = nav
    ? action
      ? "pb-44 lg:pb-28"
      : "pb-28 lg:pb-12"
    : action
      ? "pb-28"
      : "pb-6";

  return (
    <div className={cn("min-h-dvh bg-background", nav && "lg:pl-64")}>
      <ConnectionBar />
      <div
        className={cn(
          "mx-auto flex min-h-dvh w-full flex-col",
          nav ? "max-w-md sm:max-w-3xl lg:max-w-[1100px]" : wide ? "max-w-md sm:max-w-3xl" : "max-w-md",
        )}
      >
        {/* Top bar: logo (or back link) and account. On laptops the sidebar takes over. */}
        <div
          className={cn(
            "sticky top-0 z-30 -mx-px border-b border-border/70 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70",
            nav && "lg:hidden",
          )}
        >
          <div className="flex h-16 items-center justify-between gap-3 px-gutter">
            {backLink ?? <BrandMark />}
            {eyebrow ? <CodeChip>{eyebrow}</CodeChip> : nav ? <AccountLink /> : null}
          </div>
        </div>
        <header className="flex items-end justify-between gap-4 px-gutter pb-4 pt-5 lg:pb-6 lg:pt-10">
          <div className="min-w-0">
            {eyebrow && nav && (
              <p className="mb-2 hidden lg:block">
                <CodeChip>{eyebrow}</CodeChip>
              </p>
            )}
            <h1 className="font-display text-[1.75rem] leading-tight text-foreground sm:text-[2rem]">{title}</h1>
            {subtitle && <p className="mt-1 text-sm font-medium text-muted-foreground sm:text-base">{subtitle}</p>}
          </div>
          {headerRight && <div className="shrink-0">{headerRight}</div>}
        </header>
        <main className={cn("flex-1 space-y-5 px-gutter lg:space-y-6", paddingBottom)}>{children}</main>
        {bottom && !nav && (
          <nav className="sticky bottom-0 border-t border-border bg-background/95 px-gutter pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
            {bottom}
          </nav>
        )}
      </div>

      {(nav || action) && (
        <div className={cn("fixed inset-x-0 bottom-0 z-40", nav && "lg:left-64")}>
          {action && (
            <div
              className={cn(
                "bg-background/90 shadow-bar backdrop-blur-md",
                !nav && "pb-[env(safe-area-inset-bottom)]",
              )}
            >
              <div className="mx-auto w-full max-w-md px-gutter py-2.5 sm:max-w-3xl lg:max-w-[1100px] lg:py-3">{action}</div>
            </div>
          )}
          {nav && <NavBottomBar items={nav.items} back={nav.back} />}
        </div>
      )}
      {nav && <NavSidebar items={nav.items} back={nav.back} />}
    </div>
  );
}

/**
 * Content of the fixed action bar: a short explanation next to the main button on wider
 * screens; on phones just the full-width button.
 */
export function ActionBarContent({ hint, children }: { hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-4">
      {hint && <p className="hidden min-w-0 flex-1 text-sm font-medium text-muted-foreground sm:block">{hint}</p>}
      <div className={cn("w-full", hint && "sm:ml-auto sm:w-auto sm:min-w-64")}>{children}</div>
    </div>
  );
}

/** Style for the header back link on step screens: "← J26-0001". */
export const headerBackClass =
  "-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-foreground transition hover:bg-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/30";

/** The job number as a small monospace chip. */
function CodeChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md bg-card px-2 py-1 font-mono text-xs font-semibold tracking-wide text-muted-foreground ring-1 ring-inset ring-border">
      {children}
    </span>
  );
}

/** Round initials in the header (phones) that open the Account screen. */
function AccountLink() {
  const { technicianId } = useTechnician();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const supervisor = isSupervisorPath(pathname);
  const name = supervisor ? "Supervisor" : technicianName(technicianId);
  return (
    <Link
      to={supervisor ? "/supervisor/account" : "/account"}
      aria-label={`Account: ${name}`}
      className="rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring lg:hidden"
    >
      <Avatar name={name} />
    </Link>
  );
}

/** Thin bar at the top when the device is offline or Supabase is not answering. */
function ConnectionBar() {
  const { connection, retry } = useTechnician();
  if (connection === "online") return null;
  const offline = connection === "offline";
  return (
    <div
      role="status"
      className="sticky top-0 z-50 flex items-center justify-center gap-2 border-b border-change-border bg-change-soft px-gutter py-2 text-sm font-bold text-foreground"
    >
      {offline ? <WifiOff className="size-4 shrink-0" aria-hidden /> : <RefreshCw className="size-4 shrink-0 animate-spin" aria-hidden />}
      <span>
        {offline
          ? "No connection. Showing the last saved information."
          : "Reconnecting… Showing the last saved information."}
      </span>
      {!offline && (
        <button type="button" onClick={retry} className="underline underline-offset-2">
          Retry
        </button>
      )}
    </div>
  );
}
