export interface ListeningShortcutDefinition {
  id: "PLAY_PAUSE" | "SELECT_ANSWER" | "CHECK_OR_NEXT" | "REPLAY" | "REWIND";
  label: string;
  keys: string[];
  keyDisplay: string;
}

export const LISTENING_SHORTCUTS: readonly ListeningShortcutDefinition[] = [
  {
    id: "PLAY_PAUSE",
    label: "Phát / Dừng audio",
    keys: ["Space"],
    keyDisplay: "Space",
  },
  {
    id: "SELECT_ANSWER",
    label: "Chọn đáp án A – D",
    keys: ["1", "2", "3", "4"],
    keyDisplay: "1 · 2 · 3 · 4",
  },
  {
    id: "CHECK_OR_NEXT",
    label: "Kiểm tra / Câu tiếp",
    keys: ["Enter"],
    keyDisplay: "Enter",
  },
  {
    id: "REPLAY",
    label: "Nghe lại",
    keys: ["Control"],
    keyDisplay: "Ctrl",
  },
] as const;

/** Dictation-specific display/configuration; standard listening keeps Space. */
export const DICTATION_SHORTCUTS: readonly ListeningShortcutDefinition[] =
  LISTENING_SHORTCUTS.map((shortcut) =>
    shortcut.id === "PLAY_PAUSE"
      ? { ...shortcut, keys: ["`"], keyDisplay: "`" }
      : shortcut,
  );

export interface ListeningWorkspaceShortcutActions {
  isChecked: boolean;
  isLastQuestion: boolean;
  currentAnswer?: string | null;
  options: string[];
  canRetryDictation?: boolean;
  isDictation?: boolean;
  toggleAudio: () => void;
  replayAudio: () => void;
  selectAnswer: (answer: string) => void;
  checkAnswer: (answer?: string) => void;
  nextQuestion: () => void;
  finalSubmit: () => void;
  onUnansweredCheckAttempt?: () => void;
}

/**
 * Checks if target element is an editable field or an interactive element
 * where global shortcuts should not interfere.
 */
export function isListeningShortcutIgnored(target: EventTarget | null): boolean {
  if (!target || typeof (target as any).tagName !== "string") return false;
  const el = target as HTMLElement;
  const tagName = el.tagName.toLowerCase();

  // 1. Text input / form fields
  if (tagName === "input" || tagName === "textarea" || tagName === "select") {
    return true;
  }

  // 2. Contenteditable
  if (el.isContentEditable || (typeof el.closest === "function" && el.closest("[contenteditable='true']"))) {
    return true;
  }

  // 3. Modal dialogs or shortcut popover focus
  if (
    typeof el.closest === "function" &&
    el.closest("[data-shortcuts-popover], [role='dialog'], [aria-modal='true']")
  ) {
    return true;
  }

  return false;
}

export type ListeningShortcutResult =
  | "PLAY_PAUSE"
  | "REPLAY"
  | "SELECT_ANSWER"
  | "CHECK"
  | "NEXT"
  | "SUBMIT"
  | "UNANSWERED"
  | null;

export interface CtrlShortcutState {
  isCandidate: boolean;
}

export function createCtrlShortcutState(): CtrlShortcutState {
  return { isCandidate: false };
}

export interface KeyboardEventLike {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  metaKey?: boolean;
  repeat?: boolean;
  target?: EventTarget | null;
  preventDefault?: () => void;
}

/**
 * Handles listening keydown events.
 * Control keydown alone marks Ctrl as a standalone candidate,
 * but does NOT replay audio immediately to prevent collision with modifier shortcuts (Ctrl+C, Ctrl+V, etc.).
 */
