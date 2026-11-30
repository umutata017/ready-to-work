import { useNavigate } from "@tanstack/react-router";
import { Check, RotateCcw, Sun } from "lucide-react";
import { useState } from "react";
import { technicianName, technicians } from "@/data/jobs";
import { cn } from "@/lib/utils";
import { useHighContrast } from "@/state/preferences";
import { useTechnician } from "@/state/technician";
import { Avatar, useSupervisorNav, useTechnicianNav } from "./AppNav";
import { AppShell } from "./AppShell";
import { FieldButton } from "./FieldButton";
import { SectionTitle } from "./JobSections";
import { Toggle } from "./inputs";

const card = "rounded-3xl border border-border bg-card shadow-card p-5 shadow-card";

/** Profile, switching user (demo), display settings, and demo reset for the supervisor. */
export function AccountScreen({ role }: { role: "technician" | "supervisor" }) {
  const technicianNav = useTechnicianNav();
  const supervisorNav = useSupervisorNav();
  const supervisor = role === "supervisor";
  const { technicianId } = useTechnician();
  const name = supervisor ? "Supervisor" : technicianName(technicianId);

  return (
    <AppShell title="Account" nav={{ items: supervisor ? supervisorNav : technicianNav }}>
      <section className={cn(card, "flex items-center gap-4")}>
        <Avatar name={name} size="lg" />
        <div className="min-w-0">
          <p className="truncate font-display text-xl">{name}</p>
          <p className="font-medium text-muted-foreground">{supervisor ? "Planning & office" : "Field technician"}</p>
        </div>
      </section>

      <SwitchUser current={supervisor ? "supervisor" : technicianId} />
      <Display />
      {supervisor && <DemoData />}

      <p className="pt-2 text-center text-sm font-medium text-muted-foreground">AdvantiQ prototype · demo data only</p>
    </AppShell>
  );
}

/** In the prototype anyone can be anyone; a real app would get this from logging in. */
function SwitchUser({ current }: { current: string }) {
  const { setTechnicianId } = useTechnician();
  const navigate = useNavigate();
  const people = [
    ...technicians.map((tech) => ({ id: tech.id, name: tech.name, role: "Field technician" })),
    { id: "supervisor", name: "Supervisor", role: "Planning & office" },
  ];
  return (
    <section className="space-y-3">
      <SectionTitle aside={<span className="text-xs font-bold text-muted-foreground">Demo</span>}>Switch user</SectionTitle>
      <ul className={cn(card, "divide-y divide-border p-0")}>
        {people.map((person) => {
          const active = person.id === current;
          return (
            <li key={person.id}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (person.id === "supervisor") void navigate({ to: "/supervisor" });
                  else {
                    setTechnicianId(person.id);
                    void navigate({ to: "/" });
                  }
                }}
                className="flex min-h-tap w-full items-center gap-3 px-5 py-3 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <Avatar name={person.name} />
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{person.name}</span>
                  <span className="block text-sm font-medium text-muted-foreground">{person.role}</span>
                </span>
                {active && <Check className="size-6 text-brand-ink" aria-label="Current user" />}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Display() {
  const [highContrast, setHighContrast] = useHighContrast();
  return (
    <section className="space-y-3">
      <SectionTitle>Display</SectionTitle>
      <div className={cn(card, "space-y-3")}>
        <div className="flex items-start gap-3">
          <Sun className="mt-0.5 size-6 shrink-0 text-change" aria-hidden />
          <p className="font-medium text-muted-foreground">
            High contrast makes text and borders darker, so the screen is easier to read outside in bright sunlight.
          </p>
        </div>
        <Toggle label="High contrast" checked={highContrast} onChange={setHighContrast} />
      </div>
    </section>
  );
}

function DemoData() {
  const { resetDemo } = useTechnician();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <section className="space-y-3">
      <SectionTitle>Demo data</SectionTitle>
      <div className={cn(card, "space-y-3")}>
        <p className="font-medium text-muted-foreground">
          Put every job back to the original demo. Orders, files, photos, reports and changes are removed for everyone.
        </p>
        {done && (
          <p role="status" className="font-bold text-success">
            Demo data was reset.
          </p>
        )}
        {error && (
          <p role="alert" className="font-semibold text-cancel-foreground">
            {error}
          </p>
        )}
        {confirm ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <FieldButton
              variant="danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await resetDemo();
                  setDone(true);
                } catch (err) {
                  setError(
                    navigator.onLine === false
                      ? "No internet connection. Try again when you are online."
                      : `The demo could not be reset: ${err instanceof Error ? err.message : "unknown error"}`,
                  );
                } finally {
                  setBusy(false);
                  setConfirm(false);
                }
              }}
            >
              <RotateCcw className="size-5" /> {busy ? "Resetting…" : "Yes, reset everything"}
            </FieldButton>
            <FieldButton variant="tile" className="flex-row text-base" onClick={() => setConfirm(false)}>
              Cancel
            </FieldButton>
          </div>
        ) : (
          <FieldButton
            variant="tile"
            className="flex-row text-base"
            onClick={() => {
              setDone(false);
              setError(null);
              setConfirm(true);
            }}
          >
            <RotateCcw className="size-5" /> Reset demo data
          </FieldButton>
        )}
      </div>
    </section>
  );
}
