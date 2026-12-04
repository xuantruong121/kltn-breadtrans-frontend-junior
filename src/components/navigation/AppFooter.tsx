import Link from "next/link";
import { Mail, GraduationCap, MapPin } from "lucide-react";
import { BrandLogo } from "@/components/brand";

export function AppFooter() {
  return (
    <footer className="w-full border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-950 pt-14 pb-[calc(13.5rem+env(safe-area-inset-bottom))] md:pb-10 text-slate-600 dark:text-slate-400 transition-colors duration-150">
      <div className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10 mb-10">
          {/* Brand Col */}
          <div className="space-y-4">
            <BrandLogo href="/" variant="compact" size="lg" />
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Nền tảng tự học tiếng Anh 4 kỹ năng: Flashcard, ngữ pháp, luyện phát âm và luyện viết có chấm tự động.
            </p>
          </div>

          {/* Quick Discovery Links */}
          <div>
            <h4 className="mb-3.5 text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">Khám phá</h4>
            <ul className="space-y-2.5 text-sm font-semibold text-slate-600 dark:text-slate-400">
              <li>
                {/* Owner 2026-11-13: for a signed-in learner, home is the dashboard. */}
                <Link href="/dashboard" className="transition-colors hover:text-amber-700 dark:hover:text-amber-400">
                  Trang chủ
                </Link>
              </li>
              <li>
                <Link href="/exams" className="transition-colors hover:text-amber-700 dark:hover:text-amber-400">
                  Luyện đề thi TOEIC
                </Link>
              </li>
              <li>
                <Link href="/market" className="transition-colors hover:text-amber-700 dark:hover:text-amber-400">
                  Cửa hàng đổi quà
                </Link>
              </li>
              <li>
                <Link href="/arena" className="transition-colors hover:text-amber-700 dark:hover:text-amber-400">
                  Đấu trường
                </Link>
              </li>
              <li>
                <Link href="/ranking" className="transition-colors hover:text-amber-700 dark:hover:text-amber-400">
                  Bảng xếp hạng
                </Link>
              </li>
            </ul>
          </div>

          {/* Skill Practice Links */}
          <div>
            <h4 className="mb-3.5 text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">Luyện kỹ năng</h4>
            <ul className="space-y-2.5 text-sm font-semibold text-slate-600 dark:text-slate-400">
              <li>
                <Link href="/listening" className="transition-colors hover:text-amber-700 dark:hover:text-amber-400">
                  Luyện nghe hiểu
                </Link>
              </li>
              <li>
                <Link href="/speaking" className="transition-colors hover:text-amber-700 dark:hover:text-amber-400">
                  Luyện nói & phát âm
                </Link>
              </li>
              <li>
                <Link href="/reading" className="transition-colors hover:text-amber-700 dark:hover:text-amber-400">
                  Luyện đọc tra từ
                </Link>
              </li>
              <li>
                <Link href="/writing" className="transition-colors hover:text-amber-700 dark:hover:text-amber-400">
                  Luyện viết câu
                </Link>
              </li>
              <li>
                <Link href="/flashcard" className="transition-colors hover:text-amber-700 dark:hover:text-amber-400">
                  Flashcard từ vựng
                </Link>
              </li>
              <li>
                <Link href="/grammar" className="transition-colors hover:text-amber-700 dark:hover:text-amber-400">
                  Chuyên đề ngữ pháp
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact & Support */}
          <div className="space-y-3">
            <h4 className="mb-3.5 text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">Thông tin dự án</h4>
            <div className="flex items-start gap-2.5 text-sm text-slate-600 dark:text-slate-400 font-medium">
              <GraduationCap size={16} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>Đồ án Khóa luận Tốt nghiệp Kỹ thuật Phần mềm — Nhóm 139</span>
            </div>
            <div className="flex items-center gap-2.5 text-sm text-slate-500 dark:text-slate-400 font-medium">
              <Mail size={16} className="text-amber-600 dark:text-amber-400 shrink-0" />
              <span>contact@breadtrans.com</span>
            </div>
            <div className="flex items-start gap-2.5 text-sm text-slate-500 dark:text-slate-400 font-medium">
              <MapPin size={16} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>Khoa Công nghệ Thông tin, Trường Đại học Công nghiệp TP.HCM (IUH) — 12 Nguyễn Văn Bảo, Phường 4, Quận Gò Vấp, TP. Hồ Chí Minh</span>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-6 text-center text-xs font-semibold text-slate-600 dark:text-slate-400">
          <div className="mb-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <Link href="/terms" className="inline-flex min-h-6 items-center hover:text-amber-700 dark:hover:text-amber-400 transition-colors">Điều khoản dịch vụ</Link>
            <Link href="/privacy" className="inline-flex min-h-6 items-center hover:text-amber-700 dark:hover:text-amber-400 transition-colors">Chính sách bảo mật</Link>
            {/* min-w-6: the word alone was 23 px wide, under the 24 px tap target (mobile check 2026-11-26). */}
            <Link href="/help" className="inline-flex min-h-6 min-w-6 items-center justify-center hover:text-amber-700 dark:hover:text-amber-400 transition-colors">FAQ</Link>
          </div>
          <p>© {new Date().getFullYear()} BreadTrans — Nền tảng tự học tiếng Anh tương tác. Thiết kế lấy người học làm trung tâm.</p>
          <p className="mt-2">Website phục vụ báo cáo khoá luận tốt nghiệp, không dùng cho mục đích thương mại.</p>
        </div>
      </div>
    </footer>
  );
}

export default AppFooter;
