"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Loader2,
  Mail,
  Calendar,
  Shield,
  UserPlus,
  Phone,
  User,
  Trash2,
  Edit2,
  BookOpen,
  X,
  Flame,
  AlertTriangle,
  Lock,
  Eye,
  EyeOff,
  ArrowUpRight,
  Coins,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import axiosClient from "@/lib/api/axiosClient";
import toast from "react-hot-toast";
import { Pagination } from "@/components/ui";
import { useAuthStore } from "@/stores/authStore";
import { getApiErrorMessage } from "@/lib/utils/apiError";
import { PASSWORD_PLACEHOLDER, PASSWORD_RULE_MESSAGE } from "@/lib/auth/passwordPolicy";
import {
  DIRECT_PASSWORD_PAYLOAD,
  directPasswordProblem,
  resetLinkNotice,
} from "@/components/admin/userPasswordReset";

type UserData = {
  id: number;
  email: string;
  role: "STUDENT" | "ADMIN";
  createdAt: string;
  lastLoginAt: string | null;
  lastActivityAt: string | null;
  loginCount: number;
  profile: {
    fullName: string;
    avatar: string | null;
    phone: string | null;
  } | null;
  stats?: { totalBanhRan: number; streakCount: number } | null;
  /** Self-service deletion (owner 2026-11-16). */
  deletionScheduledAt?: string | null;
  anonymizedAt?: string | null;
};

