"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

interface FaqItem {
  id: string;
  question: string;
  answer: React.ReactNode;
}

const PLAN_DIFFERENCES: [string, string][] = [
  [
    "Miễn phí cho mọi người",
    "Nghe, Đọc mọi mức (trừ Nghe chép từ Trung cấp), bài Cơ bản của bốn kỹ năng, flashcard, từ vựng, ngữ pháp, bài đánh giá đầu vào và đề TOEIC Listening & Reading.",
  ],
  [
    "Plus",
    "Mở Nói, Viết Trung cấp và Nghe chép từ Trung cấp; 30 bài AI chấm mỗi ngày (Free 10); 30 lượt hỏi trợ lý mỗi ngày; sửa và nộp lại mỗi bài viết 2 lần; 1 khiên giữ chuỗi mỗi 30 ngày (tự dùng khi bạn lỡ một ngày học).",
  ],
  [
    "Pro",
    "Gồm toàn bộ Plus, thêm Nói, Viết Nâng cao, đề TOEIC Speaking & Writing và đề 4 kỹ năng; 60 bài AI chấm mỗi ngày; 100 lượt hỏi trợ lý mỗi ngày; sửa bài viết 5 lần; 3 khiên giữ chuỗi mỗi 30 ngày.",
  ],
];

const FAQS: FaqItem[] = [
  {
    id: "payment-methods",
    question: "Tôi có thể thanh toán gói qua những hình thức nào?",
    answer:
      "Thanh toán bằng chuyển khoản ngân hàng qua mã VietQR do PayOS tạo. Quét mã bằng ứng dụng ngân hàng hoặc ví điện tử có hỗ trợ VietQR; mã đã có sẵn số tiền và nội dung chuyển khoản.",
  },
  {
    id: "activation-time",
    question: "Sau khi chuyển khoản, bao lâu thì gói được kích hoạt?",
    answer:
      "Gói được kích hoạt khi PayOS xác nhận giao dịch, thường trong vài phút. Màn hình thanh toán tự cập nhật trạng thái, bạn không cần gửi ảnh chuyển khoản.",
  },
  {
    id: "auto-renew",
    question: "Gói có tự động gia hạn và trừ tiền không?",
    answer:
      "Không. Bạn chọn gói 30, 90 hoặc 180 ngày. Hết hạn, tài khoản trở về gói Free và không bị trừ thêm tiền.",
  },
  {
    id: "multi-device",
    question: "Tôi có thể học trên nhiều thiết bị (máy tính, điện thoại, máy tính bảng) không?",
    answer:
      "Có. Bạn đăng nhập được trên máy tính, điện thoại và máy tính bảng. Tiến độ học được lưu trên máy chủ nên giống nhau trên mọi thiết bị.",
  },
  {
    id: "ai-assessment",
    question: "Bài Nói và bài Viết được chấm như thế nào?",
    answer:
      "Bài Nói được chấm phát âm và độ trôi chảy, bài Viết được AI chấm theo tiêu chí. Điểm và nhận xét chỉ để tham khảo. Các gói chấm cùng một cách, khác nhau ở bài được mở và số lượt.",
  },
  {
    id: "plus-vs-pro",
    question: "Gói Plus và gói Pro khác nhau thế nào?",
    answer: (
      <dl className="space-y-3">
        {PLAN_DIFFERENCES.map(([name, detail]) => (
          <div key={name}>
            <dt className="font-semibold text-slate-900 dark:text-slate-100">{name}</dt>
            <dd>{detail}</dd>
          </div>
        ))}
      </dl>
    ),
  },
  {
    id: "support-channel",
    question: "Nếu gặp sự cố khi nâng cấp, tôi liên hệ hỗ trợ ở đâu?",
    answer: (
      <>
        Mở khung trợ lý và bấm “Gặp quản trị viên”, hoặc gửi email đến{" "}
        <a href="mailto:contact@breadtrans.com" className="font-semibold underline underline-offset-2">
          contact@breadtrans.com
        </a>
        .
      </>
    ),
  },
];

/** The FAQ under the plans, laid out like /help: text and rules, no cards. */
export function PlanFaqAccordion() {
  const [openId, setOpenId] = useState<string | null>(FAQS[0].id);

  return (
    <section className="mx-auto max-w-3xl pt-8" aria-labelledby="faq-heading">
      <header className="pb-5">
        <h2 id="faq-heading" className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100 sm:text-3xl">
          Câu hỏi thường gặp
        </h2>
        <p className="mt-2 text-base leading-7 text-slate-600 dark:text-slate-400">
          Về thanh toán và quyền lợi của các gói.
        </p>
      </header>

      <div className="border-y border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {FAQS.map((faq) => {
          const isOpen = openId === faq.id;
          return (
            <article key={faq.id} className="border-b border-slate-200 last:border-0 dark:border-slate-800">
              <h3>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={isOpen ? `faq-answer-${faq.id}` : undefined}
                  onClick={() => setOpenId(isOpen ? null : faq.id)}
                  className="flex min-h-14 w-full items-center justify-between gap-4 px-4 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 sm:px-5 text-base font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-700 dark:text-slate-100 cursor-pointer"
                >
                  <span>{faq.question}</span>
                  <ChevronDown
                    size={18}
                    className={`shrink-0 text-slate-500 transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
                    aria-hidden="true"
                  />
                </button>
              </h3>
              {isOpen && (
                <div id={`faq-answer-${faq.id}`} className="max-w-2xl px-4 pb-5 sm:px-5 text-base leading-7 text-slate-600 dark:text-slate-400">
                  {faq.answer}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
