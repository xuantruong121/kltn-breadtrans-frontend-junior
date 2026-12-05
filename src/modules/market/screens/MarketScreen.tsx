"use client";

import React, { useState, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShoppingBag,
  PackageCheck,
  Backpack,
  Search,
  AlertCircle,
  Clock,
  CheckCircle2,
  X,
  RefreshCw,
  Trophy,
} from "lucide-react";
import { BreadCoinIcon } from "@/components/ui/BreadCoinIcon";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";

import axiosClient from "@/lib/api/axiosClient";
import { useAuthStore } from "@/stores/authStore";
import { useGamificationStore } from "@/stores/gamificationStore";
import { useCosmetics } from "@/lib/avatar/useCosmetics";
import { MarketProduct, MarketOrder, MarketInventoryResponse, MarketBalanceResponse } from "../types";
import { MarketItemCard } from "../components/MarketItemCard";
import { AuthGateModal } from "@/components/auth/AuthGateModal";
import { MarketExchangeConfirmModal } from "../components/MarketExchangeConfirmModal";
import { ShippingCompletionModal } from "../components/ShippingCompletionModal";
import { userService, UserShippingProfile } from "@/lib/api/services/user.service";
import { validateMarketExchange, buildMarketOrderPayload } from "../marketExchangeLogic";
import { getApiErrorMessage } from "@/lib/utils/apiError";
import {
  resolveAvatarFrame,
  resolveUserBadge,
} from "@/lib/avatar/avatarCustomizationLogic";

const CATEGORIES = [
  { id: "ALL", label: "Tất cả" },
  { id: "BOOST", label: "Vật phẩm bảo vệ" },
  { id: "BADGE", label: "Huy hiệu" },
  { id: "AVATAR_FRAME", label: "Khung avatar" },
  { id: "PHYSICAL", label: "Quà hiện vật" },
];

