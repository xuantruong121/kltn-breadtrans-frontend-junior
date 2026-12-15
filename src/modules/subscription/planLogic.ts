export type PlanFeatureKey =
  | "AI_SPEAKING_ASSESSMENT"
  | "AI_WRITING_REVIEW"
  | "AI_TUTOR_MESSAGE"
  | "AI_EXPLANATION"
  | "PREMIUM_VOCAB";

export type SubscriptionStatus = "ACTIVE" | "EXPIRED" | "REVOKED";

export type PlanPurchaseStatus =
  | "PENDING_PAYMENT"
  | "COMPLETED"
  | "REJECTED"
  | "EXPIRED"
  | "SUPERSEDED";

export type PlanPaymentStatus =
  | "PENDING"
  | "REPORTED"
  | "CONFIRMED"
  | "REJECTED"
  | "REVIEW_REQUIRED"
  | "EXPIRED"
  | "SUPERSEDED"
  | "DUPLICATE";

export interface EffectivePlanEntitlement {
  featureKey: PlanFeatureKey;
  enabled: boolean;
  limitValue: number | null;
  unit: string | null;
  period: string | null;
  scope: unknown | null;
}

export interface EffectivePlan {
  plan: {
    id: number;
    code: string;
    displayName: string;
    description: string | null;
  };
  planVersion: {
    id: number;
    version: number;
    displayName: string | null;
    description: string | null;
    durationDays: number | null;
    priceVnd: number | null;
    currency: string;
  };
  isPaid: boolean;
  subscription: {
    id: number;
    startsAt: string;
    endsAt: string;
    status: SubscriptionStatus;
    /** Absent from a server older than 2026-12-07. */
    source?: SubscriptionSource;
  } | null;
  entitlements: EffectivePlanEntitlement[];
}

export interface PlanBankInstructions {
  bin: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  amountVnd: number;
  transferCode: string;
  vietQrUrl: string;
}

export interface PlanPurchasePayment {
  id: number;
  transferCode: string;
  status: PlanPaymentStatus | string;
  amountVnd: number;
  currency: string;
  reportedAt: string | null;
  confirmedAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  expiresAt?: string | null;
  paymentIntentExpiresAt?: string | null;
  autoMatchUntil?: string | null;
  supersededAt?: string | null;
}

export interface PlanPurchase {
  id: number;
  planVersionId: number;
  planCode: string;
  planDisplayName: string;
  version: number;
  status: PlanPurchaseStatus | string;
  amountVnd: number;
  /** Plan price before a promo discount (servers before 2026-11-04 omit it). */
  listPriceVnd?: number;
  discountVnd?: number;
  promoCode?: string | null;
  currency: string;
  durationDays: number;
  createdAt: string;
  completedAt: string | null;
  expiresAt?: string | null;
  payment: PlanPurchasePayment;
  bankInstructions: PlanBankInstructions | null;
  payos?: {
    intentId: number;
    type: "PLAN";
    orderCode: number;
    description: string;
    paymentLinkId: string | null;
    checkoutUrl: string | null;
    qrCode: string | null;
    bankBin: string | null;
    bankAccountNumber: string | null;
    bankAccountName: string | null;
    status: string;
    expiresAt: string | null;
  } | null;
  isActivePaymentIntent?: boolean;
  canReplace?: boolean;
  supersededAt?: string | null;
  supersededByPurchaseId?: number | null;
}

export interface PurchasablePlanVersionInfo {
  id: number;
  priceVnd: number | null;
  durationDays: number | null;
  currency: string;
}

export const PLAN_QUERY_KEYS = {
  catalog: ["plan-catalog"] as const,
  effectivePlan: ["effective-plan"] as const,
  myPurchases: ["my-plan-purchases"] as const,
  purchaseDetail: (id: number) => ["plan-purchase-detail", id] as const,
  renewalPreview: (planVersionId: number) => ["plan-renewal-preview", planVersionId] as const,
  expirySummary: ["plan-expiry-summary"] as const,
  dailyUsage: ["plan-daily-usage"] as const,
  promoPreview: (planVersionId: number, code: string) => ["plan-promo-preview", planVersionId, code] as const,
  vocabTopics: ["vocab-topics"] as const,
  readingExercises: ["reading-exercises"] as const,
  // Must match the key used by the Listening catalog query. Keeping this
  // centralized ensures entitlement refresh invalidates the live cache.
  listeningPractices: ["listeningPractices"] as const,
  speakingExercises: ["speaking-exercises"] as const,
  speakingExercise: (id: number) => ["speaking-exercise", id] as const,
  writingTopics: ["writing-topics"] as const,
  writingTopic: (id: number) => ["writing-topic", id] as const,
};

