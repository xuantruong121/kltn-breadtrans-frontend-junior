/** Pure helpers for the admin audit-log page (no React, no I/O). */

export type AuditStatusTone = "success" | "warning" | "error";

export interface AuditLogRow {
  id: number;
  createdAt: string;
  actorId: number | null;
  actorEmail: string;
  method: string;
  route: string;
  params: unknown;
  body: unknown;
  status: number;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export interface AuditFilters {
  actorId: string;
  method: string;
  route: string;
  from: string;
  to: string;
}

export const EMPTY_AUDIT_FILTERS: AuditFilters = {
  actorId: "",
  method: "",
  route: "",
  from: "",
  to: "",
};

export const AUDIT_PAGE_SIZE = 20;

const ACTION_RULES: Array<[method: string, route: RegExp, label: string]> = [
  ["POST", /^\/admin\/users$/, "Tạo người dùng"],
  ["PATCH", /^\/admin\/users\/:id$/, "Sửa người dùng"],
  ["DELETE", /^\/admin\/users\/:id$/, "Xoá người dùng"],
  ["POST", /^\/admin\/users\/:id\/send-password-reset$/, "Gửi thư đặt lại mật khẩu"],
  ["GET", /^\/admin\/users$/, "Xem danh sách người dùng"],
  ["GET", /^\/admin\/users\/:id\/learning-tracking(\/:section)?$/, "Xem hồ sơ học tập của học viên"],
  ["POST", /^\/admin\/subscriptions\/grant$/, "Cấp gói thành viên"],
  ["POST", /^\/admin\/subscriptions\/:id\/extend$/, "Gia hạn gói thành viên"],
  ["POST", /^\/admin\/subscriptions\/:id\/revoke$/, "Thu hồi gói thành viên"],
  ["POST", /^\/admin\/promo-codes$/, "Tạo mã giảm giá"],
  ["PATCH", /^\/admin\/promo-codes\/:id$/, "Sửa mã giảm giá"],
  ["DELETE", /^\/admin\/promo-codes\/:id$/, "Xoá mã giảm giá"],
];

/** The path without the /api prefix the router adds. */
const bareRoute = (route: string) => route.replace(/^\/api(?=\/)/, "");

export function describeAuditAction(method: string, route: string): string {
  const verb = method.toUpperCase();
  const path = bareRoute(route);
  const rule = ACTION_RULES.find(([m, re]) => m === verb && re.test(path));
  return rule ? rule[2] : `${verb} ${path}`;
}

export function auditStatusTone(status: number): AuditStatusTone {
  if (status >= 500) return "error";
  if (status >= 400) return "warning";
  return "success";
}

/** One line for the table: `key: value · key: value`, cut at `max`. */
export function summarizeAuditPayload(value: unknown, max = 120): string {
  if (value == null || typeof value !== "object") return "";
  const text = Object.entries(value as Record<string, unknown>)
    .map(([key, item]) => `${key}: ${typeof item === "string" ? item : JSON.stringify(item)}`)
    .join(" · ");
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export interface AuditQueryParams {
  page: number;
  limit: number;
  actorId?: number;
  method?: string;
  route?: string;
  from?: string;
  to?: string;
}

/** Filters from the form (all strings) into the query the API reads. */
export function auditParamsFromFilters(filters: AuditFilters, page: number): AuditQueryParams {
  const params: AuditQueryParams = { page, limit: AUDIT_PAGE_SIZE };
  const actor = Number(filters.actorId);
  if (filters.actorId.trim() && Number.isInteger(actor) && actor > 0) params.actorId = actor;
  if (filters.method) params.method = filters.method;
  const route = filters.route.trim();
  if (route) params.route = route;
  if (filters.from) params.from = new Date(`${filters.from}T00:00:00`).toISOString();
  if (filters.to) params.to = new Date(`${filters.to}T23:59:59.999`).toISOString();
  return params;
}