export const MarketScreen: React.FC = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const isGuest = !user || user.role !== "STUDENT";

  const [activeTab, setActiveTab] = useState<"shop" | "orders">("shop");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authGateOpen, setAuthGateOpen] = useState(false);
  const [pendingItemName, setPendingItemName] = useState<string>("vật phẩm này");
  const [productToExchange, setProductToExchange] = useState<MarketProduct | null>(null);
  const [exchangeError, setExchangeError] = useState<string | null>(null);
  // One stable operation id per checkout attempt — reused across retries of
  // THE SAME confirm dialog (network error, click again) so the backend's
  // idempotency guard can actually dedupe them, but regenerated whenever a
  // genuinely new exchange starts so a later, separate purchase is never
  // silently treated as "already applied".
  const exchangeIdempotencyKeyRef = useRef<{
    productKey: string;
    key: string;
  } | null>(null);
  const getExchangeIdempotencyKey = (product: MarketProduct) => {
    const productKey = String(product.slug || product.id);
    if (exchangeIdempotencyKeyRef.current?.productKey !== productKey) {
      exchangeIdempotencyKeyRef.current = {
        productKey,
        key: crypto.randomUUID(),
      };
    }
    return exchangeIdempotencyKeyRef.current.key;
  };
  const triggerButtonRef = useRef<HTMLElement | null>(null);

  const {
    unlockItem,
  } = useGamificationStore();
  const { equippedAvatarFrame, equippedBadge, equipAvatarFrame, equipBadge } = useCosmetics();

  // 1. Products query (Public / Guest Allowed)
  const {
    data: products = [],
    isLoading: isProductsLoading,
    isError: isProductsError,
    refetch: refetchProducts,
  } = useQuery<MarketProduct[]>({
    queryKey: ["market-products"],
    queryFn: async () => {
      const res: any = await axiosClient.get("/market/products");
      return Array.isArray(res) ? res : res?.data || [];
    },
    staleTime: 300_000,
  });

  // 2. Student balance query
  const { data: balanceData } = useQuery<MarketBalanceResponse>({
    queryKey: ["market-balance"],
    queryFn: () => axiosClient.get("/market/currency/balance"),
    enabled: !isGuest,
    staleTime: 60_000,
  });

  // 3. Student inventory query
  const { data: inventory } = useQuery<MarketInventoryResponse>({
    queryKey: ["market-inventory"],
    queryFn: () => axiosClient.get("/market/inventory"),
    enabled: !isGuest,
    staleTime: 60_000,
  });

  // 4. Student orders query
  const {
    data: myOrders = [],
    isLoading: isOrdersLoading,
  } = useQuery<MarketOrder[]>({
    queryKey: ["my-market-orders"],
    queryFn: async () => {
      const res: any = await axiosClient.get("/market/orders/my");
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: !isGuest && activeTab === "orders",
    staleTime: 30_000,
  });

  // 5. Student shipping profile query
  const { data: shippingProfile } = useQuery<UserShippingProfile>({
    queryKey: ["shippingProfile"],
    queryFn: () => userService.getShippingProfile(),
    enabled: !isGuest,
    staleTime: 60_000,
  });

  const [isShippingModalOpen, setIsShippingModalOpen] = useState(false);
  const [pendingPhysicalProduct, setPendingPhysicalProduct] = useState<MarketProduct | null>(null);

  // Filter products by category and search
  const filteredProducts = useMemo(() => {
    return products.filter((item) => {
      if (item.isActive === false) return false;
      const matchesCategory =
        selectedCategory === "ALL" ||
        item.category?.toUpperCase() === selectedCategory.toUpperCase();
      const matchesSearch =
        !searchQuery.trim() ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.description && item.description.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesCategory && matchesSearch;
    });
  }, [products, selectedCategory, searchQuery]);

  const isItemUnlocked = (product: MarketProduct) => {
    if (inventory?.ownedProductIds?.includes(product.id)) return true;
    if (inventory?.ownedSlugs?.includes(product.slug)) return true;
    if (inventory?.ownedItemNames?.some((n) => n.toLowerCase() === product.name.toLowerCase())) return true;
    return false;
  };

  const handleEquipToggle = (product: MarketProduct) => {
    const slugOrId = product.slug || String(product.id);
    if (product.category === "AVATAR_FRAME") {
      const isAlreadyEquipped =
        resolveAvatarFrame(equippedAvatarFrame)?.key === (product.slug || String(product.id)) ||
        equippedAvatarFrame === slugOrId ||
        equippedAvatarFrame === String(product.id);

      if (isAlreadyEquipped) {
        void equipAvatarFrame(null).then((ok) => ok && toast.success("Đã tháo khung avatar"));
      } else {
        void equipAvatarFrame(slugOrId).then((ok) => ok && toast.success(`Đã trang bị khung "${product.name}"`));
      }
    } else if (product.category === "BADGE") {
      const isAlreadyEquipped =
        resolveUserBadge(equippedBadge)?.key === (product.slug || String(product.id)) ||
        equippedBadge === slugOrId ||
        equippedBadge === String(product.id);

      if (isAlreadyEquipped) {
        void equipBadge(null).then((ok) => ok && toast.success("Đã tháo huy hiệu"));
      } else {
        void equipBadge(slugOrId).then((ok) => ok && toast.success(`Đã trang bị huy hiệu "${product.name}"`));
      }
    }
  };

  const handleRedeem = (product: MarketProduct) => {
    const currentBalance = balanceData?.totalBanh || 0;
    const validation = validateMarketExchange({
      isGuest,
      currentBalance,
      product,
    });

    if (!validation.canOpenModal) {
      if (validation.reason === "GUEST") {
        setPendingItemName(product.name);
        setAuthGateOpen(true);
        return;
      }
      toast.error(validation.message);
      return;
    }

    if (typeof document !== "undefined") {
      triggerButtonRef.current = document.activeElement as HTMLElement | null;
    }

    const isPhysical =
      product.fulfillmentType === "PHYSICAL" ||
      Boolean(product.requiresShippingAddress) ||
      product.category === "PHYSICAL";

    if (isPhysical && !shippingProfile?.shippingProfileComplete) {
      setPendingPhysicalProduct(product);
      setIsShippingModalOpen(true);
      return;
    }

    setExchangeError(null);
    setProductToExchange(product);
  };

  const handleShippingComplete = () => {
    setIsShippingModalOpen(false);
    if (pendingPhysicalProduct) {
      setProductToExchange(pendingPhysicalProduct);
      setPendingPhysicalProduct(null);
    }
  };

  const handleEditShipping = () => {
    if (productToExchange) {
      setPendingPhysicalProduct(productToExchange);
      setProductToExchange(null);
      setIsShippingModalOpen(true);
    }
  };

  const handleCancelExchange = () => {
    if (isSubmitting) return;
    exchangeIdempotencyKeyRef.current = null;
    setProductToExchange(null);
    setExchangeError(null);
    triggerButtonRef.current?.focus();
  };

  const handleConfirmExchange = async () => {
    if (!productToExchange || isSubmitting) return;

    setIsSubmitting(true);
    setExchangeError(null);

    try {
      await axiosClient.post(
        "/market/orders",
        buildMarketOrderPayload(productToExchange),
        {
          headers: {
            "Idempotency-Key": getExchangeIdempotencyKey(productToExchange),
          },
        },
      );

      // Success — the next exchange (even of the same product, another day)
      // must get a fresh operation id, not reuse this one.
      exchangeIdempotencyKeyRef.current = null;
      unlockItem(productToExchange.slug || String(productToExchange.id));

      const isPhysical =
        productToExchange.fulfillmentType === "PHYSICAL" ||
        Boolean(productToExchange.requiresShippingAddress) ||
        productToExchange.category === "PHYSICAL";

      if (isPhysical) {
        toast.success(
          `Đổi "${productToExchange.name}" thành công! BreadTrans sẽ xử lý việc gửi quà vật lý theo thông tin bạn đã xác nhận.`,
          { duration: 5000 }
        );
      } else {
        toast.success(`Đổi "${productToExchange.name}" thành công!`);
      }

      queryClient.invalidateQueries({ queryKey: ["my-market-orders"] });
      queryClient.invalidateQueries({ queryKey: ["market-balance"] });
      queryClient.invalidateQueries({ queryKey: ["market-inventory"] });
      queryClient.invalidateQueries({ queryKey: ["market-products"] });
      const currentUserId = useAuthStore.getState().user?.id;
      queryClient.invalidateQueries({ queryKey: ["user-stats", currentUserId] });

      setProductToExchange(null);
      triggerButtonRef.current?.focus();
    } catch (err: any) {
      const errCode = err?.response?.data?.code;
      if (errCode === "SHIPPING_PROFILE_REQUIRED") {
        setPendingPhysicalProduct(productToExchange);
        setProductToExchange(null);
        setIsShippingModalOpen(true);
        toast.error(
          "Vui lòng hoàn thiện thông tin nhận quà trước khi đổi quà vật lý.",
          { duration: 4000 }
        );
        return;
      }
      const friendlyMsg = getApiErrorMessage(err, "Có lỗi xảy ra khi đổi quà!");
      setExchangeError(friendlyMsg);
      toast.error(friendlyMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* PAGE TITLE */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5 max-w-xl">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Cửa hàng Bánh Mì
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Luyện bốn kỹ năng, làm nhiệm vụ và thi đấu từ vựng để nhận Bánh Mì, rồi đổi lấy vật phẩm hỗ trợ học tập hoặc quà gửi tận nhà.
          </p>
        </div>

        {/* User Balance or Guest Prompt */}
        {!isGuest ? (
          <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 px-4 py-3 shrink-0">
            <span className="text-xs text-slate-600 dark:text-slate-400">Số dư Bánh Mì</span>
            <p className="flex items-center gap-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-100 leading-tight">
              {(balanceData?.totalBanh || 0).toLocaleString("vi-VN")}
              <BreadCoinIcon size={18} className="text-amber-600 dark:text-amber-400" aria-hidden="true" />
            </p>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 px-4 py-3 shrink-0">
            <div>
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">Bạn đang duyệt ở chế độ khách</span>
              <p className="text-xs text-slate-600 dark:text-slate-400">Đăng nhập để tích lũy Bánh Mì và nhận quà.</p>
            </div>
            <Link
              href="/login?redirect=/market"
              className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 active:scale-[0.97] transition shadow-sm shadow-blue-500/25 shrink-0"
            >
              Đăng nhập ngay
            </Link>
          </div>
        )}
      </div>

      {/* TOP NAVIGATION TABS & QUICK LINKS */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        {/* Main Tabs */}
        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab("shop")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === "shop"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800/60"
            }`}
          >
            <ShoppingBag size={15} />
            <span>Vật phẩm ({products.length})</span>
          </button>

          {!isGuest && (
            <button
              type="button"
              onClick={() => setActiveTab("orders")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                activeTab === "orders"
                  ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800/60"
              }`}
            >
              <PackageCheck size={15} />
              <span>Đơn đổi quà {myOrders.length > 0 && `(${myOrders.length})`}</span>
            </button>
          )}
        </div>

        {/* Shortcuts */}
        <div className="flex items-center gap-2">
          {!isGuest && (
            <Link
              href="/hub?tab=account-inventory"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 shadow-2xs hover:bg-amber-50 hover:text-amber-800 hover:border-amber-300 dark:hover:bg-slate-800/80 dark:hover:text-amber-400 transition-colors"
            >
              <Backpack size={15} className="text-amber-600 dark:text-amber-400" />
              <span>Kho đồ của tôi</span>
            </Link>
          )}
          <Link
            href="/ranking"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 shadow-2xs hover:bg-amber-50 hover:text-amber-800 hover:border-amber-300 dark:hover:bg-slate-800/80 dark:hover:text-amber-400 transition-colors"
          >
            <Trophy size={15} className="text-amber-600 dark:text-amber-400" />
            <span>Bảng xếp hạng</span>
          </Link>
        </div>
      </div>

      {/* TAB CONTENT: SHOP */}
      {activeTab === "shop" && (
        <div className="space-y-6">
          {/* Filters & Search Toolbar */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Category Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    selectedCategory === cat.id
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs"
                      : "bg-white text-slate-600 border border-slate-200 hover:border-slate-300 hover:text-slate-900 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="relative w-full md:w-64">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm vật phẩm..."
                className="w-full rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 py-2 pl-9 pr-8 text-xs font-medium text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-600 hover:text-slate-600 dark:hover:text-slate-200 dark:text-slate-400"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Products Grid / States */}
          {isProductsLoading ? (
            /* Loading Skeletons */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[...Array(6)].map((_, i) => (
                <div
                  key={i}
                  className="animate-pulse rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-5 space-y-4"
                >
                  <div className="flex justify-between">
                    <div className="h-4 w-16 bg-slate-100 dark:bg-slate-800 rounded" />
                    <div className="h-4 w-20 bg-slate-100 dark:bg-slate-800 rounded" />
                  </div>
                  <div className="h-28 w-full bg-slate-100 dark:bg-slate-800 rounded-xl" />
                  <div className="h-5 w-3/4 bg-slate-100 dark:bg-slate-800 rounded" />
                  <div className="h-4 w-full bg-slate-100 dark:bg-slate-800 rounded" />
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                    <div className="h-6 w-16 bg-slate-100 dark:bg-slate-800 rounded" />
                    <div className="h-8 w-24 bg-slate-100 dark:bg-slate-800 rounded-xl" />
                  </div>
                </div>
              ))}
            </div>
          ) : isProductsError ? (
            /* Error State */
            <div className="rounded-lg border border-rose-200 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/40 p-8 text-center space-y-3">
              <AlertCircle size={32} className="mx-auto text-rose-500" />
              <h3 className="text-base font-bold text-rose-900 dark:text-rose-200">Không thể tải danh sách vật phẩm</h3>
              <p className="text-xs text-rose-700 dark:text-rose-300 max-w-sm mx-auto">
                Đã xảy ra lỗi khi kết nối với máy chủ cửa hàng. Vui lòng thử lại sau.
              </p>
              <button
                type="button"
                onClick={() => refetchProducts()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 transition-colors cursor-pointer"
              >
                <RefreshCw size={14} /> Thử lại
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            /* Empty State */
            <div className="rounded-lg border border-dashed border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-12 text-center space-y-3">
              <ShoppingBag size={36} className="mx-auto text-slate-300 dark:text-slate-400" />
              <h3 className="text-base font-bold text-slate-700 dark:text-slate-200">Không tìm thấy vật phẩm</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {searchQuery
                  ? `Không có kết quả nào khớp với từ khóa "${searchQuery}". Hãy thử tìm kiếm bằng từ khác.`
                  : "Hiện chưa có vật phẩm nào trong danh mục này."}
              </p>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Xóa bộ lọc tìm kiếm
                </button>
              )}
            </div>
          ) : (
            /* Real Products Grid */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredProducts.map((product) => {
                const unlocked = isItemUnlocked(product);
                const isEquipped =
                  (product.category === "AVATAR_FRAME" &&
                    (resolveAvatarFrame(equippedAvatarFrame)?.key === (product.slug || String(product.id)) ||
                      equippedAvatarFrame === product.slug ||
                      equippedAvatarFrame === String(product.id))) ||
                  (product.category === "BADGE" &&
                    (resolveUserBadge(equippedBadge)?.key === (product.slug || String(product.id)) ||
                      equippedBadge === product.slug ||
                      equippedBadge === String(product.id)));

                return (
                  <MarketItemCard
                    key={product.id}
                    product={product}
                    isUnlocked={unlocked}
                    isEquipped={isEquipped}
                    canAfford={(balanceData?.totalBanh || 0) >= product.price && !isSubmitting}
                    isGuest={isGuest}
                    onRedeem={handleRedeem}
                    onEquipToggle={handleEquipToggle}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: ORDERS */}
      {!isGuest && activeTab === "orders" && (
        <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-6 space-y-5">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Lịch sử đổi quà của bạn</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Theo dõi trạng thái các phần quà hiện vật và voucher từ quản trị viên.
            </p>
          </div>

          {isOrdersLoading ? (
            <div className="py-12 text-center text-xs font-semibold text-slate-600 dark:text-slate-400">
              Đang tải danh sách đơn đổi quà...
            </div>
          ) : myOrders.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <PackageCheck size={36} className="mx-auto text-slate-300 dark:text-slate-400" />
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300">Bạn chưa có đơn đổi quà nào</p>
              <p className="text-xs text-slate-500">Hãy tích lũy Bánh Mì để nhận những phần quà ý nghĩa nhé.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {myOrders.map((order) => {
                const isPending = order.status?.toUpperCase() === "PENDING";
                const isApproved = order.status?.toUpperCase() === "APPROVED";
                const isRejected = order.status?.toUpperCase() === "REJECTED";
                const isRefunded = order.status?.toUpperCase() === "REFUNDED";

                const itemsText = Array.isArray(order.items)
                  ? order.items.map((i) => `${i.name || i.slug || "Vật phẩm"} (x${i.quantity || 1})`).join(", ")
                  : "Quà tặng";

                return (
                  <div
                    key={order.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50 p-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-400">#{order.id}</span>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{itemsText}</h4>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Thời gian: {new Date(order.createdAt).toLocaleString("vi-VN")}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4">
                      <div className="text-left sm:text-right">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-600 block dark:text-slate-400">
                          Chi phí
                        </span>
                        <span className="text-sm font-bold text-amber-900 dark:text-amber-400">
                          {order.totalBanh.toLocaleString("vi-VN")} Bánh Mì
                        </span>
                      </div>

                      <div>
                        {isPending && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800/60 dark:bg-amber-950/40 px-2.5 py-1 text-xs font-bold text-amber-800 dark:text-amber-300">
                            <Clock size={13} className="animate-spin" /> Đang chờ duyệt
                          </span>
                        )}
                        {isApproved && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-800/60 dark:bg-emerald-950/40 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 size={13} /> Đã phê duyệt
                          </span>
                        )}
                        {(isRejected || isRefunded) && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-800/60 dark:bg-rose-950/40 px-2.5 py-1 text-xs font-bold text-rose-800 dark:text-rose-300">
                            <AlertCircle size={13} /> Từ chối (Đã hoàn bánh)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Guest AuthGateModal */}
      <AuthGateModal
        isOpen={authGateOpen}
        onClose={() => setAuthGateOpen(false)}
        targetLabel={pendingItemName}
        targetRoute="/market"
        onOpenLogin={() => router.push("/login?redirect=/market")}
        onOpenRegister={() => router.push("/register?redirect=/market")}
      />

      {/* Shipping Completion Modal for Physical Rewards */}
      <ShippingCompletionModal
        isOpen={isShippingModalOpen}
        onClose={() => {
          setIsShippingModalOpen(false);
          setPendingPhysicalProduct(null);
        }}
        onSuccess={handleShippingComplete}
      />

      {/* Market Exchange Confirmation Modal */}
      <MarketExchangeConfirmModal
        isOpen={Boolean(productToExchange)}
        product={productToExchange}
        currentBalance={balanceData?.totalBanh || 0}
        isPending={isSubmitting}
        errorMessage={exchangeError}
        shippingProfile={shippingProfile}
        onEditShipping={handleEditShipping}
        onConfirm={handleConfirmExchange}
        onCancel={handleCancelExchange}
      />
    </div>
  );
};

export default MarketScreen;