export interface PlanCardCtaState {
  label: string;
  disabled: boolean;
  isCurrent: boolean;
  statusVariant?: "current" | "primary" | "disabled" | "coming_soon";
  /** One line under the button: when the plan starts, days converted, or why it cannot be bought. */
  note?: string | null;
}

/** GET /plan-purchases/renewal-preview/:planVersionId */
export interface RenewalPreview {
  kind: "NEW" | "RENEW" | "UPGRADE" | "REFUSED";
  startsAt: string | null;
  endsAt: string | null;
  convertedDays: number;
  message: string | null;
}

const formatDay = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
};

/** GET /subscriptions/me/expiry-summary */
export interface ExpirySummary {
  isPaid: boolean;
  planCode: string;
  planName: string;
  endsAt: string | null;
  daysLeft: number | null;
  queuedRenewal: { planCode: string; startsAt: string; endsAt: string } | null;
  lockedAfterExpiry: Array<{
    skill: string;
    levelGroup: string;
    requiredPlan: "PLUS" | "PRO";
    label: string;
    count: number;
  }>;
  /** A running free PLUS trial: gradings left on paid-level items. */
  trial?: { endsAt: string; speakingLeft: number; writingLeft: number } | null;
}

export interface PlanExpiryBannerState {
  title: string;
  body: string;
  /** A second line under the body, set on its own line (the trial's offer). */
  detail?: string;
  items: string[];
  /** The button: "Gia hạn ngay" for a paid plan, "Mua gói Plus" for a trial. */
  actionLabel: string;
  /** A trial counts down to this moment instead of naming the days left. */
  trialEndsAt?: string;
}

export interface TrialCountdown {
  /** Whole days left; the clock shows the rest. */
  days: number;
  /** Hours, minutes and seconds under a day, always "HH:MM:SS". */
  clock: string;
  /** For screen readers, to the minute: "còn 1 ngày 3 giờ 12 phút". */
  spoken: string;
  /** Under an hour left. */
  urgent: boolean;
  expired: boolean;
}

/** Time left on a trial at `nowMs`, stopping at zero; null for an unreadable date. */
export function trialCountdown(endsAt: string, nowMs: number): TrialCountdown | null {
  const end = Date.parse(endsAt);
  if (Number.isNaN(end)) return null;
  const total = Math.max(0, Math.floor((end - nowMs) / 1000));
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  const spokenParts = [days ? `${days} ngày` : "", hours ? `${hours} giờ` : "", `${minutes} phút`].filter(Boolean);
  return {
    days,
    clock: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
    spoken: total === 0 ? "thời gian dùng thử đã hết" : `còn ${spokenParts.join(" ")}`,
    urgent: total < 3_600,
    expired: total === 0,
  };
}

/**
 * The banner shown in the last 7 days of a paid plan with no renewal queued:
 * how long is left and what the learner used that FREE will lock again.
 */
export function planExpiryBannerState(summary: ExpirySummary | null | undefined): PlanExpiryBannerState | null {
  if (summary?.trial) {
    return {
      title: "Bạn đang dùng thử Plus",
      trialEndsAt: summary.trial.endsAt,
      body: `Còn ${summary.trial.speakingLeft} lượt chấm Nói và ${summary.trial.writingLeft} lượt chấm Viết ở mức trả phí.`,
      detail: "Mua gói Plus để chấm không giới hạn, dữ liệu học vẫn được giữ nguyên.",
      items: [],
      actionLabel: "Mua gói Plus",
    };
  }
  if (!summary?.isPaid || summary.daysLeft === null || summary.daysLeft > 7 || summary.queuedRenewal) return null;
  const name = summary.planName.replace(/^BreadTrans\s+/, "");
  const title = summary.daysLeft <= 0 ? `Gói ${name} hết hạn hôm nay` : `Gói ${name} còn ${summary.daysLeft} ngày`;
  const items = summary.lockedAfterExpiry.slice(0, 4).map((group) => `${group.label} · ${group.count} bài`);
  const body = items.length
    ? "Khi gói hết hạn, các phần bạn đã luyện trong kỳ này sẽ bị khoá lại. Gia hạn bây giờ không mất ngày nào: gói mới bắt đầu đúng lúc gói hiện tại kết thúc."
    : "Gia hạn bây giờ không mất ngày nào: gói mới bắt đầu đúng lúc gói hiện tại kết thúc.";
  return { title, body, items, actionLabel: "Gia hạn ngay" };
}

