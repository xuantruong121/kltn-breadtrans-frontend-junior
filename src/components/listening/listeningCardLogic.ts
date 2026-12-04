import type { ListeningPracticeCatalogItem } from "@/lib/api/services/quiz.service";

export type ListeningCardStatus =
  | "COMPLETED"
  | "IN_PROGRESS"
  | "NOT_STARTED"
  | "LOCKED";

export type DifficultyLevel = "ALL" | "BASIC" | "INTERMEDIATE" | "ADVANCED";

export interface DifficultyConfig {
  label: string;
  badgeClass: string;
  dotClass: string;
}

export const LISTENING_DIFFICULTY_CONFIG: Record<string, DifficultyConfig> = {
  BEGINNER: {
    label: "Cơ bản",
    badgeClass:
      "bg-emerald-50 text-emerald-800 border-emerald-200 font-bold dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60",
    dotClass: "bg-emerald-500",
  },
  INTERMEDIATE: {
    label: "Trung cấp",
    badgeClass:
      "bg-amber-50 text-amber-800 border-amber-200 font-bold dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60",
    dotClass: "bg-amber-500",
  },
  ADVANCED: {
    label: "Nâng cao",
    badgeClass:
      "bg-rose-50 text-rose-800 border-rose-200 font-bold dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60",
    dotClass: "bg-rose-500",
  },
};

export interface CefrBadgeConfig {
  code: string;
  label: string;
  badgeClass: string;
}

/**
 * Standardized CEFR level badging:
 * A1/A2: emerald, B1/B2: amber, C1: rose
 */
export function resolveCefrBadge(levels?: string[] | string): CefrBadgeConfig {
  const raw = (Array.isArray(levels) ? levels.join(" ") : levels || "").toUpperCase();
  if (raw.includes("C1") || raw.includes("C2") || raw.includes("ADVANCED") || raw.includes("NÂNG CAO")) {
    return {
      code: "C1",
      label: "Nâng cao",
      badgeClass:
        "bg-rose-50 text-rose-800 border-rose-200 font-bold dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60",
    };
  }
  if (
    raw.includes("B1") ||
    raw.includes("B2") ||
    raw.includes("INTERMEDIATE") ||
    raw.includes("TRUNG CẤP")
  ) {
    const code = raw.includes("B1") && raw.includes("B2") ? "B1 / B2" : raw.includes("B2") ? "B2" : "B1 / B2";
    return {
      code,
      label: "Trung cấp",
      badgeClass:
        "bg-amber-50 text-amber-800 border-amber-200 font-bold dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60",
    };
  }
  return {
    code: "A1 / A2",
    label: "Cơ bản",
    badgeClass:
      "bg-emerald-50 text-emerald-800 border-emerald-200 font-bold dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60",
  };
}

export interface FormatThemeConfig {
  hoverBorderClass: string;
  iconContainerClass: string;
  themeName: "sky" | "indigo" | "emerald" | "amber" | "default";
}

/**
 * Skill-aligned format-based theme accents:
 * - Comprehension / Nghe hiểu: sky-blue
 * - Dictation / Nghe chép: warm indigo/violet
 * - Dialogue / Hội thoại ngắn: fresh emerald/teal
 */
export function resolveListeningFormatTheme(formatTag: string): FormatThemeConfig {
  switch (formatTag) {
    case "Nghe chép":
      return {
        themeName: "indigo",
        hoverBorderClass: "hover:border-indigo-300 dark:hover:border-indigo-600",
        iconContainerClass:
          "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-800/60",
      };
    case "Hội thoại ngắn":
      return {
        themeName: "emerald",
        hoverBorderClass: "hover:border-emerald-300 dark:hover:border-emerald-600",
        iconContainerClass:
          "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-800/60",
      };
    case "Nghe hiểu":
    case "Mô tả tranh":
    case "Hỏi - Đáp":
    case "Bài nói chuyện":
    default:
      return {
        themeName: "sky",
        hoverBorderClass: "hover:border-sky-300 dark:hover:border-sky-600",
        iconContainerClass:
          "bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400 border border-sky-100 dark:border-sky-800/60",
      };
  }
}

/**
 * The icon in front of a listening card's format tag (glossary.ts): two
 * people for a dialogue, a megaphone for a talk, none otherwise.
 */
export function listeningFormatIcon(formatTag: string): "dialogue" | "talk" | null {
  if (formatTag === "Hội thoại ngắn") return "dialogue";
  if (formatTag === "Bài nói chuyện") return "talk";
  return null;
}

/**
 * Resolves authentic audio accent tags (US / UK English)
 */
export function resolveAudioAccentTag(
  quiz: ListeningPracticeCatalogItem,
): { flag: string; label: string } {
  const accents = Array.isArray(quiz.accents) ? quiz.accents : [];
  if (accents.includes("UK")) {
    return { flag: "🇬🇧", label: "UK English" };
  }
  const title = (quiz.title || "").toLowerCase();
  if (title.includes("uk") || title.includes("british") || title.includes("anh - anh")) {
    return { flag: "🇬🇧", label: "UK English" };
  }
  return { flag: "🇺🇸", label: "US English" };
}

