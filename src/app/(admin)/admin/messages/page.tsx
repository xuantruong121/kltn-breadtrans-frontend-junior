"use client";

import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import {
  ArrowLeft,
  Loader2,
  MessageSquare,
  Search,
  Send,
  Shield,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  supportService,
  type SupportMessageItem,
  type SupportPaginatedMessages,
} from "@/lib/api/services/support.service";
import { ChatMessageContent } from "@/components/chat/ChatMessageContent";
import {
  formatMessageTimestamp,
  formatMessageFullTooltip,
  isSameCalendarDay,
  formatDateDivider,
  formatListPreviewTime,
} from "@/lib/chat/chatDateUtils";

function Avatar({
  name,
  src,
  size = "md",
}: {
  name: string;
  src?: string | null;
  size?: "sm" | "md";
}) {
  const dimensions = size === "sm" ? "size-8 text-xs" : "size-9 text-sm";
  return (
    <span
      className={`${dimensions} grid shrink-0 place-items-center overflow-hidden rounded-full bg-slate-100 font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300`}
    >
      {src ? (
        <img
          src={src}
          alt=""
          className="size-full object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}

function AdminMessagesContent() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(
    Number(searchParams.get("conversation")) || null,
  );
  const [draft, setDraft] = useState("");

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const prevSelectedIdRef = useRef<number | null>(null);
  const isNearBottomRef = useRef<boolean>(true);
  // Scroll position taken just before older messages are added on top, so the
  // message the admin was reading stays where it is.
  const olderAnchorRef = useRef<{ height: number; top: number } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      250,
    );
    return () => window.clearTimeout(timer);
  }, [search]);

  // 60 conversations a page, more on request. Every loaded page is refreshed
  // together every 4 seconds, so the unread counts further down stay current.
  const conversationsQuery = useInfiniteQuery({
    queryKey: ["admin-support", "conversations", filter, debouncedSearch],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      supportService.getAdminConversations(pageParam, 60, {
        search: debouncedSearch || undefined,
        unreadOnly: filter === "unread",
      }),
    getNextPageParam: (last) =>
      last.page < last.totalPages ? last.page + 1 : undefined,
    refetchInterval: 4000,
  });

  // A new message moves a conversation to the top, so two pages can overlap.
  const rows = useMemo(() => {
    const seen = new Set<number>();
    return (conversationsQuery.data?.pages ?? [])
      .flatMap((page) => page.data)
      .filter((item) => !seen.has(item.id) && seen.add(item.id));
  }, [conversationsQuery.data]);

  const selectedConversation = useMemo(
    () => rows.find((item) => item.id === selectedId) ?? null,
    [rows, selectedId],
  );

  const learnerResultsQuery = useQuery({
    queryKey: ["admin-support", "learners", debouncedSearch],
    queryFn: () => supportService.searchLearners(debouncedSearch),
    enabled: debouncedSearch.length >= 2,
  });

  // The first page is the newest 50 messages; each next page is the 50 before
  // the oldest one loaded. A refresh re-derives every page's cursor from the
  // page above it, so new messages never leave a gap between pages.
  const messagesQuery = useInfiniteQuery<
    SupportPaginatedMessages,
    Error,
    InfiniteData<SupportPaginatedMessages, number | undefined>,
    readonly unknown[],
    number | undefined
  >({
    queryKey: ["admin-support", "messages", selectedId],
    initialPageParam: undefined,
    queryFn: ({ pageParam }) =>
      supportService.getAdminMessages(selectedId!, 1, 50, pageParam),
    getNextPageParam: (last) =>
      last.hasMore && last.data.length > 0 ? Number(last.data[0].id) : undefined,
    enabled: !!selectedId,
    refetchInterval: 4000,
  });

  const messages = useMemo(() => {
    const seen = new Set<string | number>();
    return [...(messagesQuery.data?.pages ?? [])]
      .reverse()
      .flatMap((page) => page.data)
      .filter((message) => !seen.has(message.id) && seen.add(message.id));
  }, [messagesQuery.data]);

  const loadOlderMessages = () => {
    const el = messagesContainerRef.current;
    if (el) olderAnchorRef.current = { height: el.scrollHeight, top: el.scrollTop };
    void messagesQuery.fetchNextPage();
  };

  // Older messages were added on top: put the viewport back on what it showed.
  useLayoutEffect(() => {
    const el = messagesContainerRef.current;
    const anchor = olderAnchorRef.current;
    if (!el || !anchor || messagesQuery.isFetchingNextPage) return;
    el.scrollTop = el.scrollHeight - anchor.height + anchor.top;
    olderAnchorRef.current = null;
  }, [messages, messagesQuery.isFetchingNextPage]);

  const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  };

  const handleMessagesScroll = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const threshold = 120;
    isNearBottomRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;
  };

  useEffect(() => {
    if (messagesQuery.data) {
      queryClient.invalidateQueries({
        queryKey: ["admin-support", "conversations"],
      });
      queryClient.invalidateQueries({
        queryKey: ["admin-support", "unread-count"],
      });

      const isInitialOrChanged = prevSelectedIdRef.current !== selectedId;
      if (isInitialOrChanged) {
        prevSelectedIdRef.current = selectedId;
        isNearBottomRef.current = true;
        setTimeout(() => scrollToBottom("auto"), 50);
      } else if (isNearBottomRef.current) {
        scrollToBottom("smooth");
      }
    }
  }, [messagesQuery.data, selectedId, queryClient]);

  const startConversationMutation = useMutation({
    mutationFn: (studentId: number) =>
      supportService.startAdminConversation(studentId),
    onSuccess: (conversation) => {
      setSelectedId(conversation.id);
      queryClient.invalidateQueries({
        queryKey: ["admin-support", "conversations"],
      });
    },
    onError: () => toast.error("Không thể mở cuộc trò chuyện với học viên."),
  });

  const sendMutation = useMutation({
    mutationFn: ({
      conversationId,
      content,
    }: {
      conversationId: number;
      content: string;
    }) =>
      supportService.sendAdminMessage(
        conversationId,
        content,
        `admin-${Date.now()}`,
      ),
    onSuccess: () => {
      setDraft("");
      queryClient.invalidateQueries({ queryKey: ["admin-support"] });
      isNearBottomRef.current = true;
      setTimeout(() => scrollToBottom("smooth"), 60);
    },
    onError: () =>
      toast.error("Gửi tin nhắn thất bại. Nội dung vẫn được giữ lại."),
  });

  const modeMutation = useMutation({
    mutationFn: ({ conversationId, mode }: { conversationId: number; mode: "AI" | "HUMAN" }) =>
      supportService.toggleAdminMode(conversationId, mode),
    onSuccess: (_data, { mode }) => {
      queryClient.invalidateQueries({ queryKey: ["admin-support"] });
      toast.success(
        mode === "AI"
          ? "Trợ lý AI tiếp tục trả lời học viên này."
          : "Bạn đang trả lời học viên này; trợ lý AI tạm dừng.",
      );
    },
    onError: () => toast.error("Không đổi được chế độ trả lời. Vui lòng thử lại."),
  });

  const submit = () => {
    if (!selectedId || !draft.trim() || sendMutation.isPending) return;
    sendMutation.mutate({ conversationId: selectedId, content: draft.trim() });
  };

  return (
    <div className="mx-auto flex h-[calc(100dvh-5.5rem)] md:h-[calc(100dvh-5rem)] max-w-[1500px] flex-col gap-3 min-h-[500px] pb-1">
      {/* Header */}
      <header className="shrink-0 border-b border-slate-200 pb-3 dark:border-slate-800">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
          Tin nhắn
        </h1>
        <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          Trao đổi trực tiếp với học viên và xử lý các yêu cầu hỗ trợ.
        </p>
      </header>

      {/* Bounded Messaging Workspace */}
      <section className="flex-1 min-h-0 grid overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)]">
        {/* Left Column: Search & Conversations List */}
        <aside
          className={`flex min-h-0 h-full flex-col border-r border-slate-200 dark:border-slate-800 ${
            selectedId ? "max-lg:hidden" : ""
          }`}
        >
          {/* Search & Filter Header */}
          <div className="shrink-0 border-b border-slate-200 p-3 dark:border-slate-800 space-y-2.5">
            <label className="relative block">
              <span className="sr-only">Tìm học viên</span>
              <Search
                size={15}
                aria-hidden="true"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm học viên..."
                className="min-h-9 w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs sm:text-sm outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-blue-950"
              />
            </label>
            <div className="flex gap-1" role="tablist" aria-label="Lọc hội thoại">
              {([
                ["all", "Tất cả"],
                ["unread", "Chưa đọc"],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={filter === value}
                  onClick={() => setFilter(value)}
                  className={`min-h-7 rounded-md px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    filter === value
                      ? "bg-slate-900 text-white dark:bg-blue-600"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Student Search Direct Matches */}
          {debouncedSearch.length >= 2 && learnerResultsQuery.data?.data?.length ? (
            <div className="shrink-0 max-h-48 overflow-y-auto border-b border-slate-200 p-2 dark:border-slate-800">
              <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Học viên
              </p>
              {learnerResultsQuery.data.data.map((learner) => (
                <button
                  key={learner.id}
                  type="button"
                  onClick={() =>
                    learner.conversationId
                      ? setSelectedId(learner.conversationId)
                      : startConversationMutation.mutate(learner.id)
                  }
                  className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Avatar name={learner.name} src={learner.avatar} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-slate-900 dark:text-white">
                      {learner.name}
                    </span>
                    <span className="block truncate text-xs text-slate-600 dark:text-slate-400">
                      {learner.email}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          {/* Scrollable Conversation List */}
          <div className="min-h-0 flex-1 overflow-y-auto p-2 space-y-1">
            {conversationsQuery.isLoading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="animate-spin text-slate-500" size={22} />
              </div>
            ) : rows.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs sm:text-sm text-slate-500">
                Chưa có cuộc trò chuyện phù hợp.
              </p>
            ) : (
              rows.map((conversation) => (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => setSelectedId(conversation.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    selectedId === conversation.id
                      ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  <Avatar
                    name={conversation.studentName}
                    src={conversation.studentAvatar}
                    size="md"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate text-sm ${
                          conversation.unreadCount
                            ? "font-bold text-slate-950 dark:text-white"
                            : "font-semibold text-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {conversation.studentName}
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${
                            conversation.mode === "AI"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                              : "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300"
                          }`}
                        >
                          {conversation.mode === "AI" ? "AI trả lời" : "Quản trị viên"}
                        </span>
                        {formatListPreviewTime(conversation.lastMessageTime)}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-slate-600 dark:text-slate-400">
                        {conversation.lastMessage?.content || "Chưa có tin nhắn"}
                      </span>
                      {conversation.unreadCount > 0 && (
                        <span
                          className="grid size-5 shrink-0 place-items-center rounded-full bg-blue-600 text-[10px] font-bold text-white"
                          aria-label={`${conversation.unreadCount} tin nhắn chưa đọc`}
                        >
                          {conversation.unreadCount > 99
                            ? "99+"
                            : conversation.unreadCount}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              ))
            )}
            {conversationsQuery.hasNextPage && (
              <button
                type="button"
                disabled={conversationsQuery.isFetchingNextPage}
                onClick={() => void conversationsQuery.fetchNextPage()}
                className="flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-wait dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                {conversationsQuery.isFetchingNextPage && (
                  <Loader2 className="animate-spin" size={14} />
                )}
                Xem thêm cuộc trò chuyện
              </button>
            )}
          </div>
        </aside>

        {/* Right Column: Chat Workspace */}
        <div
          className={`min-h-0 h-full flex-col ${
            selectedId ? "flex" : "hidden lg:flex"
          }`}
        >
          {!selectedId ? (
            <div className="grid flex-1 place-items-center p-8 text-center">
              <div className="max-w-xs space-y-2">
                <MessageSquare
                  aria-hidden="true"
                  className="mx-auto text-slate-300 dark:text-slate-400"
                  size={32}
                />
                <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">
                  Chọn một cuộc trò chuyện
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Tìm học viên ở cột bên trái để bắt đầu hỗ trợ.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Conversation Header (Sticky/Shrink-0) */}
              <header className="shrink-0 flex min-h-14 items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5 bg-white dark:bg-slate-900 z-10 dark:border-slate-800">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="grid size-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer shrink-0 dark:text-slate-400"
                    aria-label="Quay lại danh sách tin nhắn"
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <Avatar
                    name={selectedConversation?.studentName || "H"}
                    src={selectedConversation?.studentAvatar}
                    size="md"
                  />
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-slate-950 dark:text-white">
                      {selectedConversation?.studentName || "Học viên"}
                    </h2>
                    <p className="truncate text-xs text-slate-600 dark:text-slate-400">
                      {selectedConversation?.studentEmail}
                    </p>
                  </div>
                </div>
                {selectedConversation && (
                  <div className="flex shrink-0 items-center gap-3">
                    {/* Who answers this learner: the tutor or an admin. Sending a reply also takes over. */}
                    <div
                      role="group"
                      aria-label="Người trả lời học viên"
                      className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800"
                    >
                      {(
                        [
                          ["AI", "AI tự động trả lời"],
                          ["HUMAN", "Quản trị viên trả lời"],
                        ] as const
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={selectedConversation.mode === mode}
                          disabled={modeMutation.isPending || selectedConversation.mode === mode}
                          onClick={() => modeMutation.mutate({ conversationId: selectedConversation.id, mode })}
                          className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-default ${
                            selectedConversation.mode === mode
                              ? mode === "AI"
                                ? "bg-emerald-600 text-white"
                                : "bg-blue-600 text-white"
                              : "text-slate-700 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <Link
                      href="/admin/users"
                      className="hidden text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400 sm:inline"
                    >
                      Xem hồ sơ
                    </Link>
                  </div>
                )}
              </header>

              {/* Scrollable Message History Area */}
              <div
                ref={messagesContainerRef}
                onScroll={handleMessagesScroll}
                className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-slate-50/70 p-4 dark:bg-slate-950/40"
              >
                {messagesQuery.isLoading ? (
                  <div className="flex justify-center pt-8">
                    <Loader2 className="animate-spin text-slate-500" size={22} />
                  </div>
                ) : messages.length === 0 ? (
                  <p className="pt-8 text-center text-xs sm:text-sm text-slate-500">
                    Chưa có tin nhắn. Hãy gửi tin nhắn hỗ trợ học viên.
                  </p>
                ) : (
                  <>
                    {messagesQuery.hasNextPage && (
                      <div className="flex justify-center pb-2">
                        <button
                          type="button"
                          disabled={messagesQuery.isFetchingNextPage}
                          onClick={loadOlderMessages}
                          className="inline-flex min-h-8 items-center gap-2 rounded-full border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-wait dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {messagesQuery.isFetchingNextPage && (
                            <Loader2 className="animate-spin" size={13} />
                          )}
                          Xem tin cũ hơn
                        </button>
                      </div>
                    )}
                  {messages.map((message: SupportMessageItem, idx: number) => {
                    const isAdmin = message.senderRole === "ADMIN";
                    const isSystem = message.senderRole === "SYSTEM";
                    const isAi = message.senderRole === "AI";
                    const showDateDivider =
                      idx === 0 ||
                      !isSameCalendarDay(
                        messages[idx - 1].createdAt,
                        message.createdAt,
                      );

                    return (
                      <React.Fragment key={String(message.id)}>
                        {/* Inter-day Date Divider */}
                        {showDateDivider && (
                          <div className="flex items-center justify-center my-3.5 select-none">
                            <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
                            <span className="mx-3 px-3 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 border border-slate-300/60 dark:border-slate-700/80 shadow-2xs">
                              {formatDateDivider(message.createdAt)}
                            </span>
                            <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
                          </div>
                        )}

                        {/* System Message */}
                        {isSystem ? (
                          <div className="flex justify-center my-2">
                            <div className="max-w-md rounded-full bg-slate-100 dark:bg-slate-800/80 px-3.5 py-1 text-center text-xs text-slate-600 dark:text-slate-400 border border-slate-200/60 dark:border-slate-700/60">
                              <span>{message.content}</span>
                              <span className="ml-2 text-xs text-slate-600 dark:text-slate-400">
                                ({formatMessageTimestamp(message.createdAt)})
                              </span>
                            </div>
                          </div>
                        ) : isAdmin ? (
                          /* Admin Message (Right-aligned) */
                          <div className="flex justify-end items-end gap-2 my-2.5 group">
                            <div className="flex flex-col items-end max-w-[85%] sm:max-w-[75%] lg:max-w-[70%] xl:max-w-[640px]">
                              {/* Header Meta: Name, Role Badge, Full Timestamp */}
                              <div className="flex items-center gap-1.5 mb-1 px-1 text-xs">
                                <span
                                  className="text-xs font-medium text-slate-600 dark:text-slate-400"
                                  title={formatMessageFullTooltip(message.createdAt)}
                                >
                                  {formatMessageTimestamp(message.createdAt)}
                                </span>
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {message.senderName || "Quản trị viên"}
                                </span>
                                <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800">
                                  Admin
                                </span>
                              </div>

                              {/* Message Bubble with Markdown Content */}
                              <div className="w-full rounded-2xl rounded-br-xs px-4 py-3 text-sm leading-relaxed bg-slate-900 text-white shadow-2xs dark:bg-blue-600 dark:text-white">
                                <ChatMessageContent
                                  content={message.content}
                                  isInverse={true}
                                />
                              </div>
                            </div>

                            {/* Admin Avatar */}
                            <span
                              className="size-8 grid shrink-0 place-items-center rounded-full bg-slate-900 text-white dark:bg-blue-600 font-bold text-xs select-none shadow-2xs mb-0.5"
                              title="Quản trị viên"
                            >
                              <Shield size={14} />
                            </span>
                          </div>
                        ) : isAi ? (
                          /* AI Assistant Message (Left-aligned) */
                          <div className="flex justify-start items-end gap-2 my-2.5 group">
                            <span
                              className="size-8 grid shrink-0 place-items-center rounded-full bg-teal-700 text-white font-bold text-xs select-none shadow-2xs mb-0.5"
                              title="Trợ lý Bánh Mì"
                            >
                              <MessageSquare size={15} strokeWidth={1.75} aria-hidden="true" />
                            </span>

                            <div className="flex flex-col items-start max-w-[85%] sm:max-w-[75%] lg:max-w-[70%] xl:max-w-[640px]">
                              {/* Header Meta: Name, Role Badge, Full Timestamp */}
                              <div className="flex items-center gap-1.5 mb-1 px-1 text-xs">
                                <span className="font-semibold text-teal-900 dark:text-teal-200">
                                  Trợ lý AI
                                </span>
                                <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800">
                                  AI Hỗ trợ
                                </span>
                                <span
                                  className="text-xs font-medium text-slate-600 dark:text-slate-400"
                                  title={formatMessageFullTooltip(message.createdAt)}
                                >
                                  {formatMessageTimestamp(message.createdAt)}
                                </span>
                              </div>

                              {/* Message Bubble with Markdown Content */}
                              <div className="w-full rounded-2xl rounded-bl-xs px-4 py-3 text-sm leading-relaxed border border-teal-200/90 bg-teal-50/50 text-slate-800 shadow-2xs dark:border-teal-800/80 dark:bg-teal-950/30 dark:text-slate-100">
                                <ChatMessageContent
                                  content={message.content}
                                  isInverse={false}
                                />
                              </div>
                            </div>
                          </div>
                        ) : (
                          /* Student Message (Left-aligned) */
                          <div className="flex justify-start items-end gap-2 my-2.5 group">
                            <Avatar
                              name={
                                selectedConversation?.studentName ||
                                message.senderName ||
                                "H"
                              }
                              src={selectedConversation?.studentAvatar}
                              size="sm"
                            />

                            <div className="flex flex-col items-start max-w-[85%] sm:max-w-[75%] lg:max-w-[70%] xl:max-w-[640px]">
                              {/* Header Meta: Name, Role Badge, Full Timestamp */}
                              <div className="flex items-center gap-1.5 mb-1 px-1 text-xs">
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {selectedConversation?.studentName ||
                                    message.senderName ||
                                    "Học viên"}
                                </span>
                                <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
                                  Học viên
                                </span>
                                <span
                                  className="text-xs font-medium text-slate-600 dark:text-slate-400"
                                  title={formatMessageFullTooltip(message.createdAt)}
                                >
                                  {formatMessageTimestamp(message.createdAt)}
                                </span>
                              </div>

                              {/* Message Bubble with Markdown Content */}
                              <div className="w-full rounded-2xl rounded-bl-xs px-4 py-3 text-sm leading-relaxed border border-slate-200/90 bg-white text-slate-800 shadow-2xs dark:border-slate-700/80 dark:bg-slate-800 dark:text-slate-100">
                                <ChatMessageContent
                                  content={message.content}
                                  isInverse={false}
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                  </>
                )}
              </div>

              {/* Message Composer (Fixed/Shrink-0 at bottom) */}
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  submit();
                }}
                className="shrink-0 border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
              >
                <label className="sr-only" htmlFor="admin-message-draft">
                  Nhập tin nhắn
                </label>
                <div className="flex items-end gap-2">
                  <textarea
                    id="admin-message-draft"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        submit();
                      }
                    }}
                    maxLength={2000}
                    rows={2}
                    placeholder="Nhập tin nhắn phản hồi học viên... (Enter để gửi, Shift+Enter xuống dòng)"
                    className="min-h-11 flex-1 resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-blue-950"
                  />
                  <button
                    type="submit"
                    disabled={sendMutation.isPending}
                    className={`grid min-h-11 min-w-11 place-items-center rounded-lg bg-blue-600 text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed cursor-pointer ${!draft.trim() ? "invisible" : ""}`}
                    aria-label="Gửi tin nhắn"
                  >
                    {sendMutation.isPending ? (
                      <Loader2 size={17} className="animate-spin" />
                    ) : (
                      <Send size={17} />
                    )}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

export default function AdminMessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[400px] items-center justify-center">
          <Loader2 className="animate-spin text-slate-500" size={28} />
        </div>
      }
    >
      <AdminMessagesContent />
    </Suspense>
  );
}
