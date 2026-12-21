"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/components/navigation/AppHeader";
import { AppFooter } from "@/components/navigation/AppFooter";
import { BackToTop } from "@/components/navigation/BackToTop";
import { LevelUpWatcher } from "@/components/gamification/LevelUpWatcher";
import { MobileBottomNav } from "@/components/navigation/MobileBottomNav";
import { userService } from "@/lib/api/services/user.service";
import { useAuthStore } from "@/stores/authStore";
import { useAuthSyncStore } from "@/stores/authSyncStore";
import { useGamificationStore } from "@/stores/gamificationStore";
import { LearningFocusProvider, useLearningFocusMode } from "@/contexts/LearningFocusContext";
import { isLearningFocusRoute } from "@/lib/practice/focusMode";
import { studySkillFor } from "@/lib/practice/studyTime";
import { useStudyTimer } from "@/lib/practice/useStudyTimer";
import { useLearnerPresence } from "@/modules/pet/useLearnerPresence";
import { shouldResetScrollOnPathChange } from "@/lib/navigation/forwardScrollPolicy";

const FloatingAiTutor = dynamic(
  () =>
    import("@/components/FloatingAiTutor").catch((err) => {
      console.warn("FloatingAiTutor chunk load failed (stale chunk after server restart):", err);
      return { default: () => null };
    }),
  { ssr: false }
);

const FloatingCompanionPet = dynamic(
  () =>
    import("@/modules/pet/components/FloatingCompanionPet").catch((err) => {
      console.warn("FloatingCompanionPet chunk load failed (stale chunk after server restart):", err);
      return { default: () => null };
    }),
  { ssr: false }
);
const emptySubscribe = () => () => {};

function isGuestAllowedRoute(pathname: string): boolean {
  const guestPrefixes = [
    "/listening",
    "/speaking",
    "/reading",
    "/writing",
    "/exams",
    "/toeic",
    "/market",
    "/arena",
    "/ranking",
    "/flashcard",
    "/grammar",
    "/learn",
    "/diagnostic",
    "/vocabulary",
    "/plans",
  ];
  return guestPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(prefix + "/"));
}

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { user, logout } = useAuthStore();
  const setStats = useGamificationStore((state) => state.setStats);
  const isReady = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const isGuestAllowed = isGuestAllowedRoute(pathname);

  const { data: learningStats } = useQuery({
    queryKey: ["user-stats", user?.id],
    queryFn: userService.getStats,
    enabled: isReady && user?.role === "STUDENT",
    staleTime: 60_000,
  });

  // A tab opened with "Open in new tab" may get its session from another tab
  // a moment after it loads; wait for that answer before sending it to /login.
  const authSettled = useAuthSyncStore((state) => state.settled);

  useEffect(() => {
    if (isReady && authSettled && (!user || user.role !== "STUDENT") && !isGuestAllowed) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
    }
  }, [isReady, authSettled, user, router, pathname, isGuestAllowed]);

  useEffect(() => {
    if (!user || user.role !== "STUDENT") return;
    const handleLogout = () => {
      queryClient.clear();
      logout();
      router.replace("/");
    };
    window.addEventListener("breadtrans:logout", handleLogout);
    return () => window.removeEventListener("breadtrans:logout", handleLogout);
  }, [logout, queryClient, router, user]);

  useEffect(() => {
    if (!learningStats) return;
    setStats({
      breads: learningStats.totalBanhRan,
      streak: learningStats.streakCount,
      streakFreezes: learningStats.streakFreezes,
      exp: learningStats.weeklyExp,
      totalXp: learningStats.totalPoints,
    });
  }, [learningStats, setStats]);

  if (!isReady) return null;
  if ((!user || user.role !== "STUDENT") && !isGuestAllowed) return null;

  const isPetManagementPage = pathname === "/pet";

  return (
    <LearningFocusProvider>
      {/* A toast when the learner or the thú ảo goes up a level (owner 2026-11-24). */}
      {user?.role === "STUDENT" && <LevelUpWatcher userId={user.id} totalXp={learningStats?.totalPoints} />}
      <StudentLayoutContent
        user={user}
        isPetManagementPage={isPetManagementPage}
      >
        {children}
      </StudentLayoutContent>
    </LearningFocusProvider>
  );
}

