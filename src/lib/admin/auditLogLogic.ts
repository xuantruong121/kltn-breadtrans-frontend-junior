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
  // Money and rewards: named one by one, these are the actions worth finding.
  ["POST", /^\/market\/currency\/adjust$/, "Điều chỉnh Bánh Mì của học viên"],
  ["POST", /^\/market\/reconciliation\/correct$/, "Sửa lệch sổ Bánh Mì"],
  ["PATCH", /^\/market\/orders\/:id\/review$/, "Duyệt đơn đổi quà"],
  ["PATCH", /^\/market\/orders\/:id\/mark-delivered$/, "Đánh dấu đã giao quà"],
  ["PATCH", /^\/market\/orders\/:id\/mark-fulfillment-failed$/, "Đánh dấu giao quà thất bại"],
  ["POST", /^\/admin\/plan-purchases\/:id\/confirm$/, "Xác nhận đơn nâng cấp"],
  ["POST", /^\/admin\/plan-purchases\/:id\/reject$/, "Từ chối đơn nâng cấp"],
  ["PUT", /^\/admin\/plan-catalog\/plans\/:code\/prices\/:days$/, "Đổi giá gói"],
  ["POST", /^\/admin\/plan-catalog\/versions\/:id\/publish$/, "Đăng phiên bản gói"],
  ["POST", /^\/admin\/plan-catalog\/versions\/:id\/retire$/, "Ngừng phiên bản gói"],
  ["POST", /^\/admin\/system-costs\/purge-ai-cache$/, "Xoá bộ nhớ đệm AI"],
  ["POST", /^\/admin\/system-costs\/trigger-r2-cleanup$/, "Dọn tệp thừa trên R2"],
];

/** The part of the system a route belongs to, for names built from the route. */
const AREAS: Record<string, string> = {
  users: "người dùng",
  exams: "đề luyện thi",
  "skill-content": "nội dung bài luyện",
  vocab: "từ vựng",
  dictionary: "kho từ điển",
  grammar: "ngữ pháp",
  reading: "bài đọc",
  listening: "bài nghe",
  writing: "bài viết",
  speaking: "bài nói",
  "learning-tracks": "lĩnh vực",
  "plan-catalog": "bảng giá gói",
  "plan-purchases": "đơn nâng cấp",
  "promo-codes": "mã giảm giá",
  subscriptions: "gói thành viên",
  "issue-reports": "báo cáo lỗi",
  suggestions: "đề xuất",
  support: "tin nhắn hỗ trợ",
  toeic: "bài thi TOEIC",
  "translation-answers": "câu trả lời dịch",
  "system-costs": "chi phí hệ thống",
  market: "cửa hàng đổi quà",
};

/** A verb that the last fixed part of the route gives, else the HTTP method does. */
const ROUTE_VERBS: Record<string, string> = {
  publish: "Đăng",
  unpublish: "Gỡ đăng",
  approve: "Duyệt",
  reject: "Từ chối",
  retire: "Ngừng",
  validate: "Kiểm tra",
  confirm: "Xác nhận",
  dismiss: "Bỏ qua",
  move: "Di chuyển",
  "reorder-words": "Sắp xếp lại",
  "toggle-active": "Bật hoặc tắt",
};
const METHOD_VERBS: Record<string, string> = {
  POST: "Thêm",
  PUT: "Sửa",
  PATCH: "Sửa",
  DELETE: "Xoá",
  GET: "Xem",
};

function describeFromRoute(verb: string, path: string): string | null {
  const parts = path.split("/").filter((part) => part && !part.startsWith(":") && part !== "*");
  const area = AREAS[parts[0] === "admin" ? (parts[1] ?? "") : (parts[0] ?? "")];
  if (!area) return null;
  if (parts.includes("ai")) return `Soạn nháp bằng AI: ${area}`;
  const verbWord = ROUTE_VERBS[parts[parts.length - 1]] ?? METHOD_VERBS[verb];
  return verbWord ? `${verbWord} ${area}` : null;
}

/** The path without the /api prefix the router adds. */
const bareRoute = (route: string) => route.replace(/^\/api(?=\/)/, "");

export function describeAuditAction(method: string, route: string): string {
  const verb = method.toUpperCase();
  const path = bareRoute(route);
  const rule = ACTION_RULES.find(([m, re]) => m === verb && re.test(path));
  return rule ? rule[2] : (describeFromRoute(verb, path) ?? `${verb} ${path}`);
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
