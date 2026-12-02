"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { landingRedirectTarget } from "@/lib/auth/landingRedirect";
import { useAuthStore } from "@/stores/authStore";

/**
 * Sends a signed-in account from the landing page to its home. The account is
 * read from the browser's own storage (the refresh cookie is scoped to
 * /api/auth and never reaches this page), so this runs after the page loads.
 * Renders nothing, so server and browser output stay the same.
 */
export function LandingRedirect() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);

  useEffect(() => {
    const target = landingRedirectTarget(user);
    if (target) router.replace(target);
  }, [user, router]);

  return null;
}
