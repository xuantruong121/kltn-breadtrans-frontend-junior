import axiosClient from "../axiosClient";
import type { BadgeFacts } from "@/modules/arena/badges";

export interface Badge {
  id: number;
  name: string;
  description: string;
  imageUrl: string;
  criteria: any;
  points: number;
}

export interface UserBadge {
  id: number;
  badgeId: number;
  userId: number;
  /** UserBadge.awardedAt in the schema. */
  awardedAt: string;
  badge: Badge;
}

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  avatarFrame?: string | null;
  badgeKey?: string | null;
  weeklyExp: number;
  totalPoints: number;
  tier: string;
  isCurrentUser?: boolean;
}

export interface LeaderboardCurrentUserRank {
  rank: number;
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  avatarFrame?: string | null;
  badgeKey?: string | null;
  tier: string;
  totalPoints: number;
  weeklyExp: number;
  isCurrentUser: boolean;
}

export interface LeaderboardResponse {
  tier: string;
  scope: string;
  entries: LeaderboardEntry[];
  currentUserRank: LeaderboardCurrentUserRank | null;
  /** Learners in the listed tier (every learner for scope=all). */
  tierSize?: number;
}

/** GET /gamification/arena/stats: the learner's record from settled matches. */
export interface ArenaStats {
  played: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number | null;
  currentWinStreak: number;
  longestWinStreak: number;
  netBanh: number;
}

export type RankingMetric = "xp" | "time" | "streak" | "referral";
export type RankingPeriod = "today" | "week" | "month" | "all";

export interface RankingEntry {
  rank: number;
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  avatarFrame?: string | null;
  badgeKey?: string | null;
  level: number;
  tier: string;
  value: number;
}

/** The learner's place in the weekly league, as the Monday reset will move them. */
export interface LeagueStanding {
  tier: string;
  rankInTier: number;
  tierSize: number;
  promoteCount: number;
  demoteFrom: number | null;
  xpToPromotion: number | null;
  inDemotionZone: boolean;
  xpToLeaveDemotion: number | null;
}

export interface RankingResponse {
  metric: RankingMetric;
  period: RankingPeriod;
  entries: RankingEntry[];
  total: number;
  me: { rank: number | null; value: number; level: number; tier: string; league: LeagueStanding | null; record?: number } | null;
}

export type HallOfFameEntry = {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  avatarFrame?: string | null;
  badgeKey?: string | null;
  value: number;
} | null;
export interface HallOfFame {
  xp: HallOfFameEntry;
  streak: HallOfFameEntry;
  referral: HallOfFameEntry;
}

export interface RankingActivity {
  id: string;
  name: string;
  avatarUrl: string | null;
  text: string;
  kind: "study" | "badge" | "arena" | "level" | "streak";
  at: string;
}

export interface Pet {
  id: number;
  name: string;
  health: number;
  happiness: number;
  satiety: number;
  level: number;
  exp: number;
  lastFedAt: string | null;
  stateUpdatedAt?: string;
  roster?: Record<
    string,
    {
      level: number;
      exp: number;
      health: number;
      happiness: number;
      satiety?: number;
      lastFedAt: string | null;
      stateUpdatedAt?: string;
      dailyFeedDateKey?: string | null;
      dailyFeedCount?: number;
      dailyRewardedFeedCount?: number;
    }
  > | null;
  /** Feeding eligibility and satiety are derived server-side. */
  canFeed?: boolean;
  nextFeedAt?: null;
  feedCost?: number;
  satietyState?: "FULL" | "NORMAL" | "HUNGRY" | "VERY_HUNGRY";
  dailyFeedCount?: number;
  dailyRewardedFeedCount?: number;
  dailyRewardLimit?: number;
  feedExpReward?: number;
}

export interface DailyQuest {
  id: number;
  title: string;
  description: string | null;
  targetValue: number;
  type: string;
  rewardXP: number;
  rewardBanh: number;
}

export interface QuestProgress {
  id: number;
  questId: number;
  currentValue: number;
  isCompleted: boolean;
  quest: DailyQuest;
}

export interface TodayQuestItem {
  id: number;
  questId: number;
  title?: string;
  description?: string | null;
  type?: string;
  currentValue: number;
  targetValue?: number;
  rewardXP?: number;
  rewardBanh?: number;
  isCompleted: boolean;
  progressPercent?: number;
  actionLabel?: string;
  actionUrl?: string;
  quest?: DailyQuest;
}

export interface LearningActivityItem {
  id: number;
  userId: number;
  type: string;
  targetId?: number | null;
  metadata?: any;
  occurredAt: string;
  createdAt?: string;
}

export interface WeeklyQuestItem {
  questId: number;
  type: "WEEKLY_STUDY_DAYS" | "WEEKLY_EXERCISES" | "WEEKLY_HIGH_SCORES";
  title: string;
  description: string;
  currentValue: number;
  targetValue: number;
  rewardBanh: number;
  isCompleted: boolean;
}

export interface DashboardTodayResponse {
  weeklyQuests?: WeeklyQuestItem[];
  dateKey: string;
  timezone: string;
  timeZone?: string;
  quests: TodayQuestItem[];
  activities: LearningActivityItem[];
  summary: {
    completedCount: number;
    totalCount: number;
    progressPercent: number;
    earnedXp: number;
    earnedBanh: number;
  };
}

/** GET /gamification/badges/progress: what the badge rules count. */
export interface BadgeProgress {
  facts: BadgeFacts;
  rules: Record<string, number>;
}

export interface ArenaSnippet {
  rank: number | null;
  tier: string;
  message: string;
}

export const gamificationService = {
  getMyBadges: async (): Promise<UserBadge[]> => {
    return await axiosClient.get("/gamification/badges/me");
  },
  
  getBadgeProgress: async (): Promise<BadgeProgress> => {
    return await axiosClient.get("/gamification/badges/progress");
  },

  getArenaStats: async (): Promise<ArenaStats> => {
    return await axiosClient.get("/gamification/arena/stats");
  },

  /** Bảng xếp hạng: top 50 for a metric and period, and the learner's own place. */
  getRanking: async (metric: RankingMetric, period: RankingPeriod): Promise<RankingResponse> => {
    return await axiosClient.get("/gamification/ranking", { params: { metric, period } });
  },

  getHallOfFame: async (): Promise<HallOfFame> => {
    return await axiosClient.get("/gamification/ranking/hall-of-fame");
  },

  getRankingActivity: async (): Promise<RankingActivity[]> => {
    return await axiosClient.get("/gamification/ranking/activity");
  },

  getLeaderboard: async (tier?: string, scope?: string): Promise<LeaderboardResponse> => {
    return await axiosClient.get("/gamification/leaderboard", {
      params: { tier, scope },
    });
  },

  getDashboardToday: async (): Promise<DashboardTodayResponse> => {
    return await axiosClient.get("/gamification/dashboard/today");
  },

  getMyPet: async (): Promise<Pet> => {
    return await axiosClient.get("/gamification/pet");
  },

  feedPet: async (): Promise<Pet> => {
    return await axiosClient.post("/gamification/pet/feed");
  },

  changePetType: async (petName: string): Promise<Pet> => {
    return await axiosClient.post("/gamification/pet/change-type", { petName });
  },

  getMyDailyQuests: async (): Promise<QuestProgress[]> => {
    return await axiosClient.get("/gamification/quests");
  },

  getArenaSnippet: async (): Promise<ArenaSnippet> => {
    return await axiosClient.get("/gamification/arena/snippet");
  },
};
