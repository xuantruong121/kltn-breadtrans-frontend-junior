"use client";

import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import axiosClient from "@/lib/api/axiosClient";
import { getApiErrorMessage } from "@/lib/utils/apiError";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Pagination } from "@/components/ui";
import { formatVnd } from "@/modules/subscription/planLogic";
import {
  EMPTY_PROMO_DRAFT,
  digitsOnly,
  promoDraftToBody,
  promoEditBody,
  promoEditLocks,
  promoRowActions,
  promoToDraft,
  todayVn,
  promoStatus,
  type AdminPromoCode,
  type PromoCodeDraft,
} from "@/lib/admin/promoCodes";

const KEY = ["admin", "promo-codes"] as const;
const PAGE_SIZE = 20;

type PromoCodePage = {
  data: AdminPromoCode[];
  meta: { total: number; page: number; limit: number; totalPages: number };
};
const TH = "px-3 py-3";
const INPUT =
  "mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400/30 disabled:bg-slate-100 disabled:text-slate-600 read-only:bg-slate-100 read-only:text-slate-600";
const ROW_BUTTON =
  "whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-semibold disabled:cursor-wait";

const dateText = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "—";

const STATUS_STYLE: Record<string, string> = {
  "Còn hiệu lực": "bg-emerald-50 text-emerald-800 border-emerald-200",
  "Hết hạn": "bg-slate-100 text-slate-700 border-slate-200",
  "Hết lượt": "bg-amber-50 text-amber-800 border-amber-200",
  "Đã tắt": "bg-rose-50 text-rose-800 border-rose-200",
};

