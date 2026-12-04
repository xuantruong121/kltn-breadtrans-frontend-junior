"use client";

import { useSyncExternalStore } from "react";

import { installPlatform, type InstallPlatform } from "./installOffer";

/** The event Chromium fires when the app may be installed. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export const INSTALL_SHOWN_KEY = "bt-install-offered";
export const INSTALL_NEVER_KEY = "bt-install-never";

/** Stops the invitation on this browser for good. */
export function dismissInstall() {
  window.localStorage.setItem(INSTALL_NEVER_KEY, "1");
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

// Registered as soon as this module loads: the event fires once, early, and a
// component mounted later would miss it.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    changed();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    dismissInstall();
    changed();
  });
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

function snapshot(): InstallPlatform {
  return installPlatform({
    userAgent: navigator.userAgent,
    hasPrompt: deferred !== null,
    standalone: isStandalone(),
    maxTouchPoints: navigator.maxTouchPoints,
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** How this browser can install the app right now; null on the server. */
export function useInstallPlatform(): InstallPlatform {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** Whether this page is the installed app. */
export function useStandalone(): boolean {
  return useSyncExternalStore(subscribe, isStandalone, () => false);
}

/** Opens the browser's install dialog; each event can be used once. */
export async function promptInstall(): Promise<void> {
  const event = deferred;
  if (!event) return;
  deferred = null;
  changed();
  await event.prompt();
  await event.userChoice.catch(() => undefined);
}
