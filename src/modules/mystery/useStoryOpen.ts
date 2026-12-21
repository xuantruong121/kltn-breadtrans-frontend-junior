"use client";

import { useQuery } from "@tanstack/react-query";
import { storyService } from "@/lib/api/services/story.service";
import { useAuthStore } from "@/stores/authStore";

/**
 * Whether Thám Tử Bánh Mì is open: true or false once the server has said,
 * undefined while waiting, for a guest, or when the question failed. Callers
 * hide the game only on `false`, and the card only shows on `true`.
 */
export function useStoryOpen(): boolean | undefined {
  const { user } = useAuthStore();
  const isStudent = Boolean(user) && user?.role === "STUDENT";
  const { data } = useQuery({
    queryKey: ["story-status", user?.id],
    queryFn: storyService.status,
    enabled: isStudent,
    staleTime: 60_000,
    retry: false,
  });
  return data?.open;
}