export default function PromoCodesPage() {
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLElement>(null);
  const [source, setSource] = useState<"ADMIN" | "WINBACK">("ADMIN");
  const [draft, setDraft] = useState<PromoCodeDraft>(EMPTY_PROMO_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminPromoCode | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AdminPromoCode | null>(null);

  const locks = editing ? promoEditLocks(editing) : null;

  const [page, setPage] = useState(1);

  const list = useQuery({
    queryKey: [...KEY, source, page],
    queryFn: () =>
      axiosClient.get("/admin/promo-codes", {
        params: { source, page, limit: PAGE_SIZE },
      }) as unknown as Promise<PromoCodePage>,
    placeholderData: keepPreviousData,
  });
  const rows = list.data?.data ?? [];
  const meta = list.data?.meta;

  // The page that no longer exists (its last row was just deleted) steps back one.
  useEffect(() => {
    if (meta && page > meta.totalPages) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the last row of the last page was just removed
      setPage(meta.totalPages);
    }
  }, [meta, page]);

  const resetForm = () => {
    setEditing(null);
    setDraft(EMPTY_PROMO_DRAFT);
    setFormError(null);
  };

  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      axiosClient.post("/admin/promo-codes", body) as Promise<AdminPromoCode>,
    onSuccess: (row) => {
      toast.success(`Đã tạo mã ${row.code}`);
      resetForm();
      queryClient.invalidateQueries({ queryKey: KEY });
    },
    onError: (error) => setFormError(getApiErrorMessage(error, "Không tạo được mã.")),
  });

  const update = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Record<string, unknown> }) =>
      axiosClient.patch(`/admin/promo-codes/${id}`, body) as Promise<AdminPromoCode>,
    onSuccess: (row) => {
      toast.success(`Đã lưu mã ${row.code}`);
      resetForm();
      queryClient.invalidateQueries({ queryKey: KEY });
    },
    onError: (error) => setFormError(getApiErrorMessage(error, "Chưa lưu được mã.")),
  });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) =>
      axiosClient.patch(`/admin/promo-codes/${id}`, { active }) as Promise<AdminPromoCode>,
    onSuccess: (row) => {
      toast.success(row.active ? `Đã bật mã ${row.code}` : `Đã tắt mã ${row.code}`);
      queryClient.invalidateQueries({ queryKey: KEY });
    },
    onError: (error) => toast.error(getApiErrorMessage(error, "Không đổi được trạng thái mã.")),
  });

  const remove = useMutation({
    mutationFn: (id: number) => axiosClient.delete(`/admin/promo-codes/${id}`),
    onSuccess: () => {
      toast.success(`Đã xoá mã ${pendingDelete?.code ?? ""}`.trim());
      if (editing && editing.id === pendingDelete?.id) resetForm();
      queryClient.invalidateQueries({ queryKey: KEY });
    },
    onError: (error) => toast.error(getApiErrorMessage(error, "Chưa xoá được mã.")),
    onSettled: () => setPendingDelete(null),
  });

  const set = (field: keyof PromoCodeDraft) => (value: string) =>
    setDraft((d) => ({ ...d, [field]: value }));

  const startEdit = (row: AdminPromoCode) => {
    setEditing(row);
    setDraft(promoToDraft(row));
    setFormError(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const switchSource = (value: "ADMIN" | "WINBACK") => {
    if (value === source) return;
    resetForm();
    setSource(value);
    setPage(1);
  };

  const submit = () => {
    const result = editing ? promoEditBody(draft, editing) : promoDraftToBody(draft);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setFormError(null);
    if (editing) update.mutate({ id: editing.id, body: result.body });
    else create.mutate(result.body);
  };

  const saving = create.isPending || update.isPending;

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-12">
      <header className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Mã giảm giá</h1>
        <p className="mt-1 text-sm text-slate-600">
          Tạo mã cho đợt khuyến mãi và theo dõi số lượt dùng. Mã kéo quay lại do hệ thống tự tạo: giảm 20%,
          dùng trong 7 ngày, gửi 3 ngày sau khi gói của học viên hết hạn.
        </p>
      </header>

      <section
        ref={formRef}
        className="scroll-mt-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        aria-labelledby="new-code"
      >
        <h2 id="new-code" className="text-sm font-semibold text-slate-900">
          {editing ? `Sửa mã ${editing.code}` : "Tạo mã mới"}
        </h2>
        <form
          className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label className="text-sm font-medium text-slate-700 lg:col-span-2">
            Mã
            <input
              className={`${INPUT} uppercase`}
              value={draft.code}
              onChange={(e) => set("code")(e.target.value)}
              placeholder="TET2027"
              maxLength={30}
              readOnly={editing !== null}
            />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Giảm (%)
            <input
              className={INPUT}
              inputMode="numeric"
              maxLength={2}
              value={draft.percentOff}
              onChange={(e) => set("percentOff")(digitsOnly(e.target.value))}
              readOnly={locks?.termsLocked}
            />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Gói áp dụng
            <select
              className={INPUT}
              value={draft.plan}
              onChange={(e) => set("plan")(e.target.value)}
              disabled={locks?.termsLocked}
            >
              <option value="ALL">Mọi gói</option>
              <option value="PLUS">Chỉ Plus</option>
              <option value="PRO">Chỉ Pro</option>
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">
            Hết hạn (hết ngày)
            <input className={INPUT} type="date" min={todayVn()} value={draft.validTo} onChange={(e) => set("validTo")(e.target.value)} />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Lượt tối đa
            <input
              className={INPUT}
              inputMode="numeric"
              maxLength={6}
              value={draft.maxRedemptions}
              onChange={(e) => set("maxRedemptions")(digitsOnly(e.target.value))}
              placeholder="Không giới hạn"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2 lg:col-span-4">
            Mô tả
            <input className={INPUT} value={draft.note} onChange={(e) => set("note")(e.target.value)} maxLength={200} />
          </label>
          <div className="flex items-end gap-2 lg:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="h-10 w-full rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-wait"
            >
              {editing ? (update.isPending ? "Đang lưu…" : "Lưu thay đổi") : create.isPending ? "Đang tạo…" : "Tạo mã"}
            </button>
            {editing && (
              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
                className="h-10 shrink-0 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-wait"
              >
                Huỷ
              </button>
            )}
          </div>
          {locks?.termsLocked && (
            <p className="text-xs text-slate-600 sm:col-span-2 lg:col-span-6">
              Mã đã có lượt mua nên không đổi mức giảm và gói. Muốn đổi, tắt mã này và tạo mã mới.
            </p>
          )}
          {locks && locks.minMaxRedemptions > 0 && (
            <p className="text-xs text-slate-600 sm:col-span-2 lg:col-span-6">
              Lượt tối đa không thấp hơn {locks.minMaxRedemptions} (lượt đã dùng và đơn đang chờ thanh toán). Để trống nếu
              không giới hạn.
            </p>
          )}
          <p className="text-xs text-slate-600 sm:col-span-2 lg:col-span-6">
            Mỗi học viên dùng một mã một lần. Phần giảm làm tròn xuống bội số 1.000 đ.
          </p>
          {formError && (
            <p role="alert" className="text-sm text-rose-700 sm:col-span-2 lg:col-span-6">
              {formError}
            </p>
          )}
        </form>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Danh sách mã</h2>
          <div className="flex gap-2" role="group" aria-label="Nguồn mã">
            {(
              [
                ["ADMIN", "Do admin tạo"],
                ["WINBACK", "Kéo quay lại"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={source === value}
                onClick={() => switchSource(value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  source === value
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {list.isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="size-5 animate-spin text-slate-500" />
          </div>
        ) : list.isError ? (
          <div className="p-6 text-center text-sm text-rose-700">
            <AlertCircle className="mx-auto mb-2 size-6" />
            Không tải được danh sách mã.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="whitespace-nowrap border-b border-slate-200 bg-slate-100/75 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <th className={`${TH} pl-4`}>Mã</th>
                  <th className={TH}>Giảm</th>
                  <th className={TH}>Gói</th>
                  <th className={TH}>{source === "WINBACK" ? "Học viên" : "Mô tả"}</th>
                  <th className={TH}>Hết hạn</th>
                  <th className={`${TH} text-right`}>Đã dùng</th>
                  <th className={`${TH} text-right`}>Đã giảm</th>
                  <th className={TH}>Trạng thái</th>
                  <th className={`${TH} pr-4 text-right`}>Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-5 py-8 text-center text-slate-500">
                      Chưa có mã nào.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => {
                    const status = promoStatus(row);
                    const actions = promoRowActions(row);
                    return (
                      <tr key={row.id} className={editing?.id === row.id ? "bg-slate-50" : undefined}>
                        <td className={`${TH} pl-4 font-mono font-semibold text-slate-900`}>{row.code}</td>
                        <td className={`${TH} tabular-nums`}>{row.percentOff}%</td>
                        <td className={TH}>{row.planCodes.length ? row.planCodes.join(", ") : "Mọi gói"}</td>
                        <td className={`${TH} max-w-36 truncate`}>{source === "WINBACK" ? row.ownerEmail : row.note ?? "—"}</td>
                        <td className={`${TH} whitespace-nowrap`}>{dateText(row.validTo)}</td>
                        <td className={`${TH} text-right tabular-nums`}>
                          {row.redemptions}
                          {row.maxRedemptions !== null ? `/${row.maxRedemptions}` : ""}
                        </td>
                        <td className={`${TH} whitespace-nowrap text-right tabular-nums`}>{formatVnd(row.discountGivenVnd)}</td>
                        <td className={TH}>
                          <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[status]}`}>
                            {status}
                          </span>
                        </td>
                        <td className={`${TH} pr-4`}>
                          <div className="flex justify-end gap-1.5">
                            {actions.includes("edit") && (
                              <button
                                type="button"
                                onClick={() => startEdit(row)}
                                className={`${ROW_BUTTON} border-slate-200 text-slate-700 hover:bg-slate-50`}
                              >
                                Sửa
                              </button>
                            )}
                            {actions.includes("toggle") && (
                              <button
                                type="button"
                                disabled={toggle.isPending}
                                onClick={() => toggle.mutate({ id: row.id, active: !row.active })}
                                className={`${ROW_BUTTON} border-slate-200 text-slate-700 hover:bg-slate-50`}
                              >
                                {row.active ? "Tắt" : "Bật"}
                              </button>
                            )}
                            {actions.includes("delete") && (
                              <button
                                type="button"
                                disabled={remove.isPending}
                                onClick={() => setPendingDelete(row)}
                                className={`${ROW_BUTTON} border-rose-200 text-rose-700 hover:bg-rose-50`}
                              >
                                Xoá
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
        {meta && (
          <Pagination
            className="mx-4 pb-4"
            currentPage={meta.page}
            totalPages={meta.totalPages}
            totalItems={meta.total}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        )}
      </section>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Xoá mã ${pendingDelete?.code ?? ""}?`}
        description="Mã chưa ai dùng nên xoá hẳn, không khôi phục được."
        confirmLabel="Xoá"
        cancelLabel="Huỷ"
        isPending={remove.isPending}
        onConfirm={() => pendingDelete && remove.mutate(pendingDelete.id)}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
