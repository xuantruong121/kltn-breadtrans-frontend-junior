"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { planService } from "@/lib/api/services/plan.service";
import {
  PLAN_QUERY_KEYS,
  isPayosIntentPaid,
  openPayosIntentIds,
  type PlanPurchase,
} from "./planLogic";

/**
 * A learner who paid and closed the payment page before the webhook arrived
 * finds the plan here: once per open order and page visit, ask the server to
 * check it with PayOS. A paid order is confirmed by that call; the plan and
 * the purchase list refresh and the learner is told.
 */
export function useSyncOpenPayosPayments(
  purchases: PlanPurchase[] | undefined,
): void {
  const queryClient = useQueryClient();
  const asked = useRef(new Set<number>());

  useEffect(() => {
    const ids = openPayosIntentIds(purchases).filter(
      (id) => !asked.current.has(id),
    );
    if (ids.length === 0) return;
    ids.forEach((id) => asked.current.add(id));
    void Promise.allSettled(
      ids.map((id) => planService.syncPayosPayment(id)),
    ).then((results) => {
      const paid = results.some(
        (r) => r.status === "fulfilled" && isPayosIntentPaid(r.value),
      );
      if (!paid) return;
      toast.success("Thanh toán đã được ghi nhận, gói của bạn đã được kích hoạt.", {
        id: "payos-paid-on-return",
      });
      queryClient.invalidateQueries({ queryKey: PLAN_QUERY_KEYS.effectivePlan });
      queryClient.invalidateQueries({ queryKey: PLAN_QUERY_KEYS.myPurchases });
    });
  }, [purchases, queryClient]);
}
