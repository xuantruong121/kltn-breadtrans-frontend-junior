"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";
import { useAuthStore } from "@/stores/authStore";
import { useGamificationStore } from "@/stores/gamificationStore";
import { useChatAssistantStore } from "@/stores/chatAssistantStore";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { BreadCoinIcon } from "@/components/ui/BreadCoinIcon";
import { WALLET_QUERY_KEYS } from "@/modules/arena/arenaWallet";
import { currencyToastKind } from "./currencyToastLogic";
import { socketBaseUrl, SOCKET_TRANSPORTS } from "@/lib/realtime/socketUrl";
import { PLAN_UPDATE_QUERY_KEYS, PROGRESS_QUERY_KEYS } from "@/lib/realtime/progressRefresh";
import { refreshAccessToken } from "@/lib/auth/refreshSession";

/**
 * Connection and event logs, in development only (owner 2026-11-26): a built
 * app printed the socket id and event payloads (chat messages, Bánh Mì) to
 * every learner's console, where they end up in screenshots and shared logs.
 */
const devLog = (...args: unknown[]) => {
  if (process.env.NODE_ENV !== "production") console.log(...args);
};

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
}

const SocketContext = createContext<SocketContextType>({
  socket: null,
  isConnected: false,
});

export const useSocket = () => useContext(SocketContext);

