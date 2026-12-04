/**
 * When the web app may be put on the home screen, and when to offer it
 * (owner 2026-12-04). Pure: the browser facts are passed in.
 */

/** "prompt": the browser's own install dialog. "ios": instructions only. */
export type InstallPlatform = "prompt" | "ios" | null;

/** Browsers on iOS other than Safari, and the web views inside other apps. */
const NOT_SAFARI = /CriOS|FxiOS|EdgiOS|OPiOS|FBAN|FBAV|Instagram|Line\/|Zalo|MicroMessenger/i;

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
  return ios && /Safari\//.test(ua) && !NOT_SAFARI.test(ua) ? "ios" : null;
}

/** The bar on the dashboard: a signed-in learner, on a phone, not yet this session. */
export function shouldOffer(input: {
  role: string | null;
  isPhone: boolean;
  platform: InstallPlatform;
  alreadyShown: boolean;
}): boolean {
  return input.role === "STUDENT" && input.isPhone && input.platform !== null && !input.alreadyShown;
}
