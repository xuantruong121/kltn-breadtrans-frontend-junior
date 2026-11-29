import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMPTY_PROMO_DRAFT,
  digitsOnly,
  promoDraftToBody,
  promoEditBody,
  promoEditLocks,
  promoRowActions,
  promoStatus,
  promoToDraft,
  todayVn,
  type AdminPromoCode,
} from "./promoCodes.ts";

test("promoDraftToBody builds the request from the form", () => {
  const result = promoDraftToBody({
    ...EMPTY_PROMO_DRAFT,
    code: " tet 2027 ",
    percentOff: "15",
    validTo: "2027-02-15",
    plan: "PLUS",
    maxRedemptions: "100",
    note: " Tết ",
  }, new Date("2026-11-04T10:00:00Z"));
  assert.deepEqual(result, {
    ok: true,
    body: {
      code: "TET2027",
      percentOff: 15,
      validTo: "2027-02-15T16:59:59.000Z",
      planCodes: ["PLUS"],
      maxRedemptions: 100,
      note: "Tết",
    },
  });
});

test("promoDraftToBody leaves optional fields out", () => {
  assert.deepEqual(promoDraftToBody({ ...EMPTY_PROMO_DRAFT, code: "ALL20" }), {
    ok: true,
    body: { code: "ALL20", percentOff: 20 },
  });
});

test("promoDraftToBody explains a bad form", () => {
  assert.equal(promoDraftToBody({ ...EMPTY_PROMO_DRAFT, code: "a" }).ok, false);
  assert.equal(promoDraftToBody({ ...EMPTY_PROMO_DRAFT, code: "OK1", percentOff: "95" }).ok, false);
  assert.equal(promoDraftToBody({ ...EMPTY_PROMO_DRAFT, code: "OK1", maxRedemptions: "0" }).ok, false);
});

test("promoStatus", () => {
  const base: AdminPromoCode = {
    id: 1, code: "X", percentOff: 20, validFrom: null, validTo: null, planCodes: [],
    maxRedemptions: null, perUserOnce: true, source: "ADMIN", ownerEmail: null, active: true,
    note: null, redemptions: 0, purchaseCount: 0, openPurchaseCount: 0,
    discountGivenVnd: 0, createdAt: "2026-11-04T00:00:00Z",
  };
  const now = new Date("2026-11-05T00:00:00Z");
  assert.equal(promoStatus(base, now), "Còn hiệu lực");
  assert.equal(promoStatus({ ...base, active: false }, now), "Đã tắt");
  assert.equal(promoStatus({ ...base, validTo: "2026-11-04T00:00:00Z" }, now), "Hết hạn");
  assert.equal(promoStatus({ ...base, maxRedemptions: 1, redemptions: 1 }, now), "Hết lượt");
});

test("an expiry date in the past is refused; today still works", () => {
  const now = new Date("2026-11-04T10:00:00Z"); // 17:00 in Vietnam
  assert.equal(promoDraftToBody({ ...EMPTY_PROMO_DRAFT, code: "OK1", validTo: "2026-11-03" }, now).ok, false);
  assert.equal(promoDraftToBody({ ...EMPTY_PROMO_DRAFT, code: "OK1", validTo: "2026-11-04" }, now).ok, true);
  assert.equal(todayVn(new Date("2026-11-04T18:00:00Z")), "2026-11-05");
});

test("digitsOnly keeps counts and percents non-negative whole numbers", () => {
  assert.equal(digitsOnly("-1"), "1");
  assert.equal(digitsOnly("2.5e3"), "253");
  assert.equal(digitsOnly("abc"), "");
});

const promoRow = (over: Partial<AdminPromoCode> = {}): AdminPromoCode => ({
  id: 1,
  code: "TET20",
  percentOff: 20,
  validFrom: null,
  validTo: null,
  planCodes: [],
  maxRedemptions: null,
  perUserOnce: true,
  source: "ADMIN",
  ownerEmail: null,
  active: true,
  note: null,
  redemptions: 0,
  purchaseCount: 0,
  openPurchaseCount: 0,
  discountGivenVnd: 0,
  createdAt: "2026-11-04T00:00:00Z",
  ...over,
});

test("promoRowActions hides edit and delete for WINBACK and hides delete once used", () => {
  assert.deepEqual(promoRowActions(promoRow({ source: "WINBACK" })), ["toggle"]);
  assert.deepEqual(promoRowActions(promoRow()), ["edit", "toggle", "delete"]);
  assert.deepEqual(promoRowActions(promoRow({ purchaseCount: 1 })), ["edit", "toggle"]);
  assert.deepEqual(promoRowActions(promoRow({ redemptions: 1 })), ["edit", "toggle"]);
});