/** Converted days shown to the learner: at most one decimal, comma separator. */
export function formatConvertedDays(days: number): string {
  return (Math.round(days * 10) / 10).toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

export interface PlusPricingDisplay {
  priceText: string;
  durationText: string;
  isPurchasable: boolean;
  /** Longer terms: what 30 days come to, e.g. "≈ 62.000 ₫ / 30 ngày". */
  perMonthText?: string;
}

export interface PaymentStatusBadge {
  label: string;
  badgeClass: string;
  isTerminal: boolean;
}

/**
 * Format VND currency in standard Vietnamese locale (e.g., 69.000 ₫).
 */
export function formatVnd(amount: number | null | undefined): string {
  if (typeof amount !== "number" || isNaN(amount)) {
    return "0 ₫";
  }
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Helper to test whether an error is specifically the backend entitlement denial:
 * 403 Forbidden with error.code === "FEATURE_NOT_INCLUDED" and error.featureKey === "PREMIUM_VOCAB".
 */
export function isPremiumVocabForbiddenError(err: any): boolean {
  if (!err) return false;
  const status = err.response?.status ?? err.status;
  if (status !== 403) return false;

  const data = err.response?.data ?? err.data ?? err;
  const errorObj = data?.error;
  const errorCode =
    typeof errorObj === "object" && errorObj !== null
      ? errorObj.code
      : data?.code;
  const featureKey =
    typeof errorObj === "object" && errorObj !== null
      ? errorObj.featureKey
      : data?.featureKey;

  return errorCode === "FEATURE_NOT_INCLUDED" && featureKey === "PREMIUM_VOCAB";
}

/**
 * Checks if an error is a backend 403 FEATURE_NOT_INCLUDED response,
 * optionally verifying the exact featureKey.
 */
export function isFeatureForbiddenError(err: any, expectedFeatureKey?: string): boolean {
  if (!err) return false;
  const status = err.response?.status ?? err.status;
  if (status !== 403) return false;

  const data = err.response?.data ?? err.data ?? err;
  const errorObj = data?.error;
  const errorCode =
    typeof errorObj === "object" && errorObj !== null
      ? errorObj.code
      : data?.code;
  const featureKey =
    typeof errorObj === "object" && errorObj !== null
      ? errorObj.featureKey
      : data?.featureKey;

  if (errorCode !== "FEATURE_NOT_INCLUDED") return false;
  if (expectedFeatureKey) {
    return featureKey === expectedFeatureKey;
  }
  return true;
}

export function isPremiumReadingForbiddenError(err: any): boolean {
  return isFeatureForbiddenError(err, "PREMIUM_READING");
}

export function isPremiumListeningForbiddenError(err: any): boolean {
  return isFeatureForbiddenError(err, "PREMIUM_LISTENING");
}

export function isPremiumSpeakingForbiddenError(err: any): boolean {
  return isFeatureForbiddenError(err, "PREMIUM_SPEAKING_CONTENT");
}

export function isPremiumWritingForbiddenError(err: any): boolean {
  return isFeatureForbiddenError(err, "PREMIUM_WRITING_CONTENT");
}

export function isPremiumContentForbiddenError(err: any): boolean {
  return isFeatureForbiddenError(err);
}

/**
 * Map known backend plan-purchase error responses into user-friendly Vietnamese copy.
 */
export function mapPlanPurchaseErrorMessage(
  err: any,
  defaultMessage = "Thao tác không thành công. Vui lòng thử lại sau.",
): string {
  if (!err) return defaultMessage;

  const status = err.response?.status ?? err.status;
  const rawMsg = err.response?.data?.message ?? err.message ?? "";
  const lowerMsg = String(rawMsg).toLowerCase();

  if (
    lowerMsg.includes("already exists") ||
    lowerMsg.includes("active subscription") ||
    lowerMsg.includes("scheduled paid subscription")
  ) {
    return "Tài khoản của bạn hiện đã có gói đăng ký đang hoạt động.";
  }

  if (
    lowerMsg.includes("not purchasable") ||
    lowerMsg.includes("only the current published") ||
    lowerMsg.includes("free plan is not purchasable")
  ) {
    return "Gói dịch vụ này hiện chưa mở bán hoặc tạm thời không khả dụng.";
  }

  if (lowerMsg.includes("idempotencykey was already used")) {
    return "Yêu cầu thanh toán trùng lặp cho gói khác. Vui lòng thử lại.";
  }

  if (lowerMsg.includes("cannot report transfer from")) {
    return "Giao dịch này đã được báo chuyển khoản hoặc đã được xử lý.";
  }

  if (lowerMsg.includes("cannot report a")) {
    return "Giao dịch không ở trạng thái cho phép báo chuyển khoản.";
  }

  if (status === 401) {
    return "Vui lòng đăng nhập để thực hiện mua gói.";
  }

  if (status === 403) {
    return "Bạn không có quyền thực hiện thao tác này.";
  }

  if (status === 404) {
    return "Không tìm thấy thông tin gói dịch vụ hoặc giao dịch yêu cầu.";
  }

  if (status === 409) {
    return "Yêu cầu bị xung đột với trạng thái hiện tại của tài khoản.";
  }

  if (status >= 500) {
    return "Máy chủ đang bận. Vui lòng thử lại sau ít phút.";
  }

  if (typeof rawMsg === "string" && rawMsg.trim().length > 0) {
    if (/[À-ỹĐđ]/.test(rawMsg) && !/prisma|query|sql|stack|exception/i.test(rawMsg)) {
      return rawMsg;
    }
  }

  return defaultMessage;
}

/**
 * A catalog refresh is needed only when the server says the selected version
 * is stale or no longer saleable. Uncertain/network failures must keep the
 * same catalog and idempotency attempt intact.
 */
export function shouldRefreshPlanCatalogAfterPurchaseError(err: any): boolean {
  if ((err?.response?.status ?? err?.status) !== 409) return false;
  const message = String(err?.response?.data?.message ?? err?.message ?? "").toLowerCase();
  return (
    message.includes("not purchasable") ||
    message.includes("current published") ||
    message.includes("plan is not active") ||
    message.includes("planversion not found") ||
    message.includes("free plan")
  );
}

export type SubscriptionSource = "PURCHASE" | "ADMIN" | "TRIAL" | "REFERRAL" | "MARKET";

const SOURCE_LABELS: Record<SubscriptionSource, string> = {
  PURCHASE: "Chuyển khoản VietQR",
  ADMIN: "Admin tặng",
  TRIAL: "Dùng thử",
  REFERRAL: "Giới thiệu bạn bè",
  MARKET: "Cửa hàng",
};

/** "-" when the plan has no known source (free plan, or an older server). */
export function subscriptionSourceLabel(source: string | null | undefined): string {
  return (source && SOURCE_LABELS[source as SubscriptionSource]) || "-";
}

/**
 * Deterministic helper to evaluate current effective plan display info.
 */
export function resolveEffectivePlanDisplay(plan: EffectivePlan | null | undefined): {
  isPaid: boolean;
  planCode: string;
  planDisplayName: string;
  expiryDateText: string | null;
  startDateText: string | null;
  sourceText: string;
} {
  if (!plan) {
    return {
      isPaid: false,
      planCode: "FREE",
      planDisplayName: "BreadTrans Free",
      expiryDateText: null,
      startDateText: null,
      sourceText: "-",
    };
  }

  const isPaid = Boolean(plan.isPaid && plan.subscription && plan.subscription.status === "ACTIVE");
  const planCode = plan.plan?.code || "FREE";
  const planDisplayName = plan.plan?.displayName || "BreadTrans Free";

  let expiryDateText: string | null = null;
  let startDateText: string | null = null;

  if (isPaid && plan.subscription?.endsAt) {
    try {
      const endsDate = new Date(plan.subscription.endsAt);
      if (!isNaN(endsDate.getTime())) {
        expiryDateText = endsDate.toLocaleDateString("vi-VN", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });
      }
    } catch {
      expiryDateText = null;
    }
  }

  if (isPaid && plan.subscription?.startsAt) {
    try {
      const startsDate = new Date(plan.subscription.startsAt);
      if (!isNaN(startsDate.getTime())) {
        startDateText = startsDate.toLocaleDateString("vi-VN", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });
      }
    } catch {
      startDateText = null;
    }
  }

  return {
    isPaid,
    planCode,
    planDisplayName,
    expiryDateText,
    startDateText,
    sourceText: isPaid ? subscriptionSourceLabel(plan.subscription?.source) : "-",
  };
}

