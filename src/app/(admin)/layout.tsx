"use client";

import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { BrandLogo } from "@/components/brand";
import {
  LayoutDashboard,
  Users,
  PenTool,
  LogOut,
  GraduationCap,
  ShoppingBag,
  Coins,
  BookOpen,
  Layers,
  BookText,
  Mic,
  Menu,
  X,
  CreditCard,
  Activity,
  Flag,
  ChevronDown,
  BookMarked,
  Settings,
  Headphones,
  Award,
  MessageSquare,
  Inbox,
  TrendingUp,
  TicketPercent,
  ListChecks,
  ScrollText,
  Tags,
} from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { useAuthSyncStore } from "@/stores/authSyncStore";
import axiosClient from "@/lib/api/axiosClient";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { TRANSLATION_REVIEW_KEYS } from "@/components/admin/TranslationReviewPanel";
import { translationReviewService } from "@/lib/api/services/translation-review.service";
import { useSyncExternalStore, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { supportService } from "@/lib/api/services/support.service";
import { ADMIN_NAV_GROUPS } from "@/lib/admin/adminNavConfig";

interface NavItem {
  id: string;
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  roles?: "ADMIN"[];
}

interface NavCategory {
  id: string;
  title: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  items: NavItem[];
}

const OVERVIEW_ITEM: NavItem = {
  id: "overview",
  href: "/admin",
  label: "Tổng quan",
  icon: LayoutDashboard,
};

const NAV_ICONS: Record<string, NavItem["icon"]> = {
  Activity,
  Award,
  BookMarked,
  BookOpen,
  BookText,
  Coins,
  CreditCard,
  Flag,
  GraduationCap,
  Headphones,
  Inbox,
  Layers,
  ListChecks,
  MessageSquare,
  Mic,
  PenTool,
  ScrollText,
  Settings,
  ShoppingBag,
  Tags,
  TicketPercent,
  TrendingUp,
  Users,
};

const navIcon = (name: string) => NAV_ICONS[name] ?? LayoutDashboard;

const NAV_GROUPS: NavCategory[] = ADMIN_NAV_GROUPS.map((group) => ({
  ...group,
  icon: navIcon(group.iconName),
  items: group.items.map((item) => ({
    ...item,
    icon: navIcon(item.iconName),
  })),
}));

const emptySubscribe = () => () => {};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, logout } = useAuthStore();
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  const { data: unreadMessages } = useQuery({
    queryKey: ["admin-support", "unread-count"],
    queryFn: supportService.getAdminUnreadCount,
    enabled: !!user && user.role === "ADMIN",
    refetchInterval: 15000,
  });
  const unreadMessageCount = unreadMessages?.count ?? 0;
  // "Duyệt câu dịch" lives in the Writing page (owner 2026-11-19): its count sits on "Viết".
  const { data: translationReview } = useQuery({
    queryKey: TRANSLATION_REVIEW_KEYS.summary,
    queryFn: translationReviewService.summary,
    enabled: !!user && user.role === "ADMIN",
    refetchInterval: 60000,
  });
  const pendingTranslations = translationReview?.total ?? 0;

  // User manual collapsed state; default is all open (!collapsedGroups[group.id])
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({});

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleLogout = async () => {
    // Ends the server session and clears the refresh cookie; a failed call
    // still signs this tab out.
    await axiosClient.post("/auth/logout").catch(() => undefined);
    queryClient.clear();
    logout();
    router.push("/");
  };

  const isReady = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  // Wait for the other open tabs to hand over a session before leaving.
  const authSettled = useAuthSyncStore((state) => state.settled);

  useEffect(() => {
    if (isReady && authSettled && (!user || user.role !== "ADMIN")) {
      router.push("/");
    }
  }, [isReady, authSettled, user, router]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setIsMobileNavOpen(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // A signed-in learner who types /admin must not see the admin menu while the
  // redirect above waits for the other tabs (authSettled): render nothing for any
  // role but ADMIN. The API refuses admin routes by role either way.
  if (!isReady || !user || user.role !== "ADMIN") return null;

  const isOverviewActive = pathname === "/admin";

  const sidebarNav = (
    <div className="flex flex-col h-full justify-between">
      <div className="flex flex-col flex-1 min-h-0">
        <div className="flex items-center justify-between border-b border-slate-200 p-6 shrink-0">
          <BrandLogo
            href="/admin"
            onClick={() => setIsMobileNavOpen(false)}
            variant="admin"
            size="md"
          />
          <button
            onClick={() => setIsMobileNavOpen(false)}
            className="cursor-pointer p-1 text-slate-600 hover:text-slate-900 lg:hidden dark:text-slate-400"
            aria-label="Đóng thanh điều hướng"
          >
            <X size={20} />
          </button>
        </div>

        <nav
          aria-label="Điều hướng quản trị"
          className="p-3 flex flex-col gap-1.5 overflow-y-auto flex-1 min-h-0"
        >
          {/* Standalone Tổng quan Link */}
          <Link
            href={OVERVIEW_ITEM.href}
            onClick={() => setIsMobileNavOpen(false)}
            title={OVERVIEW_ITEM.label}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
              isOverviewActive
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <OVERVIEW_ITEM.icon
              size={18}
              className={isOverviewActive ? "text-white" : "text-slate-600 dark:text-slate-400"}
            />
            <span className="leading-snug text-left break-words">
              {OVERVIEW_ITEM.label}
            </span>
          </Link>

          <div className="h-px bg-slate-200/80 my-1 mx-2 shrink-0" />

          {/* Categorized Dropdowns */}
          {NAV_GROUPS.map((group) => {
            const filteredItems = group.items.filter(
              (item) =>
                !item.roles ||
                (user && item.roles.includes(user.role as "ADMIN")),
            );
            if (filteredItems.length === 0) return null;

            const isGroupActive = filteredItems.some((item) =>
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href),
            );
            const isOpen = !collapsedGroups[group.id];

            return (
              <div key={group.id} className="flex flex-col">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  title={group.title}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer select-none ${
                    isGroupActive
                      ? "text-blue-700 bg-blue-50/70 hover:bg-blue-50"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                  aria-expanded={isOpen}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-1">
                    <group.icon
                      size={16}
                      className={
                        isGroupActive
                          ? "text-blue-600 shrink-0"
                          : "text-slate-600 shrink-0 dark:text-slate-400"
                      }
                    />
                    <span className="uppercase tracking-normal text-xs font-bold text-left leading-tight break-words flex-1">
                      {group.title}
                    </span>
                    {isGroupActive && (
                      <span className="size-1.5 rounded-full bg-blue-600 shrink-0" />
                    )}
                  </div>
                  <ChevronDown
                    size={14}
                    className={`text-slate-400 shrink-0 ml-1 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-blue-600" : ""
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      key={`content-${group.id}`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: "easeInOut" }}
                      className="overflow-hidden"
                    >
                      <div className="ml-3 pl-2.5 border-l-2 border-slate-200/80 space-y-1 pt-1 pb-1">
                        {filteredItems.map((item) => {
                          const isActive =
                            item.href === "/admin"
                              ? pathname === "/admin"
                              : pathname.startsWith(item.href);

                          return (
                            <Link
                              key={item.id}
                              href={item.href}
                              onClick={() => setIsMobileNavOpen(false)}
                              title={item.label}
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                isActive
                                  ? "bg-blue-600 text-white shadow-xs"
                                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                              }`}
                            >
                              <item.icon
                                size={15}
                                className={
                                  isActive
                                    ? "text-white shrink-0"
                                    : "text-slate-600 shrink-0 dark:text-slate-400"
                                }
                              />
                              <span className="leading-snug text-left break-words flex-1">
                                {item.label}
                              </span>
                              {item.id === "writing" && pendingTranslations > 0 && (
                                <span
                                  className="min-w-5 rounded-full bg-amber-100 px-1.5 py-0.5 text-center text-xs font-bold leading-none text-amber-800"
                                  role="status"
                                  aria-label={`${pendingTranslations > 99 ? "99+" : pendingTranslations} câu dịch chờ duyệt`}
                                >
                                  {pendingTranslations > 99 ? "99+" : pendingTranslations}
                                </span>
                              )}
                              {item.id === "messages" && unreadMessageCount > 0 && (
                                <span
                                  className="min-w-5 rounded-full bg-blue-600 px-1.5 py-0.5 text-center text-xs font-bold leading-none text-white"
                                  role="status"
                                  aria-label={`${unreadMessageCount > 99 ? "99+" : unreadMessageCount} tin nhắn chưa đọc`}
                                >
                                  {unreadMessageCount > 99 ? "99+" : unreadMessageCount}
                                </span>
                              )}
                            </Link>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </nav>
      </div>
      <div className="border-t border-slate-200 p-4 shrink-0">
        <div
          title={user?.email}
          className="mb-3 truncate px-2 text-xs font-bold text-slate-600 dark:text-slate-400"
        >
          {user?.email}
        </div>
        <button
          onClick={handleLogout}
          title="Đăng xuất khỏi hệ thống quản trị"
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-100 p-2.5 text-xs font-bold text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-600"
        >
          <LogOut size={16} /> Đăng xuất
        </button>
      </div>
    </div>
  );

  return (
    <div
      data-theme="light"
      className="light flex h-[100dvh] bg-slate-50 overflow-hidden text-slate-800"
    >
      <a
        href="#admin-main"
        className="sr-only z-[100] rounded-md bg-white px-4 py-3 text-sm font-bold text-slate-900 shadow-lg focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:outline-none focus:ring-2 focus:ring-blue-600"
      >
        Bỏ qua thanh điều hướng, đến nội dung chính
      </a>
      {/* Desktop Sidebar (lg+) */}
      <aside className="hidden w-64 lg:w-72 shrink-0 flex-col border-r border-slate-200 bg-white text-slate-700 lg:flex">
        {sidebarNav}
      </aside>

      {/* Mobile Drawer (< lg) */}
      <AnimatePresence>
        {isMobileNavOpen && (
          <div className="lg:hidden fixed inset-0 z-[60] flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileNavOpen(false)}
              className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 280 }}
              className="relative z-10 flex h-full w-72 sm:w-80 max-w-[85vw] flex-col justify-between bg-white text-slate-700 shadow-2xl"
            >
              {sidebarNav}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <main
        id="admin-main"
        tabIndex={-1}
        className="flex-1 min-w-0 flex flex-col overflow-hidden outline-none"
      >
        {/* Mobile Header Bar */}
        <header className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3 text-slate-900 lg:hidden">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMobileNavOpen(true)}
              aria-label="Mở thanh điều hướng"
              className="cursor-pointer rounded-xl bg-slate-100 p-1.5 text-slate-600 hover:text-slate-900"
            >
              <Menu size={22} />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900">
                BreadTrans CMS
              </span>
            </div>
          </div>
          <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-black uppercase text-junior-blue">
            Admin
          </span>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 min-w-0 overflow-y-auto">
          <div className="p-4 md:p-8 flex-1 min-w-0">{children}</div>
        </div>
      </main>
    </div>
  );
}
