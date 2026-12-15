import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  auditParamsFromFilters,
  auditStatusTone,
  describeAuditAction,
  summarizeAuditPayload,
} from "./auditLogLogic.ts";

describe("describeAuditAction", () => {
  it("names the user actions an admin takes", () => {
    assert.equal(describeAuditAction("POST", "/api/admin/users"), "Tạo người dùng");
    assert.equal(describeAuditAction("PATCH", "/api/admin/users/:id"), "Sửa người dùng");
    assert.equal(describeAuditAction("DELETE", "/api/admin/users/:id"), "Xoá người dùng");
    assert.equal(
      describeAuditAction("POST", "/api/admin/users/:id/send-password-reset"),
      "Gửi thư đặt lại mật khẩu",
    );
    assert.equal(describeAuditAction("GET", "/api/admin/users"), "Xem danh sách người dùng");
    assert.equal(
      describeAuditAction("GET", "/api/admin/users/:id/learning-tracking/:section"),
      "Xem hồ sơ học tập của học viên",
    );
  });

  it("names plan and promo actions", () => {
    assert.equal(describeAuditAction("POST", "/api/admin/subscriptions/grant"), "Cấp gói thành viên");
    assert.equal(describeAuditAction("POST", "/api/admin/subscriptions/:id/revoke"), "Thu hồi gói thành viên");
    assert.equal(describeAuditAction("POST", "/api/admin/promo-codes"), "Tạo mã giảm giá");
    assert.equal(describeAuditAction("DELETE", "/api/admin/promo-codes/:id"), "Xoá mã giảm giá");
  });

  it("works without the /api prefix", () => {
    assert.equal(describeAuditAction("POST", "/admin/users"), "Tạo người dùng");
  });

  it("falls back to the method and route for anything else", () => {
    assert.equal(
      describeAuditAction("POST", "/api/admin/exams/:id/publish"),
      "POST /admin/exams/:id/publish",
    );
  });
});

describe("auditStatusTone", () => {
  it("separates success, refused and failed", () => {
    assert.equal(auditStatusTone(201), "success");
    assert.equal(auditStatusTone(200), "success");
    assert.equal(auditStatusTone(400), "warning");
    assert.equal(auditStatusTone(404), "warning");
    assert.equal(auditStatusTone(500), "error");
  });
});

describe("summarizeAuditPayload", () => {
  it("is empty for nothing", () => {
    assert.equal(summarizeAuditPayload(null), "");
    assert.equal(summarizeAuditPayload(undefined), "");
  });

  it("joins the first fields as key: value", () => {
    assert.equal(
      summarizeAuditPayload({ email: "a@b.c", role: "ADMIN", password: "[redacted]" }),
      "email: a@b.c · role: ADMIN · password: [redacted]",
    );
  });

  it("cuts a long summary", () => {
    const out = summarizeAuditPayload({ text: "x".repeat(300) }, 60);
    assert.ok(out.length <= 61, `${out.length}`);
    assert.ok(out.endsWith("…"));
  });

  it("writes nested values as JSON", () => {
    assert.equal(summarizeAuditPayload({ query: { role: "STUDENT" } }), 'query: {"role":"STUDENT"}');
  });
});

describe("auditParamsFromFilters", () => {
  it("drops empty filters and keeps the page", () => {
    assert.deepEqual(
      auditParamsFromFilters({ actorId: "", method: "", route: "  ", from: "", to: "" }, 1),
      { page: 1, limit: 20 },
    );
  });

  it("turns filters into query params", () => {
    const params = auditParamsFromFilters(
      { actorId: "7", method: "DELETE", route: " users ", from: "2026-12-01", to: "2026-12-02" },
      3,
    );
    assert.equal(params.page, 3);
    assert.equal(params.actorId, 7);
    assert.equal(params.method, "DELETE");
    assert.equal(params.route, "users");
    assert.equal(params.from, new Date("2026-12-01T00:00:00").toISOString());
    assert.equal(params.to, new Date("2026-12-02T23:59:59.999").toISOString());
  });

  it("ignores an actor id that is not a number", () => {
    const params = auditParamsFromFilters({ actorId: "abc", method: "", route: "", from: "", to: "" }, 1);
    assert.equal(params.actorId, undefined);
  });
});