/**
 * Returns human-friendly pricing display for PLUS plan.
 * If backend has no purchasable PLUS version configured:
 * NEVER invents a fake price! Shows "Chưa mở bán".
 */
export function getPlusPricingDisplay(
  version: PurchasablePlanVersionInfo | null | undefined,
): PlusPricingDisplay {
  if (
    version &&
    typeof version.id === "number" &&
    typeof version.priceVnd === "number" &&
    version.priceVnd > 0 &&
    typeof version.durationDays === "number" &&
    version.durationDays > 0
  ) {
    return {
      priceText: formatVnd(version.priceVnd),
      durationText: ` / ${version.durationDays} ngày`,
      isPurchasable: true,
      ...(version.durationDays > 30
        ? {
            perMonthText: `≈ ${formatVnd(
              Math.round((version.priceVnd * 30) / version.durationDays / 1000) * 1000,
            )} / 30 ngày`,
          }
        : {}),
    };
  }

  return {
    priceText: "Chưa mở bán",
    durationText: "",
    isPurchasable: false,
  };
}

/**
 * Evaluates CTA button behavior and copy for each plan card.
 * Never allows purchase button if version is not purchasable.
 */
export function getPlanCardCta(
  targetPlan: "FREE" | "PLUS" | "PRO",
  effectivePlan: EffectivePlan | null | undefined,
  purchasablePlusVersion: PurchasablePlanVersionInfo | null | undefined,
  isAuthenticatedParam?: boolean,
  purchasableProVersion?: PurchasablePlanVersionInfo | null,
  /** The server's answer for this card's plan version, when the learner has a paid plan. */
  renewal?: RenewalPreview | null,
): PlanCardCtaState {
  const current = resolveEffectivePlanDisplay(effectivePlan);
  const isAuthenticated =
    isAuthenticatedParam !== undefined
      ? isAuthenticatedParam
      : effectivePlan !== null && effectivePlan !== undefined;

  // A learner with a paid plan: renew it (queued after it), move up now, or
  // wait. The server decides; the card only says what that decision means.
  if (
    targetPlan !== "FREE" &&
    isAuthenticated &&
    current.isPaid &&
    renewal
  ) {
    const isCurrent = current.planCode === targetPlan;
    if (renewal.kind === "RENEW" && renewal.startsAt) {
      return {
        label: "Gia hạn thêm",
        disabled: false,
        isCurrent,
        statusVariant: "primary",
        note: `Gói mới bắt đầu ngày ${formatDay(renewal.startsAt)}, ngay khi gói hiện tại hết hạn.`,
      };
    }
    if (renewal.kind === "UPGRADE") {
      return {
        label: targetPlan === "PRO" ? "Nâng lên Pro ngay" : "Nâng cấp ngay",
        disabled: false,
        isCurrent,
        statusVariant: "primary",
        note:
          renewal.convertedDays > 0
            ? `Dùng ngay hôm nay, cộng thêm ${formatConvertedDays(renewal.convertedDays)} ngày quy đổi từ gói hiện tại.`
            : "Dùng ngay hôm nay.",
      };
    }
    if (renewal.kind === "REFUSED") {
      return {
        label: isCurrent
          ? "Gói hiện tại"
          : current.planCode === "PRO" && targetPlan === "PLUS"
            ? "Đang dùng Pro"
            : "Chưa thể mua",
        disabled: true,
        isCurrent,
        statusVariant: isCurrent ? "current" : "disabled",
        note: renewal.message,
      };
    }
  }

  if (targetPlan === "FREE") {
    if (!isAuthenticated) {
      return {
        label: "Học miễn phí",
        disabled: true,
        isCurrent: false,
        statusVariant: "disabled",
      };
    }
    if (!current.isPaid) {
      return {
        label: "Đang sử dụng",
        disabled: true,
        isCurrent: true,
        statusVariant: "current",
      };
    }
    return {
      label: "Gói cơ bản",
      disabled: true,
      isCurrent: false,
      statusVariant: "disabled",
    };
  }

  if (targetPlan === "PLUS") {
    if (isAuthenticated && current.isPaid && current.planCode === "PLUS") {
      return {
        label: "Gói hiện tại",
        disabled: true,
        isCurrent: true,
        statusVariant: "current",
      };
    }

    // PLUS is never bought over a running PRO (the server refuses it too).
    if (isAuthenticated && current.isPaid && current.planCode === "PRO") {
      return {
        label: "Đang dùng Pro",
        disabled: true,
        isCurrent: false,
        statusVariant: "disabled",
        note: "Có thể mua Plus sau khi gói Pro hết hạn.",
      };
    }

    const pricing = getPlusPricingDisplay(purchasablePlusVersion);
    if (pricing.isPurchasable) {
      return {
        label: "Nâng cấp Plus",
        disabled: false,
        isCurrent: false,
        statusVariant: "primary",
      };
    }

    return {
      label: "Chưa thể mua",
      disabled: true,
      isCurrent: false,
      statusVariant: "disabled",
    };
  }

  if (isAuthenticated && current.isPaid && current.planCode === "PRO") {
    return {
      label: "Gói hiện tại",
      disabled: true,
      isCurrent: true,
      statusVariant: "current",
    };
  }

  const pricing = getPlusPricingDisplay(purchasableProVersion);
  return pricing.isPurchasable
    ? {
        label: "Nâng cấp Pro",
        disabled: false,
        isCurrent: false,
        statusVariant: "primary",
      }
    : {
        label: "Chưa thể mua",
        disabled: true,
        isCurrent: false,
        statusVariant: "disabled",
      };
}

