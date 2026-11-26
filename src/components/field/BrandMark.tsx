import { cn } from "@/lib/utils";

/** ADVANTIQ wordmark in the brand blue; the only place the heavy brand typeface is used. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "font-[family-name:var(--font-brand)] text-[1.625rem] leading-none tracking-[0.06em] text-brand-ink",
        className,
      )}
    >
      ADVANTIQ
    </span>
  );
}
