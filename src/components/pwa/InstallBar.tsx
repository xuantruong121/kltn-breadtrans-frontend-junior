"use client";

import { X } from "lucide-react";
import Image from "next/image";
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

/** Long enough for the page to settle. */
const READY_MS = 600;
/** The browser's install event arrives a moment after the page: wait this long for it. */
const WAIT_MS = 3000;
const ICON = "/icons/icon-192.png";

const PRIMARY =
  "inline-flex min-h-10 items-center justify-center rounded-xl bg-amber-600 px-5 text-sm font-bold text-white transition-colors hover:bg-amber-700 cursor-pointer";

/**
 * The invitation to install, on the dashboard. Shown once per browser session:
 * a reload does not bring it back, a new tab does, "Không nhắc nữa" ends it.
 * On a phone it sits above the bottom navigation. From md up it drops from the
 * header's right side, under the avatar, and stays below the header's own menus.
 */
export function InstallBar() {
  const role = useAuthStore((state) => state.user?.role ?? null);
  const platform = useInstallPlatform();
  const standalone = useStandalone();
  const [open, setOpen] = useState(false);
  const [showSteps, setShowSteps] = useState(false);

  useEffect(() => {
    // Fetched ahead so the card appears whole, not the icon after it.
    new window.Image().src = ICON;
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
    }, platform ? READY_MS : WAIT_MS);
    const installed = () => setOpen(false);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("appinstalled", installed);
    };
  }, [role, standalone, platform]);

  if (!open) return null;

  const close = () => setOpen(false);

  return (
    <aside
      aria-label="Cài ứng dụng"
      // 4.5rem clears the bottom navigation; the md offsets follow the header's height and side padding.
      className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[60] mx-auto max-w-sm rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/10 animate-in fade-in slide-in-from-bottom-2 duration-300 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40 md:bottom-auto md:left-auto md:right-6 md:top-[5.75rem] md:mx-0 md:w-[22rem] md:slide-in-from-top-2 md:phone-land:top-16 xl:right-8 2xl:right-12"
    >
      <span
        aria-hidden="true"
        className="absolute -top-[7px] right-6 hidden size-3 rotate-45 md:block border-l border-t border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
      />
      <button
        type="button"
        aria-label="Để sau"
        onClick={close}
        className="absolute right-2 top-2 grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
      >
        <X size={18} aria-hidden="true" />
      </button>

      <div className="flex items-start gap-3 pr-8">
        <Image
          src={ICON}
          alt=""
          width={48}
          height={48}
          unoptimized
          loading="eager"
          className="size-12 shrink-0 rounded-xl border border-slate-200 dark:border-slate-700"
        />
        <div className="min-w-0">
          <p className="text-base font-bold leading-6 text-slate-900 dark:text-slate-100">Cài BreadTrans</p>
          <p className="text-sm leading-5 text-slate-600 dark:text-slate-400">
            Mở bằng một biểu tượng, như một ứng dụng.
          </p>
        </div>
      </div>

      {showSteps && (
        <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <IosSteps />
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            dismissInstall();
            close();
          }}
          className="min-h-10 text-sm font-semibold text-slate-500 underline-offset-4 hover:text-slate-800 hover:underline dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
        >
          Không nhắc nữa
        </button>
        {showSteps ? (
          <button type="button" onClick={close} className={PRIMARY}>
            Đã hiểu
          </button>
        ) : platform === "prompt" ? (
          <button
            type="button"
            onClick={() => {
              close();
              void promptInstall();
            }}
            className={PRIMARY}
          >
            Cài ứng dụng
          </button>
        ) : platform === "ios" ? (
          <button type="button" onClick={() => setShowSteps(true)} className={PRIMARY}>
            Cài ứng dụng
          </button>
        ) : (
          <Link href="/hub?tab=account-install" onClick={close} className={PRIMARY}>
            Xem cách cài
          </Link>
        )}
      </div>
    </aside>
  );
}