/**
 * Evaluates whether a payment/purchase status is terminal.
 * Terminal states stop polling and do not re-request status.
 */
export function isPaymentTerminalStatus(status?: string | null): boolean {
  if (!status) return false;
  return (
    status === "COMPLETED" ||
    status === "CONFIRMED" ||
    status === "REJECTED" ||
    status === "REVIEW_REQUIRED" ||
    status === "DUPLICATE" ||
    status === "EXPIRED"
    || status === "SUPERSEDED"
  );
}

/**
 * Polling interval controller for automatic payment confirmation.
 * Polls at ~2000ms while status is non-terminal (PENDING, PENDING_PAYMENT, REPORTED, PROCESSING).
 * Returns false immediately once terminal state is reached:
 * COMPLETED, CONFIRMED, REJECTED, REVIEW_REQUIRED, DUPLICATE, EXPIRED.
 */
export function resolvePaymentPollingInterval(
  status?: string | null,
): number | false {
  if (!status) return 2000;
  if (isPaymentTerminalStatus(status)) {
    return false;
  }
  return 2000;
}

/**
 * The PayOS orders worth asking PayOS about when the learner comes back to
 * the plans or account page: an unpaid purchase whose order is still open.
 * The webhook normally got there first; this covers the one that was lost.
 */
