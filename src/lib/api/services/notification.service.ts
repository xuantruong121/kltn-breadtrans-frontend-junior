import axiosClient from "../axiosClient";
import type { PracticeSkill } from "@/lib/learning-path/practiceLevel";

export interface NotificationItem {
  id: number;
  userId: number;
  type: "vocab_review" | "streak" | "system" | string;
  title: string;
  body: string;
  url?: string | null;
  isRead: boolean;
  createdAt: string;
}

export type NotificationFilter = "all" | "unread" | "read";

export interface NotificationInboxResponse {
  items: NotificationItem[];
  nextCursor: number | null;
}

/** One numbered page of the inbox; a page past the end comes back as the last page. */
export interface NotificationPageResponse extends NotificationInboxResponse {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface UnreadCountResponse {
  count: number;
}

export interface WeeklyReport {
  week: string;
  label: string;
  total: number;
  studyDays: number;
  skills: {
    skill: PracticeSkill;
    count: number;
    average: number | null;
    previousAverage: number | null;
    target: number;
  }[];
  items: { id: number; skill: PracticeSkill; title: string; scorePercent: number; createdAt: string }[];
  mistakeTags: string[];
  /** Only for the week still running; skill is null when every target was met. */
  suggestion: { skill: PracticeSkill | null; done: number; target: number; daysToExam: number | null } | null;
  scoreNote: string;
}

export const notificationService = {
  getWeeklyReport: async (week: string): Promise<WeeklyReport> => {
    return await axiosClient.get("/notifications/weekly-report", { params: { week } });
  },

  getInbox: async (
    limit = 20,
    cursor?: number,
    filter: NotificationFilter = "all"
  ): Promise<NotificationInboxResponse> => {
    return await axiosClient.get("/notifications/inbox", {
      params: { limit, cursor, filter },
    });
  },

  getInboxPage: async (
    page: number,
    pageSize: number,
    filter: NotificationFilter = "all"
  ): Promise<NotificationPageResponse> => {
    return await axiosClient.get("/notifications/inbox", {
      params: { page, limit: pageSize, filter },
    });
  },

  getUnreadCount: async (): Promise<UnreadCountResponse> => {
    return await axiosClient.get("/notifications/inbox/unread-count");
  },

  markRead: async (id: number): Promise<{ success: boolean; notification?: NotificationItem }> => {
    return await axiosClient.patch(`/notifications/inbox/${id}/read`);
  },

  markAllRead: async (): Promise<{ success: boolean; count: number }> => {
    return await axiosClient.patch("/notifications/inbox/read-all");
  },

  delete: async (id: number): Promise<{ success: boolean; id?: number; message?: string }> => {
    return await axiosClient.delete(`/notifications/inbox/${id}`);
  },
};
