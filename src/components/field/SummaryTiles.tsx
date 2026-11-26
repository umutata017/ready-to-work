import { Link } from "@tanstack/react-router";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NavPath } from "./AppNav";

export type SummaryTile = {
  label: string;
  value: number;
  icon: LucideIcon;
  /** Yellow when the number is above zero: someone has to act on it. */
  attention?: boolean;
  to?: NavPath;
  onClick?: () => void;
};

/** A row of counts at the top of an overview screen; each tile opens what it counts. */
export function SummaryTiles({ tiles }: { tiles: SummaryTile[] }) {
  return (
    <section aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((tile) => {
        const Icon = tile.icon;
        const highlighted = tile.attention && tile.value > 0;
        const className = cn(
          "group relative flex flex-col gap-3 rounded-2xl border bg-card p-4 text-left shadow-card transition duration-150 hover:-translate-y-px hover:shadow-raised focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/30",
          highlighted ? "border-change-border" : "border-border hover:border-input",
        );
        const content = (
          <>
            <span className="flex items-center justify-between gap-2">
              <span
                className={cn(
                  "grid size-9 place-items-center rounded-lg",
                  highlighted ? "bg-change-soft text-change-foreground" : "bg-accent text-brand-ink",
                )}
              >
                <Icon className="size-[1.125rem]" strokeWidth={2} aria-hidden />
              </span>
              <ArrowUpRight
                className="size-4 text-muted-foreground opacity-0 transition group-hover:opacity-100"
                aria-hidden
              />
            </span>
            <span>
              <span className="block text-[1.75rem] font-bold leading-none tracking-tight tabular-nums">
                {tile.value}
              </span>
              <span className="mt-1.5 block text-sm font-medium text-muted-foreground">{tile.label}</span>
            </span>
            {highlighted && (
              <span aria-hidden className="absolute right-4 top-4 size-2 rounded-full bg-change group-hover:hidden" />
            )}
          </>
        );
        return tile.to ? (
          <Link key={tile.label} to={tile.to} className={className}>
            {content}
          </Link>
        ) : (
          <button key={tile.label} type="button" onClick={tile.onClick} className={className}>
            {content}
          </button>
        );
      })}
    </section>
  );
}