export function openPayosIntentIds(
  purchases: ReadonlyArray<Pick<PlanPurchase, "status" | "payos">> | undefined,
): number[] {
  const ids: number[] = [];
  for (const purchase of purchases ?? []) {
    const intent = purchase.payos;
    if (
      purchase.status === "PENDING_PAYMENT" &&
      intent &&
      (intent.status === "PENDING" || intent.status === "PROCESSING")
    ) {
      ids.push(intent.intentId);
    }
  }
  return ids;
}

/** Whether the answer of the PayOS status check says the order is paid. */
export function isPayosIntentPaid(answer: unknown): boolean {
  return (
    typeof answer === "object" &&
    answer !== null &&
    (answer as { status?: unknown }).status === "PAID"
  );
}

/**
 * Resolves safe login redirect URL preserving plan highlight.
 */
export function getLoginRedirectUrl(highlight?: string | null): string {
  const dest = highlight ? `/plans?highlight=${highlight}` : "/plans";
  return `/login?redirect=${encodeURIComponent(dest)}`;
}

/**
 * Centralized mapping of backend payment/purchase status enums to Vietnamese labels and visual tags.
 */
export function getPaymentStatusBadgeInfo(
  status: PlanPaymentStatus | PlanPurchaseStatus | string,
): PaymentStatusBadge {
  switch (status) {
    case "PENDING":
    case "PENDING_PAYMENT":
      return {
        label: "Chờ thanh toán",
        badgeClass: "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60",
        isTerminal: false,
      };
    case "REPORTED":
      return {
        label: "Đang xác minh",
        badgeClass: "bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900/60",
        isTerminal: false,
      };
    case "CONFIRMED":
    case "COMPLETED":
      return {
        label: "Hoàn tất",
        badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60",
        isTerminal: true,
      };
    case "REVIEW_REQUIRED":
      return {
        label: "Cần kiểm tra",
        badgeClass: "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60",
        isTerminal: true,
      };
    case "REJECTED":
      return {
        label: "Từ chối",
        badgeClass: "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/60",
        isTerminal: true,
      };
    case "EXPIRED":
      return {
        label: "Hết hạn",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
        isTerminal: true,
      };
    case "SUPERSEDED":
      return {
        label: "Đã thay thế",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
        isTerminal: true,
      };
    case "DUPLICATE":
      return {
        label: "Đã nhận trước đó",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
        isTerminal: true,
      };
    default:
      return {
        label: status ? String(status) : "Chờ thanh toán",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
        isTerminal: false,
      };
  }
}

