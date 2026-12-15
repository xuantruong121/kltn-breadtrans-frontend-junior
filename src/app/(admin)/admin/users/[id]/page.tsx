"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Brain,
  Clock3,
  Headphones,
  Layers3,
  Loader2,
  Mic2,
  PenTool,
  RefreshCw,
  ShieldCheck,
  Trophy,
  UserRound,
} from "lucide-react";
import axiosClient from "@/lib/api/axiosClient";
import { Pagination } from "@/components/ui/Pagination";
import { adminSubscriptionService } from "@/lib/api/services/admin-subscription.service";
import { getApiErrorMessage } from "@/lib/utils/apiError";
import { levelLabel, statusLabel } from "@/lib/ui/displayLabels";
import {
  activityDisplayTitle,
  grammarDisplayTitle,
  quizDisplayTitle,
  speakingSetDisplayTitle,
  withoutLevelTag,
} from "@/lib/catalog/displayTitles";

type Row = Record<string, any>;
type Tracking = {
  learner: Row;
  pageSizes?: Record<string, number>;
  overview: Row;
  skills: {
    listening: Row;
    speaking: Row;
    reading: Row;
    writing: Row;
  };
  vocabulary: Row;
  grammar: Row;
  exams: Row;
  recentActivity: Row[];
  gamification: Row;
};

const dateTime = (value: string | null | undefined) => {
  if (!value) return "Chưa có dữ liệu";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Chưa có dữ liệu"
    : date.toLocaleString("vi-VN", { dateStyle: "medium", timeStyle: "short" });
};

const dateOnly = (value: string | null | undefined) => {
  if (!value) return "Chưa có dữ liệu";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Chưa có dữ liệu"
    : date.toLocaleDateString("vi-VN");
};

const score = (value: number | null | undefined) =>
  value === null || value === undefined ? "—" : `${Math.round(value * 10) / 10}`;

function EmptyState({ label = "Chưa có hoạt động học tập" }: { label?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-sm text-slate-600 dark:text-slate-400">
      {label}
    </div>
  );
}

