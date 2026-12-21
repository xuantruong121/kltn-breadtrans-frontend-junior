"use client";

import React, { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { storyService } from "@/lib/api/services/story.service";
import { MysteryGame } from "@/modules/mystery/components/MysteryGame";
import { useStoryOpen } from "@/modules/mystery/useStoryOpen";

const LOBBY = "/arena?game=mystery";

/**
 * Thám Tử Bánh Mì's playing screen. The lobby on /arena opens the case; this
 * page plays the case the server holds (a reload comes back to the same scene).
 * With no case open it returns to the lobby.
 */
export default function MysteryPage() {
  return (
    <Suspense fallback={null}>
      <MysteryCase />
    </Suspense>
  );
}

function MysteryCase() {
  const router = useRouter();
  const caseId = useSearchParams().get("case") ?? "case-01";
  const { user } = useAuthStore();
  const isGuest = !user || user.role !== "STUDENT";
  const storyOpen = useStoryOpen();

  const { data, isFetched, isError, refetch } = useQuery({
    queryKey: ["story-current", user?.id, caseId],
    queryFn: () => storyService.current(caseId),
    enabled: !isGuest && storyOpen !== false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (isGuest || (isFetched && !isError && !data)) router.replace(LOBBY);
    // Shut in production until the owner opens it: back to the Arena's first game.
    if (storyOpen === false) router.replace("/arena");
  }, [isGuest, isFetched, isError, data, storyOpen, router]);

  if (isError) {
    return (
      <div role="alert" className="mx-auto max-w-md py-24 text-center">
        <p className="text-slate-800 dark:text-slate-200">Không mở được hồ sơ vụ án. Vui lòng thử lại.</p>
        <div className="mt-4 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => void refetch()}
            className="min-h-12 rounded-lg bg-amber-500 px-6 font-bold text-white hover:bg-amber-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            Thử lại
          </button>
          <button
            type="button"
            onClick={() => router.push(LOBBY)}
            className="min-h-12 rounded-lg border border-slate-300 px-5 font-semibold text-slate-800 hover:border-amber-500 focus-visible:outline-2 focus-visible:outline-amber-500 dark:border-slate-600 dark:text-slate-200"
          >
            Về Đấu trường
          </button>
        </div>
      </div>
    );
  }
  if (!data || !user) {
    return (
      <p className="flex items-center justify-center gap-2 py-24 text-slate-600 dark:text-slate-300">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> Đang mở hồ sơ…
      </p>
    );
  }
  return <MysteryGame caseId={caseId} userId={user.id} initial={data} onExit={() => router.push(LOBBY)} />;
}