/**
 * Prepares and validates a purchase request payload.
 * STRICT CONTRACT: Client MUST send ONLY planVersionId and idempotencyKey.
 * NEVER sends amountVnd, currency, durationDays, or entitlement values!
 */
export function preparePurchasePayload(
  planVersionId: number,
  idempotencyKey: string,
  promoCode?: string | null,
): { planVersionId: number; idempotencyKey: string; promoCode?: string } {
  if (!Number.isInteger(planVersionId) || planVersionId <= 0) {
    throw new Error("Invalid planVersionId: must be a positive integer");
  }
  const key = idempotencyKey?.trim();
  if (!key) {
    throw new Error("idempotencyKey is required");
  }
  // The server prices the code; the client only names it.
  const code = normalizePromoCode(promoCode ?? "");
  return {
    planVersionId,
    idempotencyKey: key,
    ...(code ? { promoCode: code } : {}),
  };
}

/** What the learner typed, as the server stores codes: no spaces, upper-case. */
export function normalizePromoCode(code: string): string {
  return code.trim().replace(/\s+/g, "").toUpperCase();
}

export interface PromoPreview {
  valid: boolean;
  message: string | null;
  code: string;
  percentOff: number | null;
  listPriceVnd: number;
  discountVnd: number;
  amountVnd: number;
}

/**
 * Safe generation of UUID-based idempotency key.
 */
export function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "BT-IDEMP-" + Math.random().toString(36).substring(2, 15) + "-" + Date.now().toString(36);
}

/**
 * Checks if a vocabulary topic is locked.
 * STRICT CONTRACT: Uses backend-authoritative topic.isLocked!
 * NEVER recomputes with client-side assumptions like isPro && plan !== PLUS.
 */
export function isVocabTopicLocked(topic: { isLocked?: boolean }): boolean {
  return Boolean(topic?.isLocked);
}

/**
 * Checks if a rejection error from backend should trigger the Premium Paywall modal.
 * STRICT CONTRACT: Only status 403 with error.code === "FEATURE_NOT_INCLUDED" and featureKey === "PREMIUM_VOCAB".
 * Generic 403 or other errors do NOT trigger the paywall modal!
 */
