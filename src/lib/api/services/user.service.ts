import axiosClient from "../axiosClient";

export interface UserProfile {
  id: number;
  email: string;
  role: string;
  createdAt: string;
  updatedAt: string;
  profile?: {
    id: number;
    fullName: string;
    avatar?: string;
    avatarUrl?: string;
    bio?: string;
    dateOfBirth?: string;
    phoneNumber?: string;
    address?: string;
    targetScore?: string;
  };
  stats?: {
    totalBanhRan: number;
    [key: string]: any;
  };
}

export interface UserLearningStats {
  streakCount: number;
  streakFreezes: number;
  /** Weekdays of this Vietnam week with XP (0 = T2 … 6 = CN). */
  studiedDaysThisWeek?: number[];
  totalBanhRan: number;
  quizAccuracy: number;
  speakingAccuracy: number;
  totalPoints: number;
  weeklyExp: number;
  tier: string;
  masteredVocabCount: number;
  totalQuizzesDone: number;
  totalToeicTestsDone?: number;
  hasCompletedPlacementTest?: boolean;
  latestDiagnostic?: {
    level: string;
    percentage: number;
    submittedAt: string;
  } | null;
}

export interface LearningActivity {
  id: number;
  type: string;
  title: string;
  detail: string | null;
  score: number | null;
  durationSec: number | null;
  sourceType?: string | null;
  sourceId?: string | null;
  /** Practice quiz behind the row (Listening, Reading, Writing), if any. */
  quizId?: number | null;
  occurredAt: string;
  /** The learner day (turns at 00:01, Vietnam time) the row belongs to; the server sets it. */
  dayKey?: string;
}

export interface LearningHistoryResponse {
  /** The rows of one page. A page holds whole learner days. */
  activities: LearningActivity[];
  pagination: { page: number; pageCount: number; totalRows: number };
  /** Rows per learner day for the last 7 days, oldest first, counted over all rows. */
  weekly: Array<{ dayKey: string; count: number }>;
  summary: {
    completedCount: number;
    /** The newest learner day with a row, whatever page was asked for. */
    latestActivityDayKey: string | null;
    streakCount: number;
    latestDiagnostic: {
      level: string;
      percentage: number;
      submittedAt: string;
    } | null;
    byType: Array<{ type: string; count: number; averageScore: number | null }>;
  };
}

export interface SkillProgressSummary {
  skill: "LISTENING" | "READING" | "SPEAKING" | "WRITING";
  title: string;
  categoryLabel: string;
  totalItems: number;
  completedItems: number;
  progressPercent: number;
  levelRange: string;
  badge: string;
  unitLabel: string;
  totalExercises?: number;
  completedExercises?: number;
  completedAttempts?: number;
  normalizedScore?: number | null;
  recentAverage?: number | null;
  trend?: "IMPROVING" | "DECLINING" | "STABLE" | "INSUFFICIENT_DATA";
  strongestDimension?: string | null;
  weakestDimension?: string | null;
  lastPracticedAt?: string | null;
  status?: "INSUFFICIENT_DATA" | "NEEDS_IMPROVEMENT" | "PROGRESSING" | "GOOD";
  statusLabel?: string;
  hasEnoughData?: boolean;
  dimensions?: Array<{
    key: string;
    sampleCount: number;
    averageScore: number | null;
    status: string;
    statusLabel: string;
  }>;
}

export interface OverallSkillsProgress {
  completedItems: number;
  totalItems: number;
  progressPercent: number;
  normalizedScore?: number | null;
  recentAverage?: number | null;
  trend?: "IMPROVING" | "DECLINING" | "STABLE" | "INSUFFICIENT_DATA";
  currentStreak?: number;
}

export interface UserSkillsSummaryResponse {
  skills: SkillProgressSummary[];
  overall: OverallSkillsProgress;
}