test("promoEditLocks computes terms lock and minimum maxRedemptions", () => {
  assert.deepEqual(promoEditLocks(promoRow()), { termsLocked: false, minMaxRedemptions: 0 });
  assert.deepEqual(promoEditLocks(promoRow({ purchaseCount: 1 })), { termsLocked: true, minMaxRedemptions: 0 });
  assert.deepEqual(
    promoEditLocks(promoRow({ purchaseCount: 5, redemptions: 3, openPurchaseCount: 2 })),
    { termsLocked: true, minMaxRedemptions: 5 },
  );
});

test("promoToDraft converts expiry to VN date and normalizes plans", () => {
  const dated = promoToDraft(
    promoRow({
      validTo: "2027-02-15T16:59:59.000Z",
      planCodes: ["PRO"],
      maxRedemptions: 50,
      note: "Tết",
    }),
  );
  assert.deepEqual(dated, {
    code: "TET20",
    percentOff: "20",
    validTo: "2027-02-15",
    plan: "PRO",
    maxRedemptions: "50",
    note: "Tết",
  });
  assert.equal(promoToDraft(promoRow({ validTo: null })).validTo, "");
  assert.equal(promoToDraft(promoRow({ planCodes: [] })).plan, "ALL");
  assert.equal(promoToDraft(promoRow({ planCodes: ["PLUS", "PRO"] })).plan, "ALL");
});

test("promoEditBody sends only changed fields, checks limits and expiry, and never sends code", () => {
  const now = new Date("2026-11-04T10:00:00Z");
  const row = promoRow({
    validTo: "2027-02-15T16:59:59.000Z",
    planCodes: ["PRO"],
    maxRedemptions: 10,
    note: "Cũ",
  });
  assert.deepEqual(promoEditBody(promoToDraft(row), row, now), {
    ok: false,
    error: "Chưa có thay đổi nào.",
  });

  const noteOnly = promoEditBody({ ...promoToDraft(row), code: "OTHER", note: "  Mới  " }, row, now);
  assert.deepEqual(noteOnly, { ok: true, body: { note: "Mới" } });
  assert.equal("code" in (noteOnly.ok ? noteOnly.body : {}), false);

  const termsChanged = promoEditBody(
    { ...promoToDraft(row), percentOff: "30", plan: "PLUS" },
    row,
    now,
  );
  assert.deepEqual(termsChanged, {
    ok: true,
    body: { percentOff: 30, planCodes: ["PLUS"] },
  });

  assert.deepEqual(promoEditBody({ ...promoToDraft(row), validTo: "" }, row, now), {
    ok: true,
    body: { validTo: null },
  });

  assert.deepEqual(
    promoEditBody({ ...promoToDraft(promoRow()), validTo: "2027-02-15" }, promoRow(), now),
    { ok: true, body: { validTo: "2027-02-15T16:59:59.000Z" } },
  );

  assert.equal(
    promoEditBody({ ...promoToDraft(promoRow()), validTo: "2026-11-03" }, promoRow(), now).ok,
    false,
  );

  const expiredRow = promoRow({ validTo: "2025-01-01T16:59:59.000Z" });
  const keepExpired = promoEditBody({ ...promoToDraft(expiredRow), note: "Gia hạn sau" }, expiredRow, now);
  assert.deepEqual(keepExpired, { ok: true, body: { note: "Gia hạn sau" } });
  assert.equal("validTo" in (keepExpired.ok ? keepExpired.body : {}), false);

  assert.deepEqual(promoEditBody({ ...promoToDraft(row), maxRedemptions: "" }, row, now), {
    ok: true,
    body: { maxRedemptions: null },
  });

  const usedRow = promoRow({ purchaseCount: 5, redemptions: 3, openPurchaseCount: 2, maxRedemptions: 10 });
  const tooLow = promoEditBody({ ...promoToDraft(usedRow), maxRedemptions: "4" }, usedRow, now);
  assert.equal(tooLow.ok, false);
  assert.match(!tooLow.ok ? tooLow.error : "", /5/);
});

test("promoEditBody does not rewrite a code listing both plans as 'every plan'", () => {
  const both = promoRow({ planCodes: ["PLUS", "PRO"] });
  assert.deepEqual(promoEditBody({ ...promoToDraft(both), note: "x" }, both), { ok: true, body: { note: "x" } });
  assert.deepEqual(promoEditBody({ ...promoToDraft(both), plan: "PLUS" }, both), {
    ok: true,
    body: { planCodes: ["PLUS"] },
  });
});