export default function SocketProvider({ children }: { children: React.ReactNode }) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const { user, accessToken } = useAuthStore();
  // The socket follows the session, not each 15-minute token: a refreshed
  // token must not drop the connection (Song Đấu keeps a match on it).
  const hasToken = !!accessToken;
  const queryClient = useQueryClient();

  // A logout caused by an expired session must reach other open tabs too;
  // otherwise each tab keeps sending the same rejected token independently.
  useEffect(() => {
    const handleAuthStorageChange = (event: StorageEvent) => {
      if (event.key !== "auth-storage-junior") return;

      try {
        const persisted = event.newValue ? JSON.parse(event.newValue) : null;
        const nextState = persisted?.state;
        // Only the user is stored now: its removal is a sign-out elsewhere.
        if (nextState?.user) return;

        const current = useAuthStore.getState();
        if (!current.accessToken && !current.user) return;

        queryClient.clear();
        current.logout();
        window.dispatchEvent(new Event("breadtrans:logout"));
      } catch {
        // Ignore malformed storage events; the local interceptor still
        // invalidates a failed session safely.
      }
    };

    window.addEventListener("storage", handleAuthStorageChange);
    return () => window.removeEventListener("storage", handleAuthStorageChange);
  }, [queryClient]);

  useEffect(() => {
    if (!hasToken) {
      return;
    }

    // Kết nối tới Backend WebSocket kèm JWT token
    const socketInstance = io(socketBaseUrl(), {
      ...SOCKET_TRANSPORTS,
      // Read on every (re)connect, so a reconnect uses the latest token.
      auth: (cb) => cb({ token: useAuthStore.getState().accessToken }),
      autoConnect: true,
    });

    const handleAuthError = () => {
      // The server explicitly rejected this token. Stop Socket.IO's automatic
      // reconnect loop and let the normal auth flow require a fresh login.
      socketInstance.io.opts.reconnection = false;
      socketInstance.disconnect();

      // An expired token: renew it from the cookie and connect again; only a
      // refused renewal ends the session.
      refreshAccessToken(useAuthStore.getState().accessToken)
        .then(() => {
          socketInstance.io.opts.reconnection = true;
          socketInstance.connect();
        })
        .catch(() => {
          queryClient.clear();
          useAuthStore.getState().logout();
          window.dispatchEvent(new Event("breadtrans:logout"));
        });
    };

    socketInstance.on("auth:error", handleAuthError);

    socketInstance.on("connect", () => {
      setSocket(socketInstance);
      setIsConnected(true);
      devLog("[WebSocket] Connected to server successfully! ID:", socketInstance.id);

      // Join Room cá nhân ngay khi kết nối
      if (user?.id) {
        socketInstance.emit("joinUserRoom", {
          userId: user.id,
          role: user.role,
          name: user.profile?.fullName || user.email,
        });
      }
    });

    socketInstance.on("disconnect", () => {
      setIsConnected(false);
      devLog("[WebSocket] Disconnected from server!");
    });

    // 1. Lắng nghe sự kiện cộng/trừ Bánh Mì Real-time
    socketInstance.on("user:currency_updated", (data: any) => {
      devLog("[WebSocket] user:currency_updated received:", data);

      if (user?.id && data.userId === user.id) {
        // Cập nhật số dư tức thì trong Store
        if (data.newBalance !== undefined) {
          useGamificationStore.getState().setBreads(data.newBalance);
        } else if (data.amount) {
          useGamificationStore.getState().addBreads(data.amount);
        }

        // Mọi query đang hiện số dư Bánh Mì (header, thanh gamification, trang thú ảo).
        for (const queryKey of WALLET_QUERY_KEYS) {
          void queryClient.invalidateQueries({ queryKey: [...queryKey] });
        }

        // Song Đấu events (source "arena") update the balance above only; see
        // currencyToastLogic.ts.
        const kind = currencyToastKind(data);
        if (kind === "gain") {
          toast.success(`+${data.amount} Bánh Mì! Lý do: ${data.reason || "Thưởng học tập"}`, {
            duration: 6000,
            icon: <BreadCoinIcon size={18} className="text-amber-600" aria-hidden="true" />,
          });
        } else if (kind === "loss") {
          toast(`${data.amount} Bánh Mì. Lý do: ${data.reason || "Trừ điểm"}`, {
            duration: 6000,
            icon: <BreadCoinIcon size={18} className="text-slate-500" aria-hidden="true" />,
          });
        }
      }
    });

    // Thưởng của bài vừa nộp (XP, chuỗi, Bánh Mì, nhiệm vụ) được tính xong ở máy chủ:
    // làm mới các số đang hiện, không cần tải lại trang.
    socketInstance.on("user:progress_updated", (data: { userId?: number }) => {
      if (!user?.id || data?.userId !== user.id) return;
      for (const queryKey of PROGRESS_QUERY_KEYS) {
        void queryClient.invalidateQueries({ queryKey: [...queryKey] });
      }
    });

    // Thưởng bài Nói được tính ở worker riêng; tín hiệu của nó cũng làm mới các số
    // đang hiện, để cấp mới (của bạn và của thú ảo) hiện ngay sau bài Nói.
    socketInstance.on("speaking.reward.completed", () => {
      for (const queryKey of PROGRESS_QUERY_KEYS) {
        void queryClient.invalidateQueries({ queryKey: [...queryKey] });
      }
    });

    // Gói vừa được tặng, xác nhận, gia hạn hoặc thu hồi (thường do admin hay PayOS):
    // làm mới gói, khiên và nội dung theo gói ngay trên trang đang mở.
    socketInstance.on("user:plan_updated", (data: { userId?: number }) => {
      if (!user?.id || data?.userId !== user.id) return;
      for (const queryKey of PLAN_UPDATE_QUERY_KEYS) {
        void queryClient.invalidateQueries({ queryKey: [...queryKey] });
      }
    });

    // 2. Lắng nghe sự kiện duyệt đơn Đổi Quà Real-time
    socketInstance.on("market:order_updated", (data: any) => {
      devLog("[WebSocket] market:order_updated received:", data);

      if (user?.id && data.userId === user.id) {
        queryClient.invalidateQueries({ queryKey: ["market-orders"] });
        queryClient.invalidateQueries({ queryKey: ["user-profile", user.id] });

        if (data.status === "approved") {
          toast.success(`Đơn đổi quà #${data.orderId} đã được DUYỆT bởi ${data.reviewerName || "Ban Quản Trị"}!`, {
            duration: 5000,
          });
        } else if (data.status === "completed") {
          toast.success(`Quà của đơn #${data.orderId} đã được giao. Đơn hoàn tất.`, {
            duration: 5000,
          });
        } else if (data.status === "refunded") {
          toast.error(`Đơn đổi quà #${data.orderId} không giao được. Bánh Mì đã được hoàn lại.`, {
            duration: 5000,
          });
        } else {
          toast.error(`Đơn đổi quà #${data.orderId} đã bị từ chối bởi ${data.reviewerName || "Ban Quản Trị"}.`, {
            duration: 5000,
          });
        }
      }
    });

    // 3. Lắng nghe sự kiện Tin Nhắn Chat Mới Real-time
    socketInstance.on("chat:new_message", (payload: any) => {
      devLog("[WebSocket] chat:new_message received:", payload);
      const { studentId, studentName, studentEmail, studentAvatar, message, fromRole, targetUserId } = payload;
      const chatStore = useChatAssistantStore.getState();
      queryClient.invalidateQueries({ queryKey: ["admin-support"] });
      queryClient.invalidateQueries({ queryKey: ["support"] });
      queryClient.invalidateQueries({ queryKey: ["notifications", "unread-count"] });
      queryClient.invalidateQueries({ queryKey: ["notifications", "recent", "unread"] });

      // Thêm tin nhắn vào thread tương ứng
      chatStore.addMessageToThread(
        studentId,
        { name: studentName, email: studentEmail, avatar: studentAvatar },
        message
      );

      // Thông báo Toast nếu tin nhắn đến từ đối phương
      if (user?.role === "ADMIN") {
        if (fromRole === "STUDENT") {
          toast(`Tin nhắn mới từ ${studentName}: "${message.content.substring(0, 35)}..."`, {
            duration: 4000,
          });
        }
      } else if (user?.role === "STUDENT") {
        if (fromRole === "ADMIN" && targetUserId === user.id) {
          toast(`Quản trị viên vừa phản hồi: "${message.content.substring(0, 35)}..."`, {
            duration: 5000,
          });
        }
      }
    });

    // 4. Lắng nghe sự kiện Chuyển Đổi Chế Độ Chat Real-time
    socketInstance.on("chat:mode_updated", (payload: any) => {
      devLog("[WebSocket] chat:mode_updated received:", payload);
      const { studentId, mode, systemMessage } = payload;
      useChatAssistantStore.getState().setThreadMode(studentId, mode, systemMessage);
      queryClient.invalidateQueries({ queryKey: ["admin-support"] });
      queryClient.invalidateQueries({ queryKey: ["support"] });
    });

    return () => {
      socketInstance.off("auth:error", handleAuthError);
      socketInstance.disconnect();
      setSocket(null);
      setIsConnected(false);
    };
  }, [hasToken, user?.id, user?.role, user?.email, user?.profile, queryClient]);

  return (
    <SocketContext.Provider value={{ socket, isConnected }}>
      {children}
    </SocketContext.Provider>
  );
}
