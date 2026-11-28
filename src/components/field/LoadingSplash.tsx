import { useEffect, useId, useRef, useState } from "react";
import { useTechnician } from "@/state/technician";
import { BrandMark } from "./BrandMark";

/*
 * The AQ logo drawn as SVG, so its parts can move: the gear teeth turn, and the ring of the Q
 * fills counterclockwise as the app loads. Shapes follow public/advantiq-logo.png (viewBox units).
 * Colours come from the theme tokens (--foreground navy, --brand-ink blue) in styles.css.
 */
const GEAR = { x: 530, y: 166 };
const RING_R = 98; // middle of the ring
const RING_W = 44; // ring thickness
const RING_LENGTH = 2 * Math.PI * RING_R;
const TOOTH_OUT = 150; // distance from the centre to the tip
const TOOTH_BASE = 112; // tooth base, hidden inside the ring
const TOOTH_BASE_W = 58; // gear teeth are wider at the base …
const TOOTH_TIP_W = 40; // … than at the tip
const TEETH = Array.from({ length: 8 }, (_, i) => i * 45);

/** One tooth pointing up; the others are this shape turned around the centre. */
const TOOTH_PATH = [
  `M ${GEAR.x - TOOTH_BASE_W / 2} ${GEAR.y - TOOTH_BASE}`,
  `L ${GEAR.x - TOOTH_TIP_W / 2} ${GEAR.y - TOOTH_OUT}`,
  `L ${GEAR.x + TOOTH_TIP_W / 2} ${GEAR.y - TOOTH_OUT}`,
  `L ${GEAR.x + TOOTH_BASE_W / 2} ${GEAR.y - TOOTH_BASE}`,
  "Z",
].join(" ");

/** The A: a roof whose right leg runs into the bottom of the Q. */
const A_PATH = "M 84 302 L 268 8 L 316 8 L 470 252 L 442 302 L 396 302 L 292 120 L 160 302 Z";
/** The tail of the Q, cutting through the ring towards the bottom right. */
const TAIL_PATH = "M 508 190 L 566 190 L 672 318 L 614 318 Z";

const tint = (percent: number) => `color-mix(in oklab, var(--foreground) ${100 - percent}%, white)`;

