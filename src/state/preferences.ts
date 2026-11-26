import { useEffect, useState } from "react";

/**
 * Per-device display preferences, kept in localStorage.
 * High contrast makes text and borders darker so screens stay readable in bright sunlight;
 * the actual colours live in src/styles.css under [data-contrast="high"].
 */
const CONTRAST_KEY = "advantiq.highContrast";

function readHighContrast(): boolean {
  try {
    return localStorage.getItem(CONTRAST_KEY) === "1";
  } catch {
    return false;
  }
}

function applyHighContrast(on: boolean) {
  if (typeof document === "undefined") return;
  if (on) document.documentElement.dataset.contrast = "high";
  else delete document.documentElement.dataset.contrast;
}

/** Call once on startup so the saved choice is applied before anyone opens Account. */
export function applyStoredPreferences() {
  applyHighContrast(readHighContrast());
}

export function useHighContrast(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(readHighContrast()), []);
  return [
    on,
    (next) => {
      setOn(next);
      applyHighContrast(next);
      try {
        localStorage.setItem(CONTRAST_KEY, next ? "1" : "0");
      } catch {
        // Private mode: the choice simply is not remembered.
      }
    },
  ];
}
