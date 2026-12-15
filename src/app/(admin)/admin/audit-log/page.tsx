"use client";

import { Fragment, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { adminAuditService } from "@/lib/api/services/admin-audit.service";
import {
  AUDIT_PAGE_SIZE,
  EMPTY_AUDIT_FILTERS,
  auditParamsFromFilters,
  auditStatusTone,
  describeAuditAction,
  summarizeAuditPayload,
  type AuditFilters,
  type AuditLogRow,
} from "@/lib/admin/auditLogLogic";

const METHODS = ["POST", "PUT", "PATCH", "DELETE", "GET"] as const;

const toneClass = {
  success: "bg-emerald-50 text-emerald-700",
  warning: "bg-amber-50 text-amber-700",
  error: "bg-rose-50 text-rose-700",
} as const;

const inputClass =
  "min-h-11 rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

function Detail({ row }: { row: AuditLogRow }) {
  const block = (title: string, value: unknown) => (
    <div className="min-w-0 flex-1">
      <p className="text-xs font-semibold text-slate-600">{title}</p>
      <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-800">
        {value == null ? "Không có" : JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
  return (
    <div className="space-y-3 px-4 py-4">
      <div className="flex flex-wrap gap-4">
        {block("Tham số", row.params)}
        {block("Nội dung gửi lên (đã che mật khẩu, token)", row.body)}
      </div>
      <dl className="grid gap-x-6 gap-y-1 text-xs text-slate-600 sm:grid-cols-3">
        <div>
          <dt className="inline font-semibold">Đường dẫn: </dt>
          <dd className="inline break-all">{row.route}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">Mã yêu cầu: </dt>
          <dd className="inline">{row.requestId ?? "Không có"}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">Trình duyệt: </dt>
          <dd className="inline break-all">{row.userAgent ?? "Không có"}</dd>
        </div>
      </dl>
    </div>
  );
}

export default function AdminAuditLogPage() {
  const [form, setForm] = useState<AuditFilters>(EMPTY_AUDIT_FILTERS);
  const [applied, setApplied] = useState<AuditFilters>(EMPTY_AUDIT_FILTERS);
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<number | null>(null);

  const query = useQuery({
    queryKey: ["admin", "audit-logs", applied, page],
    queryFn: () => adminAuditService.list(auditParamsFromFilters(applied, page)),
    placeholderData: (previous) => previous,
  });

  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));

  const apply = (event: React.FormEvent) => {
    event.preventDefault();
    setApplied(form);
    setPage(1);
    setOpenId(null);
  };
  const reset = () => {
    setForm(EMPTY_AUDIT_FILTERS);
    setApplied(EMPTY_AUDIT_FILTERS);
    setPage(1);
    setOpenId(null);
  };
  const set = (key: keyof AuditFilters) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 md:px-8">
      <header>
        <h1 className="text-3xl font-bold text-slate-900">Nhật ký quản trị</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Mọi thao tác ghi của quản trị viên (tạo, sửa, xoá, cấp gói…) và việc xem dữ liệu cá
          nhân của học viên. Chỉ đọc: không sửa hoặc xoá được từ trang này.
        </p>
      </header>

      <form
        onSubmit={apply}
        className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          Mã quản trị viên
          <input
            inputMode="numeric"
            value={form.actorId}
            onChange={(e) => set("actorId")(e.target.value)}
            placeholder="Ví dụ 12"
            className={`${inputClass} w-36`}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          Phương thức
          <select
            value={form.method}
            onChange={(e) => set("method")(e.target.value)}
            className={`${inputClass} w-36`}
          >
            <option value="">Tất cả</option>
            {METHODS.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-xs font-semibold text-slate-600">
          Đường dẫn chứa
          <input
            value={form.route}
            onChange={(e) => set("route")(e.target.value)}
            placeholder="Ví dụ users, promo-codes"
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          Từ ngày
          <input
            type="date"
            value={form.from}
            onChange={(e) => set("from")(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          Đến ngày
          <input
            type="date"
            value={form.to}
            onChange={(e) => set("to")(e.target.value)}
            className={inputClass}
          />
        </label>
        <div className="flex gap-2">
          <button
            type="submit"
            className="min-h-11 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Lọc
          </button>
          <button
            type="button"
            onClick={reset}
            className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Xoá bộ lọc
          </button>
        </div>
      </form>

      {query.isError && (
        <div role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">
          Không tải được nhật ký. Vui lòng thử lại.
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-3 py-3">Thời gian</th>
                <th className="px-3 py-3">Quản trị viên</th>
                <th className="px-3 py-3">Thao tác</th>
                <th className="px-3 py-3">Kết quả</th>
                <th className="px-3 py-3">Địa chỉ IP</th>
                <th className="px-3 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {query.isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-600">
                    <Loader2 className="mx-auto animate-spin" />
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-600">
                    Chưa có thao tác nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                items.map((row) => {
                  const open = openId === row.id;
                  const summary = summarizeAuditPayload(row.body ?? row.params);
                  return (
                    <Fragment key={row.id}>
                      <tr className="align-top hover:bg-slate-50">
                        <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                          {new Date(row.createdAt).toLocaleString("vi-VN")}
                        </td>
                        <td className="px-3 py-3">
                          <span className="break-all font-semibold text-slate-900">{row.actorEmail}</span>
                          {row.actorId == null && (
                            <span className="ml-2 text-xs text-slate-500">(tài khoản đã xoá)</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-slate-900">
                            {describeAuditAction(row.method, row.route)}
                          </p>
                          {summary && (
                            <p className="mt-0.5 max-w-[260px] truncate text-xs text-slate-600">
                              {summary}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${toneClass[auditStatusTone(row.status)]}`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {row.ip ?? "—"}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            aria-expanded={open}
                            onClick={() => setOpenId(open ? null : row.id)}
                            className="min-h-10 whitespace-nowrap rounded-lg px-3 text-sm font-semibold text-blue-600 hover:bg-blue-50"
                          >
                            {open ? "Ẩn" : "Chi tiết"}
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr className="bg-slate-50">
                          <td colSpan={6}>
                            <Detail row={row} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {total > 0 && (
        <nav
          aria-label="Phân trang nhật ký"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 shadow-sm"
        >
          <p className="text-sm text-slate-600">
            Trang {page} / {totalPages} · {total} dòng
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || query.isFetching}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ChevronLeft size={16} />
              Trước
            </button>
            <button
              type="button"
              disabled={page >= totalPages || query.isFetching}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Sau
              <ChevronRight size={16} />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