export function handleListeningKeyDown(
  e: KeyboardEventLike,
  actions: ListeningWorkspaceShortcutActions,
  state: CtrlShortcutState = { isCandidate: false },
): ListeningShortcutResult {
  // Never hijack editable elements or popover controls
  if (isListeningShortcutIgnored(e.target ?? null)) {
    state.isCandidate = false;
    return null;
  }

  // 1. Ctrl key down
  if (e.key === "Control") {
    // When isDictation is true, parent controller skips built-in Ctrl Replay completely
    // (Dictation Replay is owned exclusively by DailyDictationWorkspace with configurable hotkey)
    if (actions.isDictation) {
      state.isCandidate = false;
      return null;
    }
    // If repeat is true (held keydown), retain current candidate status without duplicate action
    if (e.repeat) {
      return null;
    }
    // If another modifier is already active, this is a multi-modifier combination
    if (e.shiftKey || e.altKey || e.metaKey) {
      state.isCandidate = false;
      return null;
    }
    // Mark as standalone Ctrl candidate; DO NOT replay yet
    state.isCandidate = true;
    return null;
  }

  // Any non-Control key pressed cancels standalone Ctrl candidate
  state.isCandidate = false;

  // Never repeat actions when non-Control key is held down
  if (e.repeat) return null;

  // 2. Space -> Play / Pause audio for the standard listening workspace.
  // Dictation owns its separate backtick handler in DailyDictationWorkspace.
  if (e.code === "Space" || e.key === " ") {
    // Ignore if combined with modifier keys
    if (e.ctrlKey || e.altKey || e.metaKey) return null;
    // Don't hijack if focused on a clickable non-option button (e.g. exit button, note button)
    const el = e.target as HTMLElement | null;
    if (el && typeof el.closest === "function" && el.closest("button:not([data-option-card]), a")) {
      return null;
    }
    e.preventDefault?.();
    actions.toggleAudio();
    return "PLAY_PAUSE";
  }

  // 3. Enter -> Check Answer OR Next Question / Submit
  if (e.key === "Enter") {
    // Ignore if combined with Alt or Meta
    if (e.altKey || e.metaKey) return null;
    // Don't hijack if focused on a clickable non-option button (e.g. exit button)
    const el = e.target as HTMLElement | null;
    if (el && typeof el.closest === "function" && el.closest("button:not([data-option-card]), a")) {
      return null;
    }
    e.preventDefault?.();

    // If already checked and not in retryable dictation mode -> Advance
    if (actions.isChecked && !actions.canRetryDictation) {
      if (actions.isLastQuestion) {
        actions.finalSubmit();
        return "SUBMIT";
      }
      actions.nextQuestion();
      return "NEXT";
    }

    // Not checked yet: check answer if answered, else trigger validation notice
    const hasAnswer = Boolean(actions.currentAnswer && actions.currentAnswer.trim().length > 0);
    if (hasAnswer) {
      actions.checkAnswer(actions.currentAnswer ?? undefined);
      return "CHECK";
    }

    actions.onUnansweredCheckAttempt?.();
    return "UNANSWERED";
  }

  // 4. 1 / 2 / 3 / 4 -> Select option A / B / C / D
  if (["1", "2", "3", "4"].includes(e.key)) {
    if (e.ctrlKey || e.altKey || e.metaKey) return null;
    if (!actions.isChecked && !actions.isDictation) {
      const optIdx = parseInt(e.key, 10) - 1;
      const chosen = actions.options[optIdx];
      if (chosen) {
        e.preventDefault?.();
        actions.selectAnswer(chosen);
        return "SELECT_ANSWER";
      }
    }
  }

  return null;
}

/**
 * Handles listening keyup events.
 * If Control was pressed and released standalone without intervening keys,
 * triggers Replay audio exactly once.
 */
export function handleListeningKeyUp(
  e: KeyboardEventLike,
  actions: ListeningWorkspaceShortcutActions,
  state: CtrlShortcutState,
): ListeningShortcutResult {
  if (isListeningShortcutIgnored(e.target ?? null)) {
    state.isCandidate = false;
    return null;
  }

  // When isDictation is true, parent controller skips built-in Ctrl Replay completely
  if (actions.isDictation) {
    state.isCandidate = false;
    return null;
  }

  if (e.key === "Control") {
    if (state.isCandidate) {
      state.isCandidate = false;
      actions.replayAudio();
      return "REPLAY";
    }
    state.isCandidate = false;
    return null;
  }

  // Non-Control key released ensures candidate is cancelled
  state.isCandidate = false;
  return null;
}

/**
 * Supported configurable modifier hotkeys for dictation replay.
 */
export type DictationReplayKey = "Ctrl" | "Alt" | "Shift";

export interface DictationReplayState {
  candidate: DictationReplayKey | null;
}

export function createDictationReplayState(): DictationReplayState {
  return { candidate: null };
}

export function getModifierReplayKey(key: string): DictationReplayKey | null {
  if (key === "Control") return "Ctrl";
  if (key === "Alt") return "Alt";
  if (key === "Shift") return "Shift";
  return null;
}

/**
 * Handles keydown for dictation replay candidate model.
 * Returns true if a standalone candidate was marked, false otherwise.
 */
export function handleDictationReplayKeyDown(
  e: KeyboardEventLike,
  configuredReplayKey: DictationReplayKey,
  state: DictationReplayState,
): boolean {
  const pressedModifier = getModifierReplayKey(e.key);

  if (pressedModifier === configuredReplayKey) {
    // Repeated keydown while held: preserve candidate without duplicate trigger
    if (e.repeat) {
      return state.candidate === configuredReplayKey;
    }

    // Cancel candidate if another modifier is active (e.g. Ctrl+Alt, Shift+Ctrl, Meta)
    const hasOtherModifier =
      (configuredReplayKey !== "Ctrl" && Boolean(e.ctrlKey)) ||
      (configuredReplayKey !== "Alt" && Boolean(e.altKey)) ||
      (configuredReplayKey !== "Shift" && Boolean(e.shiftKey)) ||
      Boolean(e.metaKey);

    if (hasOtherModifier) {
      state.candidate = null;
      return false;
    }

    state.candidate = configuredReplayKey;
    return true;
  }

  // Any non-configured keydown cancels candidate (e.g. letters, numbers, arrow keys, Tab, etc.)
  state.candidate = null;
  return false;
}

