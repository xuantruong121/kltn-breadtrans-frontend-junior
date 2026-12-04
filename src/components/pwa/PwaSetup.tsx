"use client";

import { useEffect } from "react";

import { INSTALL_SHOWN_KEY } from "@/lib/pwa/useInstall";
import { useAuthStore } from "@/stores/authStore";

/**
 * Registers the offline worker (public/app-sw.js) and lets the next sign-in be
 * offered the install again. Renders nothing.
 */
export function PwaSetup() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/app-sw.js", { scope: "/" }).catch(() => undefined);
    }
    return useAuthStore.subscribe((state, previous) => {
      if (previous.user && !state.user) window.sessionStorage.removeItem(INSTALL_SHOWN_KEY);
    });
  }, []);
  return null;
}
