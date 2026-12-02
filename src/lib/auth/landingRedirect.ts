/**
 * Where the landing page sends someone who is already signed in (owner
 * 2026-12-02: typing the address of the site opens the dashboard). A learner
 * goes to the dashboard and an admin to the admin home, as after sign-in.
 * A visitor without an account stays on the landing page.
 */
export function landingRedirectTarget(user: { role?: string } | null | undefined): string | null {
  if (!user) return null;
  return user.role === "ADMIN" ? "/admin" : "/dashboard";
}
