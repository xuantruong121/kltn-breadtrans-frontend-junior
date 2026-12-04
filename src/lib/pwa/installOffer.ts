/**
 * When the web app may be put on the home screen, and when to offer it
 * (owner 2026-12-04). Pure: the browser facts are passed in.
 */

/** "prompt": the browser's own install dialog. "ios": instructions only. */
export type InstallPlatform = "prompt" | "ios" | null;

/**
 * Web views inside other apps: no "add to home screen" there. Safari and, since
 * iOS 16.4, Chrome, Edge and Firefox have it in their share menu.
 */
const IN_APP = /FBAN|FBAV|Instagram|Line\/|Zalo|MicroMessenger/i;

export function installPlatform(input: {
  userAgent: string;
  /** The browser fired beforeinstallprompt and it has not been used. */
  hasPrompt: boolean;
  /** Already running from the home screen. */
  standalone: boolean;
  maxTouchPoints: number;
}): InstallPlatform {
  if (input.standalone) return null;
  if (input.hasPrompt) return "prompt";
  const ua = input.userAgent;
  // iPadOS calls itself a Mac; a touch screen gives it away.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && input.maxTouchPoints > 1);
  return ios && /Safari\//.test(ua) && !IN_APP.test(ua) ? "ios" : null;
}

/**
 * The card on the dashboard: a signed-in learner, computer or phone, not yet
 * this session. It shows even when the browser has not offered an install, so
 * that the learner can still read how.
 */
export function shouldOffer(input: {
  role: string | null;
  /** Already running from the home screen. */
  standalone: boolean;
  alreadyShown: boolean;
  /** "Không nhắc nữa", or the app was installed from this browser. */
  dismissed: boolean;
}): boolean {
  return input.role === "STUDENT" && !input.standalone && !input.alreadyShown && !input.dismissed;
}