/**
 * Matches exercise difficulty accommodating composite/hybrid difficulty tags.
 */
export function matchesListeningDifficulty(
  itemDifficulty: string,
  selected: DifficultyLevel,
): boolean {
  if (selected === "ALL") return true;
  const normalized = (itemDifficulty || "").toLowerCase();
  if (selected === "BASIC") {
    return (
      normalized.includes("cơ bản") ||
      normalized.includes("basic") ||
      normalized.includes("beginner") ||
      normalized.includes("a1") ||
      normalized.includes("a2")
    );
  }
  if (selected === "INTERMEDIATE") {
    return (
      normalized.includes("trung cấp") ||
      normalized.includes("intermediate") ||
      normalized.includes("b1") ||
      normalized.includes("b2")
    );
  }
  if (selected === "ADVANCED") {
    return (
      normalized.includes("nâng cao") ||
      normalized.includes("advanced") ||
      normalized.includes("c1") ||
      normalized.includes("c2")
    );
  }
  return true;
}

/**
 * Resolves expressive format tag for listening item.
 */
export function resolveListeningFormatTag(
  quiz: ListeningPracticeCatalogItem,
): string {
  const title = (quiz.title || "").toLowerCase();
  const mode = (quiz.mode || "").toUpperCase();

  if (mode === "DICTATION" || title.includes("chép") || title.includes("dictation")) {
    return "Nghe chép";
  }
  if (
    title.includes("part 1") ||
    title.includes("tranh") ||
    title.includes("mô tả tranh") ||
    title.includes("photograph")
  ) {
    return "Mô tả tranh";
  }
  if (
    title.includes("part 2") ||
    title.includes("hỏi đáp") ||
    title.includes("hỏi - đáp") ||
    title.includes("question response")
  ) {
    return "Hỏi - Đáp";
  }
  if (
    mode === "DIALOGUE" ||
    title.includes("part 3") ||
    title.includes("hội thoại") ||
    title.includes("conversation")
  ) {
    return "Hội thoại ngắn";
  }
  if (
    title.includes("part 4") ||
    title.includes("thông báo") ||
    title.includes("bài nói") ||
    title.includes("talk")
  ) {
    return "Bài nói chuyện";
  }
  return "Nghe hiểu";
}

/** The item's own description, or nothing: no sentence per format. */
export function resolveListeningPedagogicalDescription(
  quiz: ListeningPracticeCatalogItem,
): string {
  return quiz.description?.trim() ?? "";
}

/**
 * Resolves high-level skill micro-badges (max 2 pills) without leaking question content.
 */
export function resolveListeningSkillTags(
  quiz: ListeningPracticeCatalogItem,
): string[] {
  const formatTag = resolveListeningFormatTag(quiz);
  const accents = Array.isArray(quiz.accents) && quiz.accents.length > 0 ? quiz.accents : [];

  if (accents.includes("US") || accents.includes("UK")) {
    const accentTag = accents.includes("US") ? "Giọng Mỹ (US)" : "Giọng Anh (UK)";
    switch (formatTag) {
      case "Mô tả tranh":
        return ["Nhận diện không gian", accentTag];
      case "Hỏi - Đáp":
        return ["Bắt từ khóa 5W1H", accentTag];
      case "Hội thoại ngắn":
        return ["Suy luận ngữ cảnh", accentTag];
      case "Bài nói chuyện":
        return ["Bắt ý then chốt", accentTag];
      case "Nghe chép":
        return ["Âm nối & Âm nuốt", accentTag];
      default:
        return ["Bắt từ khóa chính", accentTag];
    }
  }

  switch (formatTag) {
    case "Mô tả tranh":
      return ["Hành động & Đồ vật", "Từ vựng thị giác"];
    case "Hỏi - Đáp":
      return ["Bắt từ khóa 5W1H", "Tránh bẫy đồng âm"];
    case "Hội thoại ngắn":
      return ["Suy luận ngữ cảnh", "Ý định người nói"];
    case "Bài nói chuyện":
      return ["Bắt thông tin chính", "Chi tiết lịch trình"];
    case "Nghe chép":
      return ["Nhận diện âm nuốt", "Chính tả chuẩn xác"];
    default:
      return ["Bắt từ khóa chính", "Độ trôi chảy"];
  }
}

/**
 * Computes listening card state machine status.
 */
export function computeListeningCardStatus(params: {
  isAuthenticated: boolean;
  isCompleted?: boolean;
  isSpotlight?: boolean;
  inProgress?: boolean;
  isLocked?: boolean;
}): ListeningCardStatus {
  const { isAuthenticated, isCompleted, inProgress, isLocked } = params;
  if (isLocked) return "LOCKED";
  if (!isAuthenticated) return "LOCKED";
  if (isCompleted) return "COMPLETED";
  // Spotlight only highlights a recommended card and must not fabricate
  // partial progress.
  if (inProgress) return "IN_PROGRESS";
  return "NOT_STARTED";
}
