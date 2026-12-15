"use client";

import React, { useState, useRef, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, ShieldCheck, AlertCircle, RotateCw, TicketPercent, X } from "lucide-react";
import toast from "react-hot-toast";
import { useAuthStore } from "@/stores/authStore";
import {
  planService,
  mapPlanPurchaseErrorMessage,
  PLAN_QUERY_KEYS,
  shouldRefreshPlanCatalogAfterPurchaseError,
  type PlanPurchase,
} from "@/lib/api/services/plan.service";
import {
  generateIdempotencyKey,
  preparePurchasePayload,
  resolveEffectivePlanDisplay,
  getLoginRedirectUrl,
  availablePlanTerms,
  pickPlanTerm,
  termSavingPercent,
  normalizePromoCode,
  formatVnd,
  type PromoPreview,
  type PurchasablePlanVersionInfo,
} from "@/modules/subscription/planLogic";
import { useSyncOpenPayosPayments } from "@/modules/subscription/useSyncOpenPayosPayments";
import { PlanCard } from "@/modules/subscription/components/PlanCard";
import { PlanPaymentModal } from "@/modules/subscription/components/PlanPaymentModal";
import { PlanComparisonTable } from "@/modules/subscription/components/PlanComparisonTable";
import { PlanFaqAccordion } from "@/modules/subscription/components/PlanFaqAccordion";
import { PlanExpiryBanner } from "@/modules/subscription/components/PlanExpiryBanner";
import { ReferralCard } from "@/components/referral/ReferralCard";

function PlansPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightPlus = searchParams.get("highlight") === "plus";
  const highlightPro = searchParams.get("highlight") === "pro";
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();

  // Active payment modal state
  const [activePurchaseId, setActivePurchaseId] = useState<number | null>(null);
  const [activePurchasePlanCode, setActivePurchasePlanCode] = useState<"PLUS" | "PRO">("PLUS");

  const handleClosePaymentModal = React.useCallback(() => {
    setActivePurchaseId(null);
    setActivePurchasePlanCode("PLUS");
  }, []);

  // Logical idempotency key cached per purchase attempt
  const currentIdempotencyKeyRef = useRef<string>(generateIdempotencyKey());

  // 1. Authoritative Current Plan Query (User specific)
  const {
    data: effectivePlan,
    isLoading: isLoadingPlan,
  } = useQuery({
    queryKey: PLAN_QUERY_KEYS.effectivePlan,
    queryFn: planService.getEffectivePlan,
    enabled: !!user,
  });

  // 2. Query student purchases to resume any open pending purchase
  const { data: myPurchases } = useQuery({
    queryKey: PLAN_QUERY_KEYS.myPurchases,
    queryFn: planService.getMyPurchases,
    enabled: !!user,
  });
  useSyncOpenPayosPayments(myPurchases);

  // 3. Public Plan Catalog Query (guest-safe, read-only, not tied to auth)
  const {
    data: catalogData,
    isLoading: isLoadingCatalog,
    isError: isCatalogError,
    refetch: refetchCatalog,
  } = useQuery({
    queryKey: PLAN_QUERY_KEYS.catalog,
    queryFn: planService.getPublicCatalog,
    staleTime: 60 * 1000,
  });

  // Authoritative discovery: derives purchasable terms strictly from the
  // backend catalog. A plan sells 30, 90 and 180 days; the learner picks one.
  const terms = React.useMemo(() => availablePlanTerms(catalogData?.plans), [catalogData]);
  const [chosenTerm, setChosenTerm] = useState<number | null>(null);
  const termDays = chosenTerm !== null && terms.includes(chosenTerm) ? chosenTerm : (terms[0] ?? 30);
  const purchasablePlusVersion = React.useMemo<PurchasablePlanVersionInfo | null>(
    () => pickPlanTerm(catalogData?.plans, "PLUS", termDays),
    [catalogData, termDays],
  );
  const purchasableProVersion = React.useMemo<PurchasablePlanVersionInfo | null>(
    () => pickPlanTerm(catalogData?.plans, "PRO", termDays),
    [catalogData, termDays],
  );

  // Promo code: typed (or prefilled from a win-back link ?promo=CODE), then
  // priced by the server for each plan of the chosen term.
  const [promoInput, setPromoInput] = useState(() => searchParams.get("promo") ?? "");
  const [appliedCode, setAppliedCode] = useState<string | null>(() =>
    normalizePromoCode(searchParams.get("promo") ?? "") || null,
  );
  const promoQuery = (version: PurchasablePlanVersionInfo | null) => ({
    queryKey: PLAN_QUERY_KEYS.promoPreview(version?.id ?? 0, appliedCode ?? ""),
    queryFn: () => planService.getPromoPreview(version!.id, appliedCode!),
    enabled: !!user && !!appliedCode && !!version,
    staleTime: 30 * 1000,
  });
  const { data: plusPromo, isFetching: plusPromoLoading } = useQuery(promoQuery(purchasablePlusVersion));
  const { data: proPromo, isFetching: proPromoLoading } = useQuery(promoQuery(purchasableProVersion));
  const promoFor = (preview: PromoPreview | undefined) =>
    appliedCode && preview?.valid
      ? { amountVnd: preview.amountVnd, discountVnd: preview.discountVnd, code: preview.code }
      : null;

  // A learner who already pays: ask the server where each plan would sit
  // (renewal queued after the running plan, or an upgrade with converted days).
  const hasPaidPlan = resolveEffectivePlanDisplay(effectivePlan).isPaid;
  const { data: plusRenewal } = useQuery({
    queryKey: PLAN_QUERY_KEYS.renewalPreview(purchasablePlusVersion?.id ?? 0),
    queryFn: () => planService.getRenewalPreview(purchasablePlusVersion!.id),
    enabled: !!user && hasPaidPlan && !!purchasablePlusVersion,
    staleTime: 30 * 1000,
  });
  const { data: proRenewal } = useQuery({
    queryKey: PLAN_QUERY_KEYS.renewalPreview(purchasableProVersion?.id ?? 0),
    queryFn: () => planService.getRenewalPreview(purchasableProVersion!.id),
    enabled: !!user && hasPaidPlan && !!purchasableProVersion,
    staleTime: 30 * 1000,
  });

  // Purchase creation mutation
  const purchaseMutation = useMutation({
    mutationFn: async ({ planVersionId, promoCode }: { planVersionId: number; promoCode?: string }) => {
      // Strictly validated payload: planVersionId, idempotencyKey and at most
      // a code name; the server sets every price.
      const payload = preparePurchasePayload(
        planVersionId,
        currentIdempotencyKeyRef.current,
        promoCode,
      );
      return await planService.createPurchase(payload);
    },
    onSuccess: (purchase: PlanPurchase) => {
      // Refresh idempotency key for next purchase attempt
      currentIdempotencyKeyRef.current = generateIdempotencyKey();
      queryClient.invalidateQueries({ queryKey: PLAN_QUERY_KEYS.myPurchases });
      queryClient.invalidateQueries({ queryKey: ["plan-renewal-preview"] });
      queryClient.invalidateQueries({ queryKey: PLAN_QUERY_KEYS.expirySummary });
      setActivePurchaseId(purchase.id);
      setActivePurchasePlanCode(purchase.planCode === "PRO" ? "PRO" : "PLUS");
    },
    onError: (err: any) => {
      const msg = mapPlanPurchaseErrorMessage(err, "Không thể khởi tạo thanh toán. Vui lòng thử lại.");
      toast.error(msg);
      if (shouldRefreshPlanCatalogAfterPurchaseError(err)) {
        queryClient.invalidateQueries({ queryKey: PLAN_QUERY_KEYS.catalog });
      }
    },
  });

  const handleInitiatePurchase = (targetPlan: "PLUS" | "PRO", version: PurchasablePlanVersionInfo | null) => {
    if (!user) {
      router.push(getLoginRedirectUrl(targetPlan === "PRO" ? "pro" : "plus"));
      return;
    }

    if (!version) {
      toast.error("Gói dịch vụ này hiện chưa mở bán. Vui lòng quay lại sau.");
      return;
    }

    // Protection against rapid double clicks
    if (purchaseMutation.isPending) {
      return;
    }

    // Check if there is already an open pending purchase in history
    // A code is sent only when the server accepted it for this plan.
    const promoCode = promoFor(targetPlan === "PRO" ? proPromo : plusPromo)?.code;

    // Only for the same plan, term and code: a 30-day pending payment must not
    // open when the learner chose 90 days or added a code.
    const openPending = myPurchases?.find(
      (p) =>
        p.planVersionId === version.id &&
        p.isActivePaymentIntent === true &&
        (p.promoCode ?? null) === (promoCode ?? null),
    );
    if (openPending) {
      setActivePurchaseId(openPending.id);
      setActivePurchasePlanCode(targetPlan);
      return;
    }

    purchaseMutation.mutate({ planVersionId: version.id, promoCode });
  };

  const handleInitiatePlusPurchase = () => handleInitiatePurchase("PLUS", purchasablePlusVersion);
  const handleInitiateProPurchase = () => handleInitiatePurchase("PRO", purchasableProVersion);

  const handleCreateNewFromModal = () => {
    setActivePurchaseId(null);
    const version = activePurchasePlanCode === "PRO" ? purchasableProVersion : purchasablePlusVersion;
    if (!version || purchaseMutation.isPending) return;
    currentIdempotencyKeyRef.current = generateIdempotencyKey();
    const promoCode = promoFor(activePurchasePlanCode === "PRO" ? proPromo : plusPromo)?.code;
    purchaseMutation.mutate({ planVersionId: version.id, promoCode });
  };

  const planDisplay = resolveEffectivePlanDisplay(effectivePlan);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8 pb-12 pt-2">
      {/* ── Top Header ────────────────────────────────────────────── */}
      <header className="space-y-3 text-center sm:text-left">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3.5 py-1 text-xs font-bold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
              <ShieldCheck size={15} aria-hidden="true" />
              <span>Gói dịch vụ & quyền lợi học tập</span>
            </div>
            <h1 className="mt-2.5 text-3xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-slate-100">
              Nâng cấp trải nghiệm học tập
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
              Lựa chọn gói dịch vụ phù hợp để mở khóa nội dung và lộ trình học tập.
            </p>
          </div>

          {/* Current Plan Status Box for logged-in students */}
          {user && !isLoadingPlan && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 text-left shrink-0 sm:min-w-[220px]">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                Gói hiện tại của bạn:
              </span>
              <div className="flex items-center gap-2 mt-1">
                <span className="font-black text-base text-slate-900 dark:text-slate-100">
                  {planDisplay.planDisplayName}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold border ${
                    planDisplay.isPaid
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                      : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {planDisplay.isPaid ? "Đang hoạt động" : "Cơ bản"}
                </span>
              </div>
              {planDisplay.isPaid && planDisplay.expiryDateText && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1.5 font-semibold">
                  Hết hạn ngày: {planDisplay.expiryDateText}
                </p>
              )}
            </div>
          )}
        </div>
      </header>

      {/* On this page the cards below are the way to renew. */}
      <PlanExpiryBanner showRenewLink={false} />

      {/* ── Catalog Error Banner ──────────────────────────────────── */}
      {isCatalogError && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2.5">
            <AlertCircle size={18} className="text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Không thể kết nối danh mục gói mới nhất từ máy chủ.</span>
          </div>
          <button
            type="button"
            onClick={() => refetchCatalog()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-400/80 dark:border-amber-700 bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-200 font-bold hover:bg-amber-100/50 dark:hover:bg-slate-800 transition-colors cursor-pointer self-start sm:self-auto"
          >
            <RotateCw size={13} />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {/* ── Term picker: 30 / 90 / 180 days ─────────────────────── */}
      {terms.length > 1 && (
        <div className="flex flex-col items-center gap-2 sm:flex-row sm:justify-center">
          <span id="plan-term-label" className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Thời hạn gói
          </span>
          <div
            role="radiogroup"
            aria-labelledby="plan-term-label"
            className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900"
          >
            {terms.map((days) => {
              const saving = termSavingPercent(catalogData?.plans, "PLUS", days);
              const active = days === termDays;
              return (
                <button
                  key={days}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setChosenTerm(days)}
                  className={`flex min-h-11 flex-col items-center justify-center whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-colors sm:min-h-10 sm:flex-row sm:px-4 ${
                    active
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {days} ngày
                  {saving && (
                    <span
                      className={`text-xs font-bold sm:ml-1.5 ${
                        active ? "text-emerald-300 dark:text-emerald-700" : "text-emerald-700 dark:text-emerald-400"
                      }`}
                    >
                      -{saving}%
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Promo code ───────────────────────────────────────────── */}
      <section aria-labelledby="promo-title" className="mx-auto w-full max-w-xl">
        <form
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            const code = normalizePromoCode(promoInput);
            if (!code) return;
            if (!user) {
              router.push(getLoginRedirectUrl("plus"));
              return;
            }
            setAppliedCode(code || null);
          }}
        >
          <label className="flex-1">
            <span id="promo-title" className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-300">
              <TicketPercent size={16} strokeWidth={2} aria-hidden="true" />
              Mã giảm giá
            </span>
            <input
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value)}
              maxLength={40}
              autoComplete="off"
              placeholder="Nhập mã nếu có"
              className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold uppercase tracking-wide text-slate-900 placeholder:normal-case placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              className={`h-11 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white transition-colors hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 ${
                normalizePromoCode(promoInput) ? "" : "invisible"
              }`}
            >
              Áp dụng
            </button>
            {appliedCode && (
              <button
                type="button"
                onClick={() => {
                  setAppliedCode(null);
                  setPromoInput("");
                }}
                aria-label="Bỏ mã giảm giá"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
          </div>
        </form>
        {appliedCode && user && (
          <ul className="mt-2 space-y-1 text-sm" aria-live="polite">
            {(
              [
                ["Plus", plusPromo, plusPromoLoading],
                ["Pro", proPromo, proPromoLoading],
              ] as const
            ).map(([name, preview, loading]) => (
              <li
                key={name}
                className={
                  preview?.valid
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-slate-600 dark:text-slate-400"
                }
              >
                {loading
                  ? `${name}: đang kiểm tra mã…`
                  : preview?.valid
                    ? `${name}: giảm ${preview.percentOff}%, còn ${formatVnd(preview.amountVnd)}`
                    : `${name}: ${preview?.message ?? "không áp dụng"}`}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ── Plan Comparison Grid ─────────────────────────────────── */}
      <section
        aria-label="So sánh các gói dịch vụ"
        className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 items-stretch"
      >
        <PlanCard
          planType="FREE"
          effectivePlan={effectivePlan}
          isAuthenticated={!!user}
        />

        <PlanCard
          planType="PLUS"
          effectivePlan={effectivePlan}
          purchasablePlusVersion={purchasablePlusVersion}
          onSelectPlus={handleInitiatePlusPurchase}
          purchasableProVersion={purchasableProVersion}
          isPurchasing={purchaseMutation.isPending}
          highlighted={highlightPlus}
          isAuthenticated={!!user}
          isLoadingCatalog={isLoadingCatalog}
          isCatalogError={isCatalogError}
          renewalPreview={hasPaidPlan ? plusRenewal : null}
          promo={promoFor(plusPromo)}
        />

        <PlanCard
          planType="PRO"
          effectivePlan={effectivePlan}
          purchasableProVersion={purchasableProVersion}
          onSelectPro={handleInitiateProPurchase}
          isPurchasing={purchaseMutation.isPending}
          highlighted={highlightPro}
          isLoadingCatalog={isLoadingCatalog}
          isCatalogError={isCatalogError}
          isAuthenticated={!!user}
          renewalPreview={hasPaidPlan ? proRenewal : null}
          promo={promoFor(proPromo)}
        />
      </section>

      {/* ── Invite friends: both get 7 days ──────────────────────── */}
      {user && <ReferralCard />}

      {/* ── Feature Comparison Table (with Dropdown Toggle) ──────── */}
      <PlanComparisonTable />

      {/* ── Frequently Asked Questions (FAQ) ─────────────────────── */}
      <PlanFaqAccordion />

      {/* ── Payment Details Modal ────────────────────────────────── */}
      {activePurchaseId && (
        <PlanPaymentModal
          purchaseId={activePurchaseId}
          onClose={handleClosePaymentModal}
          onReplaceSuccess={(replacement) => setActivePurchaseId(replacement.id)}
          onCreateNew={handleCreateNewFromModal}
        />
      )}
    </div>
  );
}

export default function PlansPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col justify-center items-center h-96 gap-3">
          <Loader2 className="animate-spin text-amber-500" size={40} />
          <span className="text-xs font-bold text-slate-500">Đang tải thông tin gói...</span>
        </div>
      }
    >
      <PlansPageContent />
    </Suspense>
  );
}