/** The logo. `progress` 0–1 fills the Q ring; `spinning` turns the teeth. */
export function AnimatedLogo({
  progress,
  spinning = true,
  className,
}: {
  progress: number;
  spinning?: boolean;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const metal = `${id}-metal`;
  const arc = `${id}-arc`;
  const glow = `${id}-glow`;
  const shadow = `${id}-shadow`;
  // Where the filled part of the ring ends (counterclockwise from 12 o'clock).
  const angle = ((-90 - 360 * progress) * Math.PI) / 180;
  const head = { x: GEAR.x + RING_R * Math.cos(angle), y: GEAR.y + RING_R * Math.sin(angle) };

  return (
    <svg viewBox="-20 -20 740 370" className={className} role="img" aria-label="AdvantiQ">
      <defs>
        {/* Navy with light from above, like brushed metal. */}
        <linearGradient id={metal} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0%" style={{ stopColor: tint(22) }} />
          <stop offset="45%" style={{ stopColor: "var(--foreground)" }} />
          <stop offset="100%" style={{ stopColor: "color-mix(in oklab, var(--foreground) 82%, black)" }} />
        </linearGradient>
        {/* The filling ring: brand blue at the leading edge into navy. */}
        <linearGradient id={arc} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" style={{ stopColor: "var(--brand-ink)" }} />
          <stop offset="100%" style={{ stopColor: "var(--foreground)" }} />
        </linearGradient>
        <filter id={glow} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="9" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={shadow} x="-10%" y="-10%" width="120%" height="135%">
          <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="var(--foreground)" floodOpacity="0.22" />
        </filter>
      </defs>

      <g filter={`url(#${shadow})`}>
        {/* Teeth: pale at first, darker as loading progresses. */}
        <g
          className={spinning ? "splash-teeth" : undefined}
          style={{ transformOrigin: `${GEAR.x}px ${GEAR.y}px`, opacity: 0.22 + 0.78 * progress }}
          fill={`url(#${metal})`}
          stroke={`url(#${metal})`}
          strokeWidth={8}
          strokeLinejoin="round"
        >
          {TEETH.map((turn) => (
            <path key={turn} d={TOOTH_PATH} transform={`rotate(${turn} ${GEAR.x} ${GEAR.y})`} />
          ))}
        </g>

        {/* The ring: a pale track, and the loading progress drawn over it from the top, counterclockwise. */}
        <circle cx={GEAR.x} cy={GEAR.y} r={RING_R} fill="none" stroke="var(--foreground)" strokeOpacity={0.14} strokeWidth={RING_W} />
        <circle
          cx={GEAR.x}
          cy={GEAR.y}
          r={RING_R}
          fill="none"
          stroke={`url(#${arc})`}
          strokeWidth={RING_W}
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={RING_LENGTH * (1 - progress)}
          filter={progress < 1 ? `url(#${glow})` : undefined}
          // Start at the top and run counterclockwise: turn to 12 o'clock, then mirror left-right.
          transform={`translate(${GEAR.x} ${GEAR.y}) scale(-1 1) rotate(-90) translate(${-GEAR.x} ${-GEAR.y})`}
        />
        {/* A bright point leading the fill. */}
        {progress > 0.01 && progress < 0.995 && (
          <circle cx={head.x} cy={head.y} r={RING_W * 0.32} fill="white" opacity={0.85} filter={`url(#${glow})`} />
        )}

        {/* A and tail, with a background-coloured edge so they stand apart from the gear. */}
        <g fill={`url(#${metal})`} stroke="color-mix(in oklab, var(--brand-ink) 9%, var(--background))" strokeWidth={14} paintOrder="stroke" strokeLinejoin="round">
          <path d={A_PATH} />
          <path d={TAIL_PATH} />
        </g>
      </g>
    </svg>
  );
}

/** Shown at least this long, so the animation is seen even when data comes from cache. */
const MIN_MS = 900;
const FINISH_MS = 380;
const FADE_MS = 380;

type Phase = "loading" | "finishing" | "fading" | "gone";

/**
 * Full-screen logo while the app starts. The Q ring fills as the job data loads: quickly at
 * first, slowing towards 90% while waiting for the database, then completing once the data is
 * there. Then it fades out. Shown once per page load, not on screen changes.
 */
export function LoadingSplash() {
  const { hydrated } = useTechnician();
  const [phase, setPhase] = useState<Phase>("loading");
  const [progress, setProgress] = useState(0);
  const started = useRef<number | null>(null);
  const progressRef = useRef(0);

  useEffect(() => {
    if (phase === "gone" || phase === "fading") return;
    if (started.current === null) started.current = performance.now();
    let frame = 0;
    let finishFrom = progressRef.current;
    let finishStart: number | null = null;
    const tick = (now: number) => {
      const elapsed = now - started.current!;
      if (phase === "loading") {
        // Eases towards 90% while waiting; never reaches it on its own.
        const next = 0.9 * (1 - Math.exp(-elapsed / 1100));
        progressRef.current = next;
        setProgress(next);
        if (hydrated && elapsed >= MIN_MS) {
          setPhase("finishing");
          return;
        }
      } else {
        finishStart ??= now;
        const t = Math.min(1, (now - finishStart) / FINISH_MS);
        const next = finishFrom + (1 - finishFrom) * (1 - (1 - t) ** 3);
        progressRef.current = next;
        setProgress(next);
        if (t >= 1) {
          setPhase("fading");
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    finishFrom = progressRef.current;
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [phase, hydrated]);

  useEffect(() => {
    if (phase !== "fading") return;
    const timer = window.setTimeout(() => setPhase("gone"), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (phase === "gone") return null;
  return (
    <div
      role="status"
      aria-label="Loading AdvantiQ"
      className="fixed inset-0 z-[100] grid place-items-center bg-background transition-opacity ease-out"
      style={{ opacity: phase === "fading" ? 0 : 1, transitionDuration: `${FADE_MS}ms` }}
    >
      {/* The blue light fades in, so the plain start matches the phone's own launch screen. */}
      <div aria-hidden className="splash-backdrop absolute inset-0" />
      {/*
        The logo sits in the exact centre, like the icon on the phone's launch screen, and
        grows from that icon's size to full size: the phone's logo seems to come alive.
      */}
      <div className="relative">
        <div className="splash-logo-intro relative">
          <span aria-hidden className={phase === "loading" ? "splash-halo" : "splash-halo splash-halo-done"} />
          <AnimatedLogo progress={progress} className="relative w-64 max-w-[68vw]" />
        </div>
        <div
          className="absolute left-1/2 top-full mt-8 flex w-max -translate-x-1/2 flex-col items-center gap-3 transition-[opacity,margin] duration-700 ease-out"
          style={{ opacity: Math.min(1, progress * 1.6), marginTop: `${2 + (1 - Math.min(1, progress * 1.6)) * 0.5}rem` }}
        >
          <BrandMark className="text-foreground text-[1.75rem] tracking-[0.32em]" />
          <span className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.45em] text-muted-foreground">
            <span aria-hidden className="h-px w-8 bg-gradient-to-r from-transparent to-border" />
            Ready to work
            <span aria-hidden className="h-px w-8 bg-gradient-to-l from-transparent to-border" />
          </span>
        </div>
      </div>
    </div>
  );
}
