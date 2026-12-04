"use client";

import { useEffect, useState } from "react";

import { shouldOffer } from "@/lib/pwa/installOffer";
import { INSTALL_SHOWN_KEY, IOS_INSTALL_HINT, promptInstall, useInstallPlatform } from "@/lib/pwa/useInstall";
import { useAuthStore } from "@/stores/authStore";

/**
 * The invitation to install, on the dashboard of a phone. Shown once per
 * browser session: a reload does not bring it back, closing the tab does. It
 * sits above the bottom navigation and leaves the pet's column free.
 */
export function InstallBar() {
  const role = useAuthStore((state) => state.user?.role ?? null);
  const platform = useInstallPlatform();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const offer = shouldOffer({
      role,
      isPhone: window.matchMedia("(max-width: 767px) and (pointer: coarse)").matches,
      platform,
      alreadyShown: window.sessionStorage.getItem(INSTALL_SHOWN_KEY) !== null,
    });
    if (!offer) return;
    window.sessionStorage.setItem(INSTALL_SHOWN_KEY, "1");
    // Reads browser-only state once the page is in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(true);
  }, [role, platform]);

  if (!open || platform === null) return null;

  return (
    <aside
      aria-label="Cài ứng dụng"
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-3 right-[5.75rem] z-40 rounded-xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900 md:hidden"
    >
      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Cài BreadTrans lên điện thoại</p>
      {platform === "ios" && (
        <p className="mt-1 text-sm leading-5 text-slate-600 dark:text-slate-400">{IOS_INSTALL_HINT}</p>
      )}
      <div className="mt-2 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-h-10 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
        >
          {platform === "ios" ? "Đã hiểu" : "Để sau"}
        </button>
        {platform === "prompt" && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              void promptInstall();
            }}
            className="min-h-10 rounded-lg bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700 cursor-pointer"
          >
            Cài
          </button>
        )}
      </div>
    </aside>
  );
}