const ROLE_FILTER_OPTIONS = [
  { label: "Tất cả", value: "" },
  { label: "Học viên", value: "STUDENT" },
  { label: "Quản trị", value: "ADMIN" },
];

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingUser, setEditingUser] = useState<UserData | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserData | null>(null);
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [showEditPassword, setShowEditPassword] = useState(false);
  // The password of another person is sent by its own buttons, never with the
  // form: a browser that fills the box must not change it on "Lưu thay đổi".
  const [directPassword, setDirectPassword] = useState("");

  // Forms
  const [createForm, setCreateForm] = useState({
    fullName: "",
    email: "",
    password: "",
    role: "STUDENT",
    phone: "",
  });

  const [editForm, setEditForm] = useState({
    fullName: "",
    phone: "",
    role: "STUDENT" as "STUDENT" | "ADMIN",
  });

  // Query Users
  const {
    data: users,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<UserData[]>({
    queryKey: ["admin-users", roleFilter],
    queryFn: async () => {
      const res: any = await axiosClient.get("/admin/users", {
        params: roleFilter ? { role: roleFilter } : undefined,
      });
      return Array.isArray(res) ? res : res?.data || [];
    },
  });

  // Create User Mutation
  const createMutation = useMutation({
    mutationFn: async (data: typeof createForm) => {
      return axiosClient.post("/admin/users", {
        fullName: data.fullName,
        email: data.email,
        password: data.password,
        role: data.role === "ADMIN" ? "ADMIN" : "STUDENT",
        phone: data.phone,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      setShowCreateModal(false);
      setCreateForm({
        fullName: "",
        email: "",
        password: "",
        role: "STUDENT",
        phone: "",
      });
      toast.success("Tạo tài khoản thành công!");
    },
    onError: (err: any) =>
      toast.error(
        getApiErrorMessage(err, "Lỗi! Email có thể đã tồn tại."),
      ),
  });

  // Update User Mutation
  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: typeof editForm }) => {
      return axiosClient.patch(`/admin/users/${id}`, {
        fullName: data.fullName,
        phone: data.phone,
        role: data.role,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      setEditingUser(null);
      toast.success("Đã cập nhật thông tin người dùng!");
    },
    onError: (err: any) =>
      toast.error(
        getApiErrorMessage(err, "Lỗi khi cập nhật tài khoản."),
      ),
  });

  // Send the reset link: the learner sets the password, the admin never sees it.
  const sendResetMutation = useMutation({
    mutationFn: async (user: UserData) =>
      (await axiosClient.post(`/admin/users/${user.id}/send-password-reset`)) as {
        status?: string;
        email?: string;
      },
    onSuccess: (result, user) => {
      const notice = resetLinkNotice(result?.status, result?.email ?? user.email);
      if (notice.tone === "success") toast.success(notice.text);
      else if (notice.tone === "warning") toast(notice.text);
      else toast.error(notice.text);
    },
    onError: (err: any) =>
      toast.error(getApiErrorMessage(err, "Không gửi được email đặt lại mật khẩu.")),
  });

  // Set the password directly: for accounts that cannot receive mail.
  const directPasswordMutation = useMutation({
    mutationFn: async ({ id, password }: { id: number; password: string }) =>
      axiosClient.patch(`/admin/users/${id}`, DIRECT_PASSWORD_PAYLOAD(password)),
    onSuccess: () => {
      setDirectPassword("");
      toast.success("Đã đặt mật khẩu mới. Người dùng bị đăng xuất khỏi mọi thiết bị.");
    },
    onError: (err: any) =>
      toast.error(getApiErrorMessage(err, "Không đặt được mật khẩu mới.")),
  });

  // Delete User Mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: number) =>
      (await axiosClient.delete(`/admin/users/${id}`)) as {
        outcome?: "DELETED" | "ANONYMIZED";
      },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      setDeleteTarget(null);
      toast.success(
        result?.outcome === "ANONYMIZED"
          ? "Đã xóa tài khoản. Đơn hàng và thanh toán được giữ ở dạng ẩn danh."
          : "Đã xóa tài khoản thành công.",
      );
    },
    onError: (err: any) =>
      toast.error(getApiErrorMessage(err, "Không thể xóa tài khoản.")),
  });

  const handleOpenEdit = (user: UserData) => {
    setEditingUser(user);
    setEditForm({
      fullName: user.profile?.fullName || "",
      phone: user.profile?.phone || "",
      role: user.role,
    });
    setDirectPassword("");
    setShowEditPassword(false);
  };

  const filteredUsers = users?.filter(
    (u) =>
      u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.profile?.fullName || "")
        .toLowerCase()
        .includes(searchTerm.toLowerCase()),
  );

  const totalPages = Math.ceil((filteredUsers?.length || 0) / pageSize);
  const visiblePage = totalPages > 0 ? Math.min(currentPage, totalPages) : 1;
  const paginatedUsers = filteredUsers?.slice(
    (visiblePage - 1) * pageSize,
    visiblePage * pageSize,
  );

  const roleBadge = (role: string) => {
    const map: Record<string, string> = {
      ADMIN: "bg-teal-100 text-teal-800 border-teal-300",
      STUDENT: "bg-emerald-100 text-emerald-800 border-emerald-300",
    };
    const labels: Record<string, string> = {
      ADMIN: "Quản trị",
      STUDENT: "Học viên",
    };
    return (
      <span
        className={`px-3 py-1 rounded-full text-xs font-black border flex items-center gap-1 w-max ${
          map[role] || "bg-slate-100 text-slate-600 border-slate-200"
        }`}
      >
        <Shield size={12} /> {labels[role] || role}
      </span>
    );
  };

  const getActivityBadge = (lastActivityAt: string | null) => {
    if (!lastActivityAt) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200 dark:text-slate-400">
          <span className="w-2 h-2 rounded-full bg-slate-400"></span>
          Chưa đăng nhập
        </span>
      );
    }

    const now = new Date().getTime();
    const activityTime = new Date(lastActivityAt).getTime();
    const diffHours = Math.max(
      0,
      Math.floor((now - activityTime) / (1000 * 60 * 60)),
    );
    const diffDays = Math.floor(diffHours / 24);

    if (diffHours < 24) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          {diffHours < 1 ? "Vừa hoạt động" : `${diffHours} giờ trước`}
        </span>
      );
    } else if (diffDays <= 7) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
          <span className="w-2 h-2 rounded-full bg-amber-500"></span>
          {diffDays} ngày trước
        </span>
      );
    } else {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
          <span className="w-2 h-2 rounded-full bg-slate-400"></span>
          {new Date(lastActivityAt).toLocaleDateString("vi-VN")}
        </span>
      );
    }
  };

  return (
    <div className="max-w-7xl mx-auto pb-20 space-y-8">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-4xl font-black text-slate-800 tracking-tight">
            Người dùng
          </h1>
          <p className="text-slate-600 font-bold text-sm mt-1 dark:text-slate-400">
            Danh sách tài khoản học viên và quản trị viên trong hệ thống
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3.5 rounded-2xl font-black flex items-center gap-2 shadow-sm active:translate-y-1 active:shadow-none transition-all cursor-pointer text-sm"
        >
          <UserPlus size={18} /> Thêm người dùng mới
        </button>
      </div>

      {/* FILTER BAR */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="flex-1 w-full relative">
          <Search
            className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
            size={18}
          />
          <input
            type="text"
            placeholder="Tìm kiếm theo tên hoặc email..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-11 pr-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold outline-none focus:border-blue-500 focus:bg-white text-slate-800 text-sm transition-all"
          />
        </div>
        <div className="flex gap-2 flex-wrap w-full md:w-auto">
          {ROLE_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => {
                setRoleFilter(opt.value);
                setCurrentPage(1);
              }}
              className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                roleFilter === opt.value
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* USERS TABLE */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="flex justify-center p-16">
            <Loader2 className="animate-spin text-blue-600" size={48} />
          </div>
        ) : isError ? (
          <div className="p-16 text-center text-slate-500 space-y-3">
            <AlertTriangle size={40} className="text-rose-500 mx-auto" />
            <h3 className="text-lg font-black text-slate-700">
              Không thể tải danh sách người dùng
            </h3>
            <p className="text-sm text-rose-700 dark:text-rose-400">
              {getApiErrorMessage(error, "Đã xảy ra lỗi khi kết nối tới máy chủ.")}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black transition-colors"
            >
              Thử lại
            </button>
          </div>
        ) : filteredUsers && filteredUsers.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-600 text-xs uppercase font-black tracking-wider border-b-2 border-slate-100 dark:text-slate-400">
                  <th className="py-4 px-6">Người dùng</th>
                  <th className="py-4 px-6">Vai trò</th>
                  <th className="py-4 px-6">Bánh Mì / Chuỗi</th>
                  <th className="py-4 px-6">SĐT</th>
                  <th className="py-4 px-6">Ngày tham gia</th>
                  <th className="py-4 px-6">Trạng thái hoạt động</th>
                  <th className="py-4 px-6 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-bold text-sm text-slate-700">
                {paginatedUsers?.map((user) => (
                  <tr
                    key={user.id}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className="relative w-10 h-10 rounded-2xl bg-blue-100 text-blue-600 font-black flex items-center justify-center shrink-0">
                          <User size={20} />
                          {user.profile?.avatar ? (
                            <img
                              src={user.profile.avatar}
                              alt=""
                              referrerPolicy="no-referrer"
                              onError={(event) => {
                                event.currentTarget.style.display = "none";
                              }}
                              className="absolute inset-0 w-full h-full rounded-2xl object-cover border border-slate-200"
                            />
                          ) : null}
                        </div>
                        {user.anonymizedAt ? (
                          <div>
                            <p className="font-black text-slate-600 text-base dark:text-slate-300">
                              Tài khoản đã xoá
                            </p>
                            <p className="text-sm text-slate-500 font-medium dark:text-slate-400">
                              Mã nội bộ #{user.id}
                            </p>
                          </div>
                        ) : (
                        <div>
                          <Link
                            href={`/admin/users/${user.id}`}
                            className="font-black text-slate-800 text-base hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
                            aria-label={`Xem tiến độ học tập của ${user.profile?.fullName || user.email}`}
                          >
                            {user.profile?.fullName || "—"}
                          </Link>
                          <p className="text-sm text-slate-600 font-medium flex items-center gap-1 dark:text-slate-400">
                            <Mail size={12} /> {user.email}
                          </p>
                        </div>
                        )}
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      {user.anonymizedAt ? (
                        <span className="text-slate-600 text-xs dark:text-slate-400">—</span>
                      ) : (
                        roleBadge(user.role)
                      )}
                    </td>
                    <td className="py-4 px-6">
                      {user.role === "STUDENT" && !user.anonymizedAt ? (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-black text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl">
                            <Coins size={12} aria-hidden="true" /> {user.stats?.totalBanhRan ?? 0}
                          </span>
                          <span className="font-black text-orange-600 bg-orange-50 border border-orange-200 px-2.5 py-1 rounded-xl flex items-center gap-0.5">
                            <Flame size={12} /> {user.stats?.streakCount ?? 0}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-600 text-xs dark:text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-4 px-6 text-sm text-slate-600">
                      {user.profile?.phone ? (
                        <span className="flex items-center gap-1">
                          <Phone size={13} className="text-slate-500" />{" "}
                          {user.profile.phone}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="py-4 px-6 text-xs text-slate-600 font-medium dark:text-slate-400">
                      {user.anonymizedAt ? (
                        <span className="text-slate-600 dark:text-slate-400">—</span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <Calendar size={13} className="text-slate-500" />{" "}
                          {new Date(user.createdAt).toLocaleDateString("vi-VN")}
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-6">
                      {user.anonymizedAt ? (
                        <span className="inline-flex items-center px-3 py-1 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                          Đã ẩn danh
                        </span>
                      ) : user.deletionScheduledAt ? (
                        <span className="inline-flex items-center px-3 py-1 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60">
                          Chờ xoá ngày{" "}
                          {new Date(user.deletionScheduledAt).toLocaleDateString("vi-VN")}
                        </span>
                      ) : (
                        getActivityBadge(user.lastActivityAt)
                      )}
                    </td>
                    <td className="py-4 px-6 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {user.role === "STUDENT" && !user.anonymizedAt ? (
                          <Link
                            href={`/admin/users/${user.id}`}
                            title="Xem hồ sơ và tiến độ học tập"
                            aria-label={`Xem tiến độ học tập của ${user.profile?.fullName || user.email}`}
                            className="p-2 text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-xl transition-all border border-slate-200"
                          >
                            <ArrowUpRight size={16} />
                          </Link>
                        ) : null}
                        {user.anonymizedAt ? null : (
                        <>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(user)}
                          title="Chỉnh sửa thông tin / phân quyền"
                          className="p-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-xl transition-all border border-blue-200 cursor-pointer"
                        >
                          <Edit2 size={16} />
                        </button>
                        {/* Not on the signed-in admin's own row: the server refuses it (audit A9). */}
                        {currentUser?.id !== user.id && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(user)}
                          title="Xóa tài khoản"
                          className="p-2 text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition-all border border-rose-200 cursor-pointer dark:text-rose-400"
                        >
                          <Trash2 size={16} />
                        </button>
                        )}
                        </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* PAGINATION */}
            <div className="p-4 bg-slate-50/50 border-t border-slate-100">
              <Pagination
                currentPage={visiblePage}
                totalPages={totalPages}
                totalItems={filteredUsers?.length || 0}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setCurrentPage(1);
                }}
              />
            </div>
          </div>
        ) : (
          <div className="p-16 text-center text-slate-600 dark:text-slate-400">
            <BookOpen size={40} className="text-slate-300 mx-auto mb-3" />
            <h3 className="text-lg font-black text-slate-700">
              Không tìm thấy người dùng
            </h3>
            <p className="text-sm mt-1">
              Thử thay đổi bộ lọc hoặc thêm người dùng mới.
            </p>
          </div>
        )}
      </div>

      {/* ================= MODAL: THÊM NGƯỜI DÙNG ================= */}
      <AnimatePresence>
        {showCreateModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md p-6 md:p-8 space-y-5"
            >
              <div className="flex items-center justify-between border-b-2 border-slate-100 pb-3">
                <h2 className="text-2xl font-black text-slate-800 flex items-center gap-2">
                  <UserPlus size={24} className="text-blue-500" /> Thêm Người
                  Dùng
                </h2>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="p-1.5 text-slate-600 hover:text-slate-600 rounded-xl dark:text-slate-400"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-4 text-xs font-bold">
                <div>
                  <label className="block text-slate-600 mb-1">
                    Họ và tên <span className="text-rose-700 dark:text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    placeholder="VD: Nguyễn Văn A"
                    value={createForm.fullName}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, fullName: e.target.value })
                    }
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Email <span className="text-rose-700 dark:text-rose-400">*</span>
                  </label>
                  <input
                    type="email"
                    autoComplete="off"
                    placeholder="email@example.com"
                    value={createForm.email}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, email: e.target.value })
                    }
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Mật khẩu ban đầu <span className="text-rose-700 dark:text-rose-400">*</span>
                  </label>{" "}
                  <div className="relative">
                    <input
                      type={showCreatePassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder={PASSWORD_PLACEHOLDER}
                      value={createForm.password}
                      onChange={(e) =>
                        setCreateForm({
                          ...createForm,
                          password: e.target.value,
                        })
                      }
                      className="w-full pr-12 border-2 border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 text-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCreatePassword((value) => !value)}
                      aria-label={
                        showCreatePassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"
                      }
                      aria-pressed={showCreatePassword}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-slate-400"
                    >
                      {showCreatePassword ? (
                        <EyeOff size={18} />
                      ) : (
                        <Eye size={18} />
                      )}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="tel"
                    autoComplete="off"
                    placeholder="0912345678"
                    value={createForm.phone}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, phone: e.target.value })
                    }
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Vai trò hệ thống
                  </label>
                  <select
                    value={createForm.role}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, role: e.target.value })
                    }
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 bg-white text-slate-800 font-bold"
                  >
                    <option value="STUDENT">Học viên</option>
                    <option value="ADMIN">Quản trị viên (Admin)</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-3 pt-4 border-t-2 border-slate-100">
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 py-2.5 rounded-xl font-black text-slate-600 hover:bg-slate-100 text-sm dark:text-slate-400"
                >
                  Hủy
                </button>
                <button
                  onClick={() => createMutation.mutate(createForm)}
                  disabled={createMutation.isPending}
                  className={`flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-black flex items-center justify-center gap-2 transition-all shadow-md text-sm disabled:cursor-wait ${
                    !createForm.email ||
                    (createForm.role === "STUDENT" && !createForm.password) ||
                    !createForm.fullName
                      ? "invisible"
                      : ""
                  }`}
                >
                  {createMutation.isPending ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <UserPlus size={16} />
                  )}
                  Tạo tài khoản
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================= MODAL: CHỈNH SỬA NGƯỜI DÙNG ================= */}
      <AnimatePresence>
        {editingUser && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md p-6 md:p-8 space-y-5"
            >
              <div className="flex items-center justify-between border-b-2 border-slate-100 pb-3">
                <div>
                  <span className="text-xs font-mono font-black text-slate-600 dark:text-slate-400">
                    ID #{editingUser.id}
                  </span>
                  <h2 className="text-2xl font-black text-slate-800 flex items-center gap-2 mt-0.5">
                    <Edit2 size={22} className="text-blue-500" /> Sửa Người Dùng
                  </h2>
                </div>
                <button
                  onClick={() => setEditingUser(null)}
                  className="p-1.5 text-slate-600 hover:text-slate-600 rounded-xl dark:text-slate-400"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-4 text-xs font-bold">
                <div>
                  <label className="block text-slate-600 mb-1">
                    Email (Không thể đổi)
                  </label>
                  <input
                    type="email"
                    disabled
                    value={editingUser.email}
                    className="w-full bg-slate-100 border-2 border-slate-200 rounded-xl px-4 py-2.5 text-slate-600 font-mono dark:text-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Họ và tên <span className="text-rose-700 dark:text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={editForm.fullName}
                    onChange={(e) =>
                      setEditForm({ ...editForm, fullName: e.target.value })
                    }
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="tel"
                    autoComplete="off"
                    value={editForm.phone}
                    onChange={(e) =>
                      setEditForm({ ...editForm, phone: e.target.value })
                    }
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Vai trò
                    {currentUser?.id === editingUser.id && (
                      <span className="text-xs text-amber-700 font-medium ml-2 dark:text-amber-400">
                        (Không thể hạ quyền tài khoản của chính bạn)
                      </span>
                    )}
                  </label>
                  <select
                    value={editForm.role}
                    disabled={currentUser?.id === editingUser.id}
                    onChange={(e) =>
                      setEditForm({ ...editForm, role: e.target.value as any })
                    }
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 bg-white text-slate-800 font-bold disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="STUDENT">Học viên</option>
                    <option value="ADMIN">Quản trị viên (Admin)</option>
                  </select>
                </div>
                <div className="space-y-2 rounded-xl border border-slate-200 p-4">
                  <p className="text-slate-600">Mật khẩu</p>
                  <p className="text-xs font-medium text-slate-600">
                    Người dùng nhận email có liên kết dùng một lần, hết hạn sau 15 phút, rồi tự đặt mật khẩu mới.
                  </p>
                  <button
                    type="button"
                    onClick={() => sendResetMutation.mutate(editingUser)}
                    disabled={sendResetMutation.isPending}
                    className="w-full py-2.5 rounded-xl border-2 border-blue-600 text-blue-700 hover:bg-blue-50 font-black flex items-center justify-center gap-2 text-sm disabled:cursor-wait"
                  >
                    {sendResetMutation.isPending && (
                      <Loader2 size={16} className="animate-spin" />
                    )}
                    Gửi email đặt lại mật khẩu
                  </button>
                  <details className="pt-1">
                    <summary className="cursor-pointer text-slate-600 text-xs">
                      Đặt mật khẩu trực tiếp (khi người dùng không nhận được email)
                    </summary>
                    <div className="mt-3 space-y-2">
                      <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                        Người này sẽ bị đăng xuất khỏi mọi thiết bị. {PASSWORD_RULE_MESSAGE}
                      </p>
                      <div className="relative">
                        <Lock
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
                          size={16}
                        />
                        <input
                          type={showEditPassword ? "text" : "password"}
                          autoComplete="new-password"
                          placeholder="Nhập mật khẩu mới..."
                          value={directPassword}
                          onChange={(e) => setDirectPassword(e.target.value)}
                          className="w-full pl-10 pr-12 py-2.5 border-2 border-slate-200 rounded-xl outline-none focus:border-blue-500 text-slate-800"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEditPassword((value) => !value)}
                          aria-label={
                            showEditPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"
                          }
                          aria-pressed={showEditPassword}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-slate-400"
                        >
                          {showEditPassword ? (
                            <EyeOff size={18} />
                          ) : (
                            <Eye size={18} />
                          )}
                        </button>
                      </div>
                      {directPassword && directPasswordProblem(directPassword) && (
                        <p className="text-xs font-medium text-rose-700 dark:text-rose-400">
                          {directPasswordProblem(directPassword)}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          directPasswordMutation.mutate({
                            id: editingUser.id,
                            password: directPassword,
                          })
                        }
                        disabled={
                          directPasswordMutation.isPending ||
                          directPasswordProblem(directPassword) !== null
                        }
                        className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-black flex items-center justify-center gap-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {directPasswordMutation.isPending && (
                          <Loader2 size={16} className="animate-spin" />
                        )}
                        Đặt mật khẩu
                      </button>
                    </div>
                  </details>
                </div>
              </div>

              <div className="flex gap-3 pt-4 border-t-2 border-slate-100">
                <button
                  onClick={() => setEditingUser(null)}
                  className="flex-1 py-2.5 rounded-xl font-black text-slate-600 hover:bg-slate-100 text-sm dark:text-slate-400"
                >
                  Hủy
                </button>
                <button
                  onClick={() =>
                    updateMutation.mutate({
                      id: editingUser.id,
                      data: editForm,
                    })
                  }
                  disabled={updateMutation.isPending}
                  className={`flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-black flex items-center justify-center gap-2 transition-all shadow-md text-sm disabled:cursor-wait ${!editForm.fullName.trim() ? "invisible" : ""}`}
                >
                  {updateMutation.isPending && (
                    <Loader2 size={16} className="animate-spin" />
                  )}
                  Lưu thay đổi
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================= MODAL: XÁC NHẬN XÓA ================= */}
      <AnimatePresence>
        {deleteTarget && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-xl border border-rose-200 shadow-2xl p-6 md:p-8 max-w-md w-full space-y-5 text-center"
            >
              <div className="w-16 h-16 bg-rose-100 text-rose-700 rounded-xl flex items-center justify-center mx-auto dark:text-rose-400">
                <AlertTriangle size={32} />
              </div>

              <div>
                <h3 className="text-2xl font-black text-slate-800">
                  Xóa Tài Khoản?
                </h3>
                <p className="text-slate-600 text-sm font-bold mt-2 dark:text-slate-400">
                  Bạn có chắc chắn muốn xóa tài khoản{" "}
                  <span className="text-rose-700 font-black dark:text-rose-400">
                    "{deleteTarget.profile?.fullName || deleteTarget.email}"
                  </span>{" "}
                  ({deleteTarget.email})? Hồ sơ và dữ liệu học tập sẽ bị xóa
                  hoàn toàn. Đơn hàng, thanh toán và lịch sử Bánh Mì (nếu có)
                  được giữ ở dạng ẩn danh.
                </p>
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-5 py-2.5 rounded-xl font-black text-slate-600 hover:bg-slate-100 text-sm dark:text-slate-400"
                >
                  Không, giữ lại
                </button>
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(deleteTarget.id)}
                  className="px-6 py-2.5 bg-rose-500 hover:bg-rose-600 text-white rounded-xl font-black shadow-md flex items-center gap-2 text-sm disabled:cursor-wait"
                >
                  {deleteMutation.isPending && (
                    <Loader2 size={16} className="animate-spin" />
                  )}
                  Đồng ý xóa
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
