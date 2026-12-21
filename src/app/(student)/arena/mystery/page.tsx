"use client";

import React, { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { storyService } from "@/lib/api/services/story.service";
import { MysteryGame } from "@/modules/mystery/components/MysteryGame";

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

  const { data, isFetched } = useQuery({
    queryKey: ["story-current", user?.id, caseId],
    queryFn: () => storyService.current(caseId),
    enabled: !isGuest,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (isGuest || (isFetched && !data)) router.replace(LOBBY);
  }, [isGuest, isFetched, data, router]);

  if (!data || !user) {
    return (
      <p className="flex items-center justify-center gap-2 py-24 text-slate-600 dark:text-slate-300">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> Đang mở hồ sơ…
      </p>
    );
  }
  return <MysteryGame caseId={caseId} userId={user.id} initial={data} onExit={() => router.push(LOBBY)} />;
}
