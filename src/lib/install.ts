import { useEffect, useState } from "react";

/**
 * "Install app" support. Chrome/Edge/Android fire `beforeinstallprompt` once per page
 * load; we keep it so the Account screen can show an Install button later.
 * iPhone Safari has no such event: there people use Share → Add to Home Screen.
 */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Call once on startup. */
export function listenForInstallPrompt() {
  if (typeof window === "undefined") return;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    notify();
  });
}

export type InstallState = "installed" | "available" | "ios" | "unsupported";

function currentState(): InstallState {
  if (typeof window === "undefined") return "unsupported";
  if (window.matchMedia?.("(display-mode: standalone)").matches) return "installed";
  if (deferred) return "available";
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return "ios";
  return "unsupported";
}

export function useInstallApp(): { state: InstallState; install: () => Promise<void> } {
  const [state, setState] = useState<InstallState>("unsupported");
  useEffect(() => {
    const update = () => setState(currentState());
    update();
    listeners.add(update);
    return () => {
      listeners.delete(update);
    };
  }, []);
  return {
    state,
    install: async () => {
      if (!deferred) return;
      await deferred.prompt();
      await deferred.userChoice;
      deferred = null;
      notify();
    },
  };
}
