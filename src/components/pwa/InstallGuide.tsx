"use client";

import { ChevronDown } from "lucide-react";
import Image from "next/image";

import { promptInstall, useInstallPlatform, useStandalone } from "@/lib/pwa/useInstall";

type Step = string | { text: string; picture: { src: string; width: number; height: number } };

const GUIDES: Array<{ device: string; steps: Step[]; note?: string }> = [
  {
    device: "iPhone, iPad (Safari)",
    steps: [
      {
        text: "Mở BreadTrans bằng Safari, bấm biểu tượng bên trái ô địa chỉ (hoặc nút ⋯).",
        picture: { src: "/install/iphone-1.png", width: 300, height: 48 },
      },
      {
        text: "Chọn “Chia sẻ”. Máy có sẵn nút Chia sẻ ở thanh dưới thì bấm luôn nút đó.",
        picture: { src: "/install/iphone-2.png", width: 300, height: 112 },
      },
      {
        text: "Chọn “Thêm vào Màn hình chính”. Không thấy thì bấm “Xem thêm” hoặc kéo xuống.",
        picture: { src: "/install/iphone-3.png", width: 300, height: 70 },
      },
      {
        text: "Để “Mở dưới dạng ứng dụng web” đang bật, rồi bấm “Thêm”.",
        picture: { src: "/install/iphone-4.png", width: 300, height: 198 },
      },
    ],
    note: "Tên mục có thể khác đôi chút theo phiên bản iOS. Lần đầu mở từ màn hình chính, bạn có thể phải đăng nhập lại.",
  },
  {
    device: "Điện thoại Android (Chrome)",
    steps: [
      "Mở BreadTrans bằng Chrome.",
      "Bấm nút ⋮ ở góc trên.",
      "Chọn “Cài đặt ứng dụng” hoặc “Thêm vào màn hình chính”.",
      "Bấm “Cài đặt”.",
    ],
  },
  {
    device: "Máy tính (Chrome, Edge)",
    steps: [
      { text: "Bấm nút “Cài đặt” ở cuối thanh địa chỉ.", picture: { src: "/install/may-tinh-1.png", width: 402, height: 150 } },
      { text: "Trong hộp hiện ra, bấm “Tiếp theo”.", picture: { src: "/install/may-tinh-2.png", width: 446, height: 320 } },
      "Làm theo hộp thoại tiếp theo để hoàn tất.",
    ],
    note: "Ảnh chụp trên Chrome. Không thấy nút thì mở menu trình duyệt, tìm mục cài trang này thành ứng dụng.",
  },
];

/** One folded section: the page stays short, the reader opens the device in hand. */
function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 [&::-webkit-details-marker]:hidden">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{title}</h2>
        <ChevronDown size={20} aria-hidden="true" className="shrink-0 text-slate-500 transition-transform group-open:rotate-180 dark:text-slate-400" />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}

/** The account page's "Cài ứng dụng": the install button when the browser has one, and the steps by device. */
export function InstallGuide() {
  const platform = useInstallPlatform();
  const standalone = useStandalone();

  return (
    <section className="space-y-6 animate-in fade-in duration-200" aria-labelledby="heading-install">
      <div>
        <h1 id="heading-install" className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100 tracking-tight">
          Cài ứng dụng
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Thêm BreadTrans vào màn hình chính để mở nhanh. Không cần kho ứng dụng; khi học vẫn cần mạng.
        </p>
      </div>

      {standalone ? (
        <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">Bạn đang mở BreadTrans bằng bản đã cài.</p>
      ) : platform === "prompt" ? (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void promptInstall()}
            className="min-h-11 rounded-xl bg-blue-600 px-5 text-sm font-bold text-white hover:bg-blue-700 cursor-pointer"
          >
            Cài ngay
          </button>
          <p className="text-sm text-slate-600 dark:text-slate-400">Trình duyệt sẽ hỏi lại trước khi cài.</p>
        </div>
      ) : (
        <p className="text-sm text-slate-700 dark:text-slate-300">
          Mở mục ứng với thiết bị của bạn. Đang mở trong Facebook hay Zalo thì mở lại bằng Safari hoặc Chrome.
        </p>
      )}

      <div className="max-w-xl divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {GUIDES.map((guide) => (
          <Fold key={guide.device} title={guide.device}>
            <ol className="list-decimal space-y-1 pl-5 text-sm leading-6 text-slate-700 dark:text-slate-300">
              {guide.steps.map((step) =>
                typeof step === "string" ? (
                  <li key={step}>{step}</li>
                ) : (
                  <li key={step.text}>
                    {step.text}
                    <Image
                      src={step.picture.src}
                      width={step.picture.width}
                      height={step.picture.height}
                      alt={`Ảnh minh hoạ, chỗ cần bấm được khoanh đỏ: ${step.text}`}
                      className="my-2 h-auto max-w-full rounded-lg border border-slate-200 dark:border-slate-700"
                      unoptimized
                    />
                  </li>
                ),
              )}
            </ol>
            {guide.note && <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{guide.note}</p>}
          </Fold>
        ))}
        <Fold title="Gỡ ứng dụng">
          <ul className="list-disc space-y-1 pl-5 text-sm leading-6 text-slate-700 dark:text-slate-300">
          <li>iPhone, iPad: giữ biểu tượng BreadTrans rồi chọn mục xoá.</li>
          <li>Android: giữ biểu tượng BreadTrans rồi chọn “Gỡ cài đặt” hoặc xoá khỏi màn hình chính.</li>
          <li>Máy tính Windows: mở Start, bấm chuột phải vào BreadTrans, chọn “Uninstall” (Gỡ cài đặt).</li>
          <li>Hoặc mở edge://apps (Edge) hay chrome://apps (Chrome) rồi gỡ BreadTrans từ đó.</li>
        </ul>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Gỡ xong vẫn cài lại được. Tài khoản và kết quả học lưu trên máy chủ nên không mất.
          </p>
        </Fold>
      </div>
    </section>
  );
}