export type DailyPracticeSkill = "LISTENING" | "READING" | "SPEAKING" | "WRITING";
export type DailyPracticeReasonCode =
  | "BALANCED_START"
  | "WEAKEST_SKILL"
  | "WEAKEST_DIMENSION"
  | "NEEDS_MORE_DATA"
  | "NOT_PRACTICED_RECENTLY"
  | "DECLINING_TREND"
  | "MAINTENANCE"
  | "ACCESS_LOCKED";

export interface DailyPracticeItem {
  skill: DailyPracticeSkill;
  exerciseId: number;
  title: string;
  route: string;
  estimatedMinutes: number;
  reasonCode: DailyPracticeReasonCode;
  reasonLabel: string;
  isLocked: boolean;
  isCompleted: boolean;
  /** Speaking task type (READ_ALOUD, RESPOND_TO_QUESTION…); null for quizzes. */
  taskType?: string | null;
  priority: number;
  dimension: string | null;
}

export interface DailyPracticeResponse {
  dateKey: string;
  generatedAt: string;
  estimatedMinutes: number;
  targetActivities: number;
  completedCount: number;
  reasonSummary: string;
  items: DailyPracticeItem[];
}

export interface UserShippingProfile {
  id?: number;
  userId?: number;
  recipientName: string;
  phone: string;
  phoneDisplay?: string;
  countryCode: string;
  provinceCode: string;
  provinceName: string;
  wardCode: string;
  wardName: string;
  addressLine: string;
  formattedAddress?: string;
  shippingProfileComplete: boolean;
}

export interface UpdateShippingProfilePayload {
  recipientName: string;
  phone: string;
  provinceCode: string;
  wardCode: string;
  addressLine: string;
}

/** GET /users/me/learning-summary: "Kết quả học tập" for a period, from the learner's rows. */
export type LearningSummaryPeriod = "today" | "week" | "month" | "all" | "custom";
export type LearningSummarySkill = { count: number; seconds: number; days: number };
export interface LearningSummary {
  period: LearningSummaryPeriod;
  from: string | null;
  to: string;
  days: number | null;
  totals: { studySeconds: number; questions: number; vocabMastered: number; xp: number };
  skills: Record<"EXAM" | "READING" | "LISTENING" | "SPEAKING" | "WRITING" | "VOCAB", LearningSummarySkill>;
}

export const userService = {
  getLearningSummary: async (params: {
    period: LearningSummaryPeriod;
    from?: string;
    to?: string;
  }): Promise<LearningSummary> => {
    return await axiosClient.get("/users/me/learning-summary", { params });
  },

  /** What a practice room counted; at most 120 seconds per report. */
  addStudyTime: async (skill: string, seconds: number): Promise<{ dayKey: string; added: number }> => {
    return await axiosClient.post("/users/me/study-time", { skill, seconds });
  },

  getProfile: async (): Promise<UserProfile> => {
    return await axiosClient.get("/users/profile");
  },

  getStats: async (): Promise<UserLearningStats> => {
    return await axiosClient.get("/users/stats");
  },

  getSkillsSummary: async (): Promise<UserSkillsSummaryResponse> => {
    return await axiosClient.get("/users/skills-summary");
  },

  getSkillProgress: async (): Promise<UserSkillsSummaryResponse> => {
    return await axiosClient.get("/users/me/skill-progress");
  },

  getDailyPractice: async (): Promise<DailyPracticeResponse> => {
    return await axiosClient.get("/users/me/daily-practice");
  },

  getLearningHistory: async (page = 1, type?: string): Promise<LearningHistoryResponse> =>
    axiosClient.get("/users/learning-history", {
      params: { page, ...(type && type !== "ALL" ? { type } : {}) },
    }),

  getShippingProfile: async (): Promise<UserShippingProfile> => {
    return await axiosClient.get("/users/shipping-profile");
  },

  updateShippingProfile: async (
    payload: UpdateShippingProfilePayload
  ): Promise<UserShippingProfile> => {
    return await axiosClient.patch("/users/shipping-profile", payload);
  },
};
