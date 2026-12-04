"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { IosSteps } from "@/components/pwa/IosSteps";
import { shouldOffer } from "@/lib/pwa/installOffer";
import {
  dismissInstall,
  INSTALL_NEVER_KEY,
  INSTALL_SHOWN_KEY,
  promptInstall,
  useInstallPlatform,
  useStandalone,
} from "@/lib/pwa/useInstall";
import { useAuthStore } from "@/stores/authStore";

/** The browser's install event arrives a moment after the page: wait for it. */
const WAIT_MS = 3000;

const PRIMARY = "inline-flex min-h-10 items-center rounded-lg bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700 cursor-pointer";
const QUIET = "min-h-10 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer";

/**
 * The invitation to install, on the dashboard. Shown once per browser session:
 * a reload does not bring it back, a new tab does, "Không nhắc nữa" ends it.
 * On a phone it sits above the bottom navigation and leaves the pet's column
 * free; on a computer it takes the bottom left corner.
 */
export function InstallBar() {
  const role = useAuthStore((state) => state.user?.role ?? null);
  const platform = useInstallPlatform();
  const standalone = useStandalone();
  const [open, setOpen] = useState(false);
  const [showSteps, setShowSteps] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const offer = shouldOffer({
        role,
        standalone,
        alreadyShown: window.sessionStorage.getItem(INSTALL_SHOWN_KEY) !== null,
        dismissed: window.localStorage.getItem(INSTALL_NEVER_KEY) !== null,
      });
      if (!offer) return;
      window.sessionStorage.setItem(INSTALL_SHOWN_KEY, "1");
      setOpen(true);
    }, WAIT_MS);
    const installed = () => setOpen(false);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("appinstalled", installed);
    };
  }, [role, standalone]);

  if (!open) return null;

  const close = () => setOpen(false);

  return (
    <aside
      aria-label="Cài ứng dụng"
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-3 right-[5.75rem] z-40 rounded-xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900 md:bottom-6 md:left-6 md:right-auto md:w-96"
    >
      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Cài BreadTrans để mở nhanh hơn</p>
      {showSteps && (
        <div className="mt-2">
          <IosSteps />
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-end gap-1">
        <button
          type="button"
          onClick={() => {
            dismissInstall();
            close();
          }}
          className={`${QUIET} mr-auto px-1`}
        >
          Không nhắc nữa
        </button>
        <button type="button" onClick={close} className={QUIET}>
          {showSteps ? "Đã hiểu" : "Để sau"}
        </button>
        {platform === "prompt" ? (
          <button
            type="button"
            onClick={() => {
              close();
              void promptInstall();
            }}
            className={PRIMARY}
          >
            Cài
          </button>
        ) : platform === "ios" ? (
          !showSteps && (
            <button type="button" onClick={() => setShowSteps(true)} className={PRIMARY}>
              Cài
            </button>
          )
        ) : (
          <Link href="/hub?tab=account-install" onClick={close} className={PRIMARY}>
            Xem cách cài
          </Link>
        )}
      </div>
    </aside>
  );
}