export function shouldTriggerPaywallOnVocabError(err: any): boolean {
  return isPremiumVocabForbiddenError(err);
}

/**
 * Checks if a payment intent expiration timestamp has elapsed.
 */
export function isPaymentIntentExpired(expiresAt: string | null | undefined): boolean {
  if (!expiresAt) return false;
  const exp = new Date(expiresAt).getTime();
  if (isNaN(exp)) return false;
  return exp < Date.now();
}

/**
 * Calculates remaining active subscription days from endsAt timestamp.
 */
export function calculateSubscriptionDaysRemaining(endsAt: string | null | undefined): number | null {
  if (!endsAt) return null;
  const ends = new Date(endsAt).getTime();
  if (isNaN(ends)) return null;
  const remaining = Math.ceil((ends - Date.now()) / (1000 * 60 * 60 * 24));
  return remaining > 0 ? remaining : 0;
}

/**
 * Evaluates whether a payment status change represents a live completion transition
 * that should trigger celebratory toasts and entitlement refetching.
 *
 * If the purchase was ALREADY completed when the modal opened, returns false
 * (so viewing payment history details does not falsely trigger notifications).
 *
 * If the purchase was pending/waiting when the modal opened and subsequently
 * transitioned to CONFIRMED or COMPLETED, returns true.
 */
export function shouldNotifyPaymentCompletion(
  initialStatus: string | null | undefined,
  currentStatus: string | null | undefined,
  alreadyNotified: boolean,
): boolean {
  if (alreadyNotified) return false;
  if (!currentStatus) return false;
  const isTerminalSuccess = currentStatus === "CONFIRMED" || currentStatus === "COMPLETED";
  if (!isTerminalSuccess) return false;

  // If initial status was already terminal success, this is not a live transition
  if (initialStatus === "CONFIRMED" || initialStatus === "COMPLETED") {
    return false;
  }

  return true;
}

/** A sold term of a plan, as the public catalog lists it. */
export type PlanTermVersion = {
  id: number;
  priceVnd: number;
  currency: string;
  durationDays: number;
};

type CatalogPlanLike = {
  code: string;
  purchasable: boolean;
  currentVersion: PlanTermVersion | null;
  versions?: PlanTermVersion[];
};

/** Terms (in days) any paid plan sells, shortest first; [30] for an older server. */
export function availablePlanTerms(plans: CatalogPlanLike[] | undefined): number[] {
  const days = new Set<number>();
  for (const plan of plans ?? []) {
    if (plan.code === "FREE" || !plan.purchasable) continue;
    for (const v of plan.versions ?? (plan.currentVersion ? [plan.currentVersion] : []))
      days.add(v.durationDays);
  }
  return [...days].sort((a, b) => a - b);
}

/**
 * The version of `code` sold for `days`, or null when that term is not on
 * sale. A server without `versions` only sells its currentVersion.
 */
export function pickPlanTerm(
  plans: CatalogPlanLike[] | undefined,
  code: "PLUS" | "PRO",
  days: number,
): PurchasablePlanVersionInfo | null {
  const plan = plans?.find((p) => p.code === code);
  if (!plan || !plan.purchasable) return null;
  const list = plan.versions ?? (plan.currentVersion ? [plan.currentVersion] : []);
  const v = list.find((item) => item.durationDays === days);
  return v
    ? { id: v.id, priceVnd: v.priceVnd, currency: v.currency, durationDays: v.durationDays }
    : null;
}

/**
 * Whole-percent saving of a longer term against buying the shortest term
 * again for the same number of days, or null when there is none.
 */
export function termSavingPercent(
  plans: CatalogPlanLike[] | undefined,
  code: "PLUS" | "PRO",
  days: number,
): number | null {
  const [shortest] = availablePlanTerms(plans);
  if (!shortest || days <= shortest) return null;
  const base = pickPlanTerm(plans, code, shortest);
  const term = pickPlanTerm(plans, code, days);
  if (!base?.priceVnd || !base.durationDays || !term?.priceVnd) return null;
  const full = (base.priceVnd * days) / base.durationDays;
  const saved = Math.floor((1 - term.priceVnd / full) * 100);
  return saved > 0 ? saved : null;
}
