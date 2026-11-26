import { ChevronDown } from "lucide-react";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** Shared glove-friendly form controls. */

export const fieldControlClass =
  "min-h-tap w-full rounded-xl border border-input bg-card px-4 py-3 text-base font-medium text-foreground shadow-card transition-[border-color,box-shadow] placeholder:font-normal placeholder:text-muted-foreground hover:border-ring/50 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/20";

export function FieldLabel({ children }: { children: ReactNode }) {
  return <span className="mb-1.5 block text-sm font-semibold text-foreground">{children}</span>;
}

export function TextInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(fieldControlClass, className)} {...props} />;
}

export function TextArea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(fieldControlClass, "min-h-32 resize-y", className)} {...props} />;
}

export function FieldSelect({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="relative block">
      <select className={cn(fieldControlClass, "cursor-pointer appearance-none pr-11", className)} {...props}>
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
    </span>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-tap w-full items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3 text-left shadow-card transition hover:border-input focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/30"
    >
      <span className="text-base font-semibold text-foreground">{label}</span>
      <span
        className={cn(
          "relative h-7 w-12 shrink-0 rounded-full transition-colors",
          checked ? "bg-success" : "bg-input",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 size-6 rounded-full bg-card shadow-raised transition-all",
            checked ? "left-[1.375rem]" : "left-0.5",
          )}
        />
      </span>
    </button>
  );
}