function SectionCard({
  title,
  icon,
  children,
  action,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
          <span className="text-blue-600">{icon}</span>
          {title}
        </h2>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

/**
 * The rows of one card. Page 1 comes with the record itself; later pages are
 * fetched one at a time.
 */
function PagedRows({
  learnerId,
  section,
  first,
  total,
  pageSize = 10,
  children,
}: {
  learnerId: number;
  section: string;
  first: Row[];
  total: number;
  pageSize?: number;
  children: (rows: Row[]) => React.ReactNode;
}) {
  const [page, setPage] = useState(1);
  const { data, isError, isFetching } = useQuery<{ items: Row[] }>({
    queryKey: ["admin-learner-tracking", learnerId, section, page],
    enabled: page > 1,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const response: any = await axiosClient.get(
        `/admin/users/${learnerId}/learning-tracking/${section}`,
        { params: { page } },
      );
      return response?.data ?? response;
    },
  });

  if (!total) return <EmptyState />;
  const rows = page === 1 ? first : (data?.items ?? first);

  return (
    <>
      {isError && page > 1 ? (
        <p role="alert" className="mb-2 text-xs font-semibold text-rose-700">
          Không tải được trang này. Chọn lại trang hoặc làm mới dữ liệu.
        </p>
      ) : null}
      <div aria-busy={isFetching} className={`space-y-2 ${isFetching ? "opacity-60" : ""}`}>
        {children(rows)}
      </div>
      <Pagination
        currentPage={page}
        totalPages={Math.ceil(total / pageSize)}
        totalItems={total}
        pageSize={pageSize}
        onPageChange={setPage}
        className="mt-4 sm:flex-wrap"
      />
    </>
  );
}

function SkillCard({
  title,
  icon,
  data,
  paging,
  renderRow,
}: {
  title: string;
  icon: React.ReactNode;
  data: Row;
  paging: { learnerId: number; section: string; pageSize?: number };
  renderRow: (item: Row) => React.ReactNode;
}) {
  return (
    <SectionCard title={title} icon={icon}>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-2xl font-black text-slate-900">{data.attemptCount ?? 0}</p>
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">lượt ghi nhận</p>
        </div>
        {data.completedCount !== undefined ? (
          <p className="text-right text-xs font-semibold text-emerald-700">
            {data.completedCount} lượt hoàn thành
          </p>
        ) : null}
      </div>
      <PagedRows {...paging} first={data.recent ?? []} total={data.completedCount ?? data.attemptCount ?? 0}>
        {(rows) => rows.map((item: Row) => renderRow(item))}
      </PagedRows>
    </SectionCard>
  );
}

export default function AdminLearnerTrackingPage() {
  const params = useParams<{ id: string }>();
  const learnerId = Number(params.id);
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery<Tracking>({
    queryKey: ["admin-learner-tracking", learnerId],
    enabled: Number.isInteger(learnerId) && learnerId > 0,
    queryFn: async () => {
      const response: any = await axiosClient.get(
        `/admin/users/${learnerId}/learning-tracking`,
      );
      return response?.data ?? response;
    },
  });

  const learnerEmail = data?.learner?.email;
  const { data: entitlementList } = useQuery({
    queryKey: ["admin-learner-entitlement", learnerEmail],
    enabled: !!learnerEmail && !data?.learner?.anonymizedAt,
    queryFn: () => adminSubscriptionService.searchLearners(learnerEmail!),
  });
  const activeSub = entitlementList?.[0]?.activeSubscription;

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="animate-spin text-blue-600" size={32} aria-label="Đang tải" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-extrabold text-slate-900">Không thể tải hồ sơ học viên</h1>
        <p className="mt-2 text-sm text-rose-700 dark:text-rose-400">
          {getApiErrorMessage(error, "Học viên không tồn tại hoặc dữ liệu tạm thời chưa sẵn sàng.")}
        </p>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <RefreshCw size={16} /> Thử lại
        </button>
      </div>
    );
  }

  const learner = data.learner;
  // The shell an account purge leaves behind holds only kept records (orders,
  // payments, ledger): no profile or learning data to show.
  if (learner.anonymizedAt) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 pb-20">
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-400"
        >
          <ArrowLeft size={16} /> Quay lại danh sách người dùng
        </Link>
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-black tracking-tight text-slate-900">Tài khoản đã xoá</h1>
          <p className="mt-1 text-sm font-semibold text-slate-600 dark:text-slate-400">
            Mã nội bộ #{learner.id}, xoá ngày {dateOnly(learner.anonymizedAt)}
          </p>
          <p className="mt-4 text-sm text-slate-700">
            Thông tin cá nhân và dữ liệu học tập của tài khoản này đã bị xoá. Hệ thống chỉ giữ lại đơn hàng,
            thanh toán, gói đã mua, sổ Bánh Mì và mã giảm giá đã dùng, vì đó là hồ sơ liên quan đến tiền.
          </p>
        </section>
      </div>
    );
  }
  const paging = (section: string) => ({ learnerId, section, pageSize: data.pageSizes?.[section] });
  // The key prefix also covers the later pages of every card.
  const refreshAll = () => queryClient.invalidateQueries({ queryKey: ["admin-learner-tracking", learnerId] });
  const fullName = learner.profile?.fullName || learner.email;

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-20">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/admin/users"
            className="mb-3 inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-400"
          >
            <ArrowLeft size={16} /> Quay lại danh sách người dùng
          </Link>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-600">Hồ sơ học viên</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-900">{fullName}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Tổng quan học tập của học viên</p>
        </div>
        <button
          type="button"
          onClick={refreshAll}
          disabled={isFetching}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 shadow-sm hover:border-blue-300 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-wait"
        >
          <RefreshCw size={16} className={isFetching ? "animate-spin" : ""} /> Làm mới dữ liệu
        </button>
      </div>

      <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-[auto_1fr] md:items-center">
        <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl bg-blue-50 text-blue-600">
          {learner.profile?.avatar ? (
            <img src={learner.profile.avatar} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
          ) : (
            <UserRound size={28} />
          )}
        </div>
        <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><p className="text-xs font-semibold text-slate-600 dark:text-slate-400">Email</p><p className="mt-1 break-all font-bold text-slate-900">{learner.email}</p></div>
          <div><p className="text-xs font-semibold text-slate-600 dark:text-slate-400">Vai trò</p><p className="mt-1 font-bold text-slate-900">{learner.role === "STUDENT" ? "Học viên" : learner.role}</p></div>
          <div><p className="text-xs font-semibold text-slate-600 dark:text-slate-400">Ngày tham gia</p><p className="mt-1 font-bold text-slate-900">{dateOnly(learner.createdAt)}</p></div>
          <div><p className="text-xs font-semibold text-slate-600 dark:text-slate-400">Đăng nhập gần nhất</p><p className="mt-1 font-bold text-slate-900">{dateTime(learner.lastLoginAt)}</p></div>
        </div>
      </section>

      {/* Compact Pro Entitlement Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl ${activeSub ? "bg-blue-50 text-blue-600" : "bg-slate-100 text-slate-600"} dark:text-slate-400`}>
              <ShieldCheck size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 text-base">
                  Gói học viên: {activeSub ? activeSub.planDisplayName : "Tài khoản Miễn phí"}
                </h3>
                {activeSub ? (
                  <span className="inline-flex rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold">
                    Đang hoạt động (Còn {activeSub.remainingDays} ngày)
                  </span>
                ) : (
                  <span className="inline-flex rounded-full bg-slate-100 text-slate-600 border border-slate-200 px-2.5 py-0.5 text-xs font-semibold">
                    Chưa kích hoạt Pro
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-0.5 dark:text-slate-400">
                {activeSub
                  ? `Hiệu lực: ${dateOnly(activeSub.startsAt)} → ${dateOnly(activeSub.endsAt)} · Nguồn: ${activeSub.sourceLabel}`
                  : "Học viên chưa được cấp quyền hoặc chưa đăng ký gói nâng cấp."}
              </p>
            </div>
          </div>
          <Link
            href="/admin/plan-purchases"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs self-start sm:self-auto"
          >
            Quản lý tại Gói nâng cấp &rarr;
          </Link>
        </div>
      </section>

      <SectionCard title="Tổng quan học tập" icon={<Activity size={18} />}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="Hoạt động học tập" value={data.overview.recentActivityCount} detail="bản ghi" />
          <Metric label="Từ vựng đã học" value={data.overview.vocabularyStudied} detail={`${data.overview.vocabularyMastered} từ đã thuần thục`} />
          <Metric label="Luyện đề" value={data.overview.examAttempts} detail={`${data.overview.grammarAttempts} lượt ngữ pháp`} />
        </div>
      </SectionCard>

      <div className="grid gap-5 xl:grid-cols-2">
        <SkillCard title="Nghe" icon={<Headphones size={18} />} data={data.skills.listening} paging={paging("listening")} renderRow={(item) => <ResultRow key={item.id} title={quizDisplayTitle(item.quizId, item.title)} meta={`Điểm: ${score(item.score)}`} date={item.submittedAt} />} />
        <SkillCard title="Nói" icon={<Mic2 size={18} />} data={data.skills.speaking} paging={paging("speaking")} renderRow={(item) => <SpeakingRow key={item.id} item={item} />} />
        <SkillCard title="Đọc" icon={<BookOpen size={18} />} data={data.skills.reading} paging={paging("reading")} renderRow={(item) => <ResultRow key={item.id} title={quizDisplayTitle(item.quizId, item.title)} meta={`${item.practiceLevel ? `${levelLabel(item.practiceLevel)} · ` : ""}Điểm: ${score(item.score)}`} date={item.submittedAt} />} />
        <SkillCard title="Viết" icon={<PenTool size={18} />} data={data.skills.writing} paging={paging("writing")} renderRow={(item) => <ResultRow key={item.id} title={quizDisplayTitle(item.quizId, item.title)} meta={`Điểm: ${score(item.score)}`} date={item.submittedAt} detail={item.feedbackSummary} />} />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <SectionCard title="Từ vựng" icon={<Layers3 size={18} />}>
          <div className="mb-4 grid grid-cols-3 gap-2 text-center"><Metric label="Đã học" value={data.vocabulary.studiedCount} /><Metric label="Thuần thục" value={data.vocabulary.masteredCount} /><Metric label="Đến hạn ôn" value={data.vocabulary.dueCount} /></div>
          <PagedRows {...paging("vocabulary")} first={data.vocabulary.recent} total={data.vocabulary.studiedCount}>
            {(rows) => rows.map((item: Row) => <ResultRow key={item.id} title={item.word} meta={item.isMastered ? "Đã thuần thục" : `${item.reviewCount} lượt ôn`} date={item.lastReviewedAt} />)}
          </PagedRows>
        </SectionCard>
        <SectionCard title="Ngữ pháp" icon={<Brain size={18} />}>
          <PagedRows {...paging("grammar")} first={data.grammar.recent} total={data.grammar.attemptCount}>
            {(rows) => rows.map((item: Row) => <ResultRow key={item.id} title={grammarDisplayTitle(item.topicId, item.topic)} meta={`${levelLabel(String(item.level ?? ""))} · Điểm: ${score(item.score)}`} date={item.attemptedAt} />)}
          </PagedRows>
        </SectionCard>
        <SectionCard title="Luyện đề / TOEIC" icon={<BookOpen size={18} />}>
          <PagedRows {...paging("exams")} first={data.exams.recent} total={data.exams.attemptCount}>
            {(rows) => rows.map((item: Row) => <ResultRow key={item.id} title={item.exam} meta={`${item.mode === "FULL_TEST" ? "Thi đủ đề" : item.mode === "PRACTICE" ? "Luyện từng Part" : item.mode} · ${statusLabel(item.status)} · Điểm: ${score(item.totalScore)}`} date={item.submittedAt || item.attemptedAt} />)}
          </PagedRows>
        </SectionCard>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_0.6fr]">
        <SectionCard title="Hoạt động học tập gần đây" icon={<Clock3 size={18} />}>
          <PagedRows {...paging("activity")} first={data.recentActivity} total={data.overview.recentActivityCount}>
            {(rows) => rows.map((item: Row) => <div key={item.id} className="flex gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0"><div className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-blue-500" /><div className="min-w-0"><p className="font-bold text-slate-900">{activityDisplayTitle(item as Parameters<typeof activityDisplayTitle>[0])}</p><p className="text-xs text-slate-500">{item.detail || "Hoạt động học"} · {dateTime(item.occurredAt)}{item.score !== null && item.score !== undefined ? ` · Điểm ${score(item.score)}` : ""}</p></div></div>)}
          </PagedRows>
        </SectionCard>
        <SectionCard title="Điểm thưởng" icon={<Trophy size={18} />}>
          <div className="grid grid-cols-2 gap-3"><Metric label="Chuỗi" value={data.gamification.streakCount} detail="ngày" /><Metric label="Bánh Mì" value={data.gamification.totalBanhRan} /><Metric label="XP tổng" value={data.gamification.totalPoints} /><Metric label="Bậc" value={data.gamification.tier} /></div>
          <p className="mt-4 text-xs text-slate-500">Dữ liệu phần thưởng chỉ hiển thị như ngữ cảnh hỗ trợ cho tiến độ học.</p>
        </SectionCard>
      </div>
    </div>
  );
}

function Metric({ label, value, detail }: { label: string; value: React.ReactNode; detail?: React.ReactNode }) {
  return <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3"><p className="text-xs font-semibold text-slate-600 dark:text-slate-400">{label}</p><p className="mt-1 break-words text-lg font-black text-slate-900">{value}</p>{detail ? <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{detail}</p> : null}</div>;
}

function ResultRow({ title, meta, date, detail }: { title: string; meta: string; date: string | null; detail?: string | null }) {
  return <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5"><div className="flex items-start justify-between gap-3"><p className="min-w-0 truncate text-sm font-bold text-slate-800">{title}</p><span className="shrink-0 text-xs text-slate-600 dark:text-slate-400">{dateOnly(date)}</span></div><p className="mt-1 text-xs font-semibold text-slate-600">{meta}</p>{detail ? <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">{detail}</p> : null}</div>;
}

function SpeakingRow({ item }: { item: Row }) {
  // Learners see the set title and their position in it, not the stored exercise title.
  const title = item.practiceSetTitle
    ? `${speakingSetDisplayTitle(item.setKey, item.practiceSetTitle)}${item.order ? ` · Câu ${item.order}` : ""}`
    : withoutLevelTag(item.exerciseTitle);
  return <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5"><div className="flex items-start justify-between gap-3"><p className="min-w-0 truncate text-sm font-bold text-slate-800">{title}</p><span className="shrink-0 text-xs text-slate-600 dark:text-slate-400">{dateOnly(item.submittedAt)}</span></div><p className="mt-1 text-xs font-semibold text-slate-600">{statusLabel(item.status)} · Điểm tổng {score(item.overallScore)}</p><p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Độ chính xác {score(item.accuracy)} · Độ lưu loát {score(item.fluency)} · Độ đầy đủ {score(item.completeness)}{item.pronScore === null || item.pronScore === undefined ? "" : ` · Phát âm ${score(item.pronScore)}`}</p></div>;
}
