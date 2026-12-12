/**
 * Whether the pronunciation step of a flashcard can listen, and what to tell
 * the learner when it cannot. Pure: the browser facts are passed in.
 */

export type SpeechSupport = "ok" | "missing" | "ios-installed";

/**
 * "ios-installed": iPhone or iPad running from the home screen. There
 * `webkitSpeechRecognition` exists on window, so feature detection says yes,
 * but it never starts, and asking shows a permission box that leaves the page
 * dead. Safari on the same phone is not affected, so it may still try.
 */
export function speechSupport(input: {
  userAgent: string;
  maxTouchPoints: number;
  /** Running from the home screen. */
  standalone: boolean;
  /** SpeechRecognition or webkitSpeechRecognition is on window. */
  hasApi: boolean;
}): SpeechSupport {
  if (!input.hasApi) return "missing";
  const ua = input.userAgent;
  // iPadOS calls itself a Mac; a touch screen gives it away.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && input.maxTouchPoints > 1);
  return ios && input.standalone ? "ios-installed" : "ok";
}

/** What the learner reads when listening is refused on an installed iPhone app. */
export const IOS_INSTALLED_NOTICE =
  "Phát âm bằng giọng nói chưa dùng được khi mở từ biểu tượng trên màn hình chính của iPhone. Mở BreadTrans bằng Safari để luyện phần này, hoặc bấm Tiếp tục.";

/** The same check on the browser running now (client only). */
export function currentSpeechSupport(): SpeechSupport {
  const w = window as Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return speechSupport({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone:
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    hasApi: Boolean(w.SpeechRecognition || w.webkitSpeechRecognition),
  });
}

/**
 * How long listening may take to start. The browser asks for the microphone
 * first and only then fires `start`, so this must outlast a learner reading the
 * permission box.
 */
export const SPEECH_START_TIMEOUT_MS = 15_000;

const CONTINUE ="Bạn có thể thử lại, hoặc bấm Tiếp tục.";

const BY_CODE: Record<string, string> = {
  "not-allowed": `Chưa được cấp quyền micro. Hãy cho phép micro trong cài đặt trình duyệt. ${CONTINUE}`,
  "service-not-allowed": `Trình duyệt này không cho nhận dạng giọng nói ở đây. Hãy thử mở bằng Safari hoặc Chrome. ${CONTINUE}`,
  "no-speech": `Chưa nghe thấy giọng nói. Hãy nói gần micro hơn. ${CONTINUE}`,
  "audio-capture": `Không tìm thấy micro hoạt động. ${CONTINUE}`,
  network: `Nhận dạng giọng nói cần mạng và đang bị gián đoạn. ${CONTINUE}`,
  aborted: `Phần nghe bị dừng giữa chừng. ${CONTINUE}`,
};

/** The message for a SpeechRecognition `error` code; unknown codes still say what to do next. */
export function speechErrorMessage(code: string | null | undefined): string {
  return (code && BY_CODE[code]) || `Không nhận được giọng nói. ${CONTINUE}`;
}