/**
 * Handles keyup for dictation replay candidate model.
 * Triggers onReplay exactly once if the released key matches the candidate.
 */
export function handleDictationReplayKeyUp(
  e: KeyboardEventLike,
  configuredReplayKey: DictationReplayKey,
  state: DictationReplayState,
  onReplay: () => void,
): boolean {
  const releasedModifier = getModifierReplayKey(e.key);

  if (releasedModifier === configuredReplayKey) {
    if (state.candidate === configuredReplayKey) {
      state.candidate = null;
      onReplay();
      return true;
    }
    state.candidate = null;
    return false;
  }

  // Any other key released cancels candidate
  state.candidate = null;
  return false;
}

export function handleDictationReplayBlur(state: DictationReplayState): void {
  state.candidate = null;
}

export interface DictationReplayController {
  handleKeyDown: (e: KeyboardEventLike) => boolean;
  handleKeyUp: (e: KeyboardEventLike) => boolean;
  handleBlur: () => void;
  reset: () => void;
  getState: () => DictationReplayState;
}

export function createDictationReplayController(
  getReplayKey: () => DictationReplayKey,
  onReplay: () => void,
): DictationReplayController {
  const state = createDictationReplayState();

  return {
    handleKeyDown: (e: KeyboardEventLike): boolean => {
      return handleDictationReplayKeyDown(e, getReplayKey(), state);
    },
    handleKeyUp: (e: KeyboardEventLike): boolean => {
      return handleDictationReplayKeyUp(e, getReplayKey(), state, onReplay);
    },
    handleBlur: () => {
      handleDictationReplayBlur(state);
    },
    reset: () => {
      handleDictationReplayBlur(state);
    },
    getState: () => ({ ...state }),
  };
}

/**
 * Creates an encapsulated listening shortcut controller managing deterministic key state.
 */
export function createListeningShortcutController(
  getActions: () => ListeningWorkspaceShortcutActions,
) {
  const state = createCtrlShortcutState();

  return {
    handleKeyDown: (e: KeyboardEventLike): ListeningShortcutResult => {
      return handleListeningKeyDown(e, getActions(), state);
    },
    handleKeyUp: (e: KeyboardEventLike): ListeningShortcutResult => {
      return handleListeningKeyUp(e, getActions(), state);
    },
    handleBlur: () => {
      state.isCandidate = false;
    },
    reset: () => {
      state.isCandidate = false;
    },
    getState: () => ({ ...state }),
  };
}

/**
 * Backward-compatible wrapper for keydown events.
 */
export function handleListeningKeyboardShortcut(
  e: KeyboardEventLike,
  actions: ListeningWorkspaceShortcutActions,
  state?: CtrlShortcutState,
): ListeningShortcutResult {
  return handleListeningKeyDown(e, actions, state);
}

/**
 * The shortcuts popover for the current question. Choosing an option (a click
 * or 1–4) already grades a multiple-choice question, so there Enter only moves
 * on; a dictation line still needs Enter to be checked. Rewind is handled by
 * the audio player, so it is listed here and nowhere in the key handler.
 */
export function listeningShortcutLegend(isDictation: boolean): ListeningShortcutDefinition[] {
  const legend: ListeningShortcutDefinition[] = [];
  for (const shortcut of LISTENING_SHORTCUTS) {
    if (shortcut.id === "SELECT_ANSWER") {
      if (!isDictation) legend.push({ ...shortcut, label: "Chọn đáp án A – D (chấm ngay)" });
    } else if (shortcut.id === "CHECK_OR_NEXT") {
      legend.push({ ...shortcut, label: isDictation ? "Kiểm tra / Câu tiếp" : "Câu tiếp / Nộp bài" });
    } else {
      legend.push(shortcut);
    }
  }
  legend.push({ id: "REWIND", label: "Lùi 5 giây", keys: ["Shift", "ArrowLeft"], keyDisplay: "Shift + ←" });
  return legend;
}

/**
 * The shortcuts popover of a dictation (Nghe chép) page: no A-D choice, play
 * is the backtick, and "Nghe lại" shows the key the learner picked in
 * Cài đặt (default Ctrl).
 */
export function dictationShortcutLegend(
  replayKey: DictationReplayKey,
): ListeningShortcutDefinition[] {
  return listeningShortcutLegend(true).map((shortcut) => {
    if (shortcut.id === "PLAY_PAUSE") return { ...shortcut, keys: ["`"], keyDisplay: "`" };
    if (shortcut.id === "REPLAY") return { ...shortcut, keyDisplay: replayKey };
    return shortcut;
  });
}