function StudentLayoutContent({
  children,
  user,
  isPetManagementPage,
}: {
  children: React.ReactNode;
  user: any;
  isPetManagementPage: boolean;
}) {
  const pathname = usePathname();
  const isHistoryPopRef = useRef(false);
  const { isFocusMode } = useLearningFocusMode();
  const isPracticeRoomPage = isFocusMode || isLearningFocusRoute(pathname);
  // Time in the practice rooms, for "Thời gian học" on the dashboard (owner 2026-11-26).
  useStudyTimer(user ? studySkillFor(pathname, isFocusMode) : null);
  // The pet greets a new session only; this keeps "last on the site" fresh where the pet is hidden.
  useLearnerPresence(user?.role === "STUDENT" ? user.id : null);
  const isPracticeCatalogPage = ["/listening", "/speaking", "/reading", "/writing", "/exams", "/toeic", "/flashcard", "/arena", "/ranking"].includes(pathname);
  // Result pages use the full width like the catalogs; the page caps itself at 1440 px (owner 2026-11-12).
  const isResultPage = /^\/(listening|reading|writing|exams)\/submissions\/[^/]+$/.test(pathname) || pathname === "/mistakes";
  const isDiagnosticRoute = pathname === "/diagnostic" || pathname.startsWith("/diagnostic/");

  // App Router keeps this shared learner layout mounted across page changes.
  // Restore browser Back/Forward natively, but make a new content route begin
  // at the top rather than inheriting the previous page's scroll position.
  useEffect(() => {
    const markHistoryPop = () => {
      isHistoryPopRef.current = true;
    };
    window.addEventListener("popstate", markHistoryPop);
    return () => window.removeEventListener("popstate", markHistoryPop);
  }, []);

  useEffect(() => {
    const isHistoryNavigation = isHistoryPopRef.current;
    if (!shouldResetScrollOnPathChange({ isHistoryNavigation })) {
      isHistoryPopRef.current = false;
      return;
    }
    const frame = window.requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: "auto" }));
    return () => window.cancelAnimationFrame(frame);
  }, [pathname]);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background text-foreground antialiased selection:bg-amber-600 selection:text-white font-['Quicksand',sans-serif] transition-colors duration-150">
      {!isPracticeRoomPage && <AppHeader />}
      <main
        className={`min-w-0 w-full ${
          isPracticeRoomPage
            ? "flex-1 flex flex-col max-w-none p-0"
            : isPracticeCatalogPage || isResultPage
              ? "w-full flex-1 max-w-none px-4 sm:px-6 lg:px-8 xl:px-10 py-4 sm:py-6 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-8"
              : "mx-auto flex-1 max-w-7xl px-4 py-4 sm:px-6 sm:py-8 lg:px-8 xl:px-10 2xl:px-12 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-8"
        }`}
      >
        {children}
      </main>
      {/* The Arena is a play space; owner 2026-11-09: no footer under its games. */}
      {!isPracticeRoomPage && pathname !== "/arena" && <AppFooter />}
      {/* Not on the arena below md: its music bar opens in that corner (owner 2026-12-02). */}
      {!isPracticeRoomPage && <BackToTop className={pathname === "/arena" ? "max-md:hidden" : ""} />}
      {user && !isPracticeRoomPage && !isDiagnosticRoute && <FloatingAiTutor />}
      {/* The dashboard has the pet too: it greets there and walks about (owner 2026-12-21). */}
      {user && !isPracticeRoomPage && !isPetManagementPage && !isDiagnosticRoute && <FloatingCompanionPet />}
      {!isPracticeRoomPage && <MobileBottomNav />}
    </div>
  );
}
