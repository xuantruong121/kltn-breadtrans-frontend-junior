/** Mirrors /admin/promo-codes (backend promo-code-admin.dto.ts). */
export type AdminPromoCode = {
  id: number;
  code: string;
  percentOff: number;
  validFrom: string | null;
  validTo: string | null;
  planCodes: string[];
  maxRedemptions: number | null;
  perUserOnce: boolean;
  source: "ADMIN" | "WINBACK";
  ownerEmail: string | null;
  active: boolean;
  note: string | null;
  redemptions: number;
  purchaseCount: number;
  openPurchaseCount: number;
  discountGivenVnd: number;
  createdAt: string;
};

export type PromoCodeDraft = {
  code: string;
  percentOff: string;
  validTo: string;
  plan: "ALL" | "PLUS" | "PRO";
  maxRedemptions: string;
  note: string;
};

export const EMPTY_PROMO_DRAFT: PromoCodeDraft = {
  code: "",
  percentOff: "20",
  validTo: "",
  plan: "ALL",
  maxRedemptions: "",
  note: "",
};

/** Today in Vietnam as yyyy-mm-dd, the earliest expiry date the form offers. */
export function todayVn(now = new Date()): string {
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

/** Keeps only digits: a count or a percent cannot be negative or fractional. */
export function digitsOnly(value: string): string {
  return value.replace(/\D+/g, "");
}

/** Form → request body, or the first problem in Vietnamese. */
export function promoDraftToBody(
  draft: PromoCodeDraft,
  now = new Date(),
):
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; error: string } {
  const code = draft.code.trim().replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z0-9-]{3,30}$/.test(code)) {
    return { ok: false, error: "Mã gồm 3–30 chữ, số hoặc dấu gạch ngang." };
  }
  const percent = Number(draft.percentOff);
  if (!Number.isInteger(percent) || percent < 1 || percent > 90) {
    return { ok: false, error: "Mức giảm là số nguyên từ 1 đến 90%." };
  }
  const max = draft.maxRedemptions.trim() ? Number(draft.maxRedemptions) : null;
  if (max !== null && (!Number.isInteger(max) || max < 1)) {
    return { ok: false, error: "Số lượt tối đa là số nguyên dương, hoặc để trống." };
  }
  let validTo: string | undefined;
  if (draft.validTo) {
    // A date picker gives yyyy-mm-dd: the code works until the end of that
    // day in Vietnam time.
    const end = new Date(`${draft.validTo}T23:59:59+07:00`);
    if (Number.isNaN(end.getTime())) return { ok: false, error: "Ngày hết hạn không hợp lệ." };
    if (end.getTime() <= now.getTime()) {
      return { ok: false, error: "Ngày hết hạn đã qua. Chọn hôm nay hoặc một ngày sau." };
    }
    validTo = end.toISOString();
  }
  return {
    ok: true,
    body: {
      code,
      percentOff: percent,
      ...(validTo ? { validTo } : {}),
      ...(draft.plan === "ALL" ? {} : { planCodes: [draft.plan] }),
      ...(max !== null ? { maxRedemptions: max } : {}),
      ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
    },
  };
}

/** "Còn hiệu lực", "Hết hạn", "Đã tắt" or "Hết lượt". */
export function promoStatus(promo: AdminPromoCode, now = new Date()): string {
  if (!promo.active) return "Đã tắt";
  if (promo.validTo && new Date(promo.validTo) <= now) return "Hết hạn";
  if (promo.maxRedemptions !== null && promo.redemptions >= promo.maxRedemptions) return "Hết lượt";
  return "Còn hiệu lực";
}

function sameSet(a: string[], b: string[]): boolean {
  const left = [...new Set(a)].sort();
  const right = [...new Set(b)].sort();
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

/** Actions the admin table offers for a row: unusable ones are omitted. */
export function promoRowActions(row: AdminPromoCode): Array<"edit" | "toggle" | "delete"> {
  if (row.source === "WINBACK") return ["toggle"];
  const actions: Array<"edit" | "toggle" | "delete"> = ["edit", "toggle"];
  if (row.purchaseCount === 0 && row.redemptions === 0) actions.push("delete");
  return actions;
}

/** What a row's edit form locks or bounds because of existing purchases. */
export function promoEditLocks(row: AdminPromoCode): { termsLocked: boolean; minMaxRedemptions: number } {
  return {
    termsLocked: row.purchaseCount > 0 || row.redemptions > 0,
    minMaxRedemptions: row.redemptions + row.openPurchaseCount,
  };
}

/** Pre-fills the edit form from a stored promo row. */
export function promoToDraft(row: AdminPromoCode): PromoCodeDraft {
  const plan =
    row.planCodes.length === 1 && (row.planCodes[0] === "PLUS" || row.planCodes[0] === "PRO")
      ? row.planCodes[0]
      : "ALL";
  return {
    code: row.code,
    percentOff: String(row.percentOff),
    validTo: row.validTo ? todayVn(new Date(row.validTo)) : "",
    plan,
    maxRedemptions: row.maxRedemptions === null ? "" : String(row.maxRedemptions),
    note: row.note ?? "",
  };
}

/** Builds a minimal PATCH body with only changed fields, or returns a Vietnamese error. */
export function promoEditBody(
  draft: PromoCodeDraft,
  row: AdminPromoCode,
  now = new Date(),
):
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; error: string } {
  const body: Record<string, unknown> = {};

  const percent = Number(draft.percentOff);
  if (!Number.isInteger(percent) || percent < 1 || percent > 90) {
    return { ok: false, error: "Mức giảm là số nguyên từ 1 đến 90%." };
  }
  if (percent !== row.percentOff) body.percentOff = percent;

  // A code listing both paid plans applies to every plan, like an empty list.
  const rowIsAll = row.planCodes.length === 0 || (row.planCodes.includes("PLUS") && row.planCodes.includes("PRO"));
  const plansChanged = draft.plan === "ALL" ? !rowIsAll : !sameSet([draft.plan], row.planCodes);
  if (plansChanged) body.planCodes = draft.plan === "ALL" ? [] : [draft.plan];

  const origValidTo = promoToDraft(row).validTo;
  if (draft.validTo !== origValidTo) {
    if (!draft.validTo) {
      if (row.validTo !== null) body.validTo = null;
    } else {
      const end = new Date(`${draft.validTo}T23:59:59+07:00`);
      if (Number.isNaN(end.getTime())) return { ok: false, error: "Ngày hết hạn không hợp lệ." };
      if (end.getTime() <= now.getTime()) {
        return { ok: false, error: "Ngày hết hạn đã qua. Chọn hôm nay hoặc một ngày sau." };
      }
      body.validTo = end.toISOString();
    }
  }

  const max = draft.maxRedemptions.trim() ? Number(draft.maxRedemptions) : null;
  if (max !== null && (!Number.isInteger(max) || max < 1)) {
    return { ok: false, error: "Số lượt tối đa là số nguyên dương, hoặc để trống." };
  }
  if (max !== null) {
    const { minMaxRedemptions } = promoEditLocks(row);
    if (max < minMaxRedemptions) {
      return { ok: false, error: `Lượt tối đa không thể thấp hơn ${minMaxRedemptions}.` };
    }
    if (max !== row.maxRedemptions) body.maxRedemptions = max;
  } else if (row.maxRedemptions !== null) {
    body.maxRedemptions = null;
  }

  const nextNote = draft.note.trim();
  if (nextNote !== (row.note ?? "")) body.note = nextNote;

  if (Object.keys(body).length === 0) {
    return { ok: false, error: "Chưa có thay đổi nào." };
  }
  return { ok: true, body };
}
