"use client";

import Image from "next/image";

import { IosSteps } from "@/components/pwa/IosSteps";
import { promptInstall, useInstallPlatform, useStandalone } from "@/lib/pwa/useInstall";

type Step = string | { text: string; picture: { src: string; width: number; height: number } };

const GUIDES: Array<{ device: string; steps: Step[]; note?: string }> = [
  {
    device: "iPhone, iPad (Safari)",
    steps: [
      "Mở BreadTrans bằng Safari.",
      "Bấm nút Chia sẻ (ô vuông có mũi tên lên). Không thấy thì bấm nút ⋯ trước.",
      "Kéo xuống, chọn “Thêm vào MH chính”.",
      "Bấm “Thêm”.",
    ],
    note: "Lần đầu mở từ màn hình chính, bạn có thể phải đăng nhập lại.",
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
      ) : platform === "ios" ? (
        <IosSteps />
      ) : (
        <p className="text-sm text-slate-700 dark:text-slate-300">
          Làm theo các bước ứng với thiết bị của bạn. Đang mở trong Facebook hay Zalo thì mở lại bằng Safari hoặc Chrome.
        </p>
      )}

      <div className="max-w-xl divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {GUIDES.map((guide) => (
          <div key={guide.device} className="py-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{guide.device}</h2>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-6 text-slate-700 dark:text-slate-300">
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
          </div>
        ))}
      </div>

      <div className="max-w-xl">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Gỡ ứng dụng</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-700 dark:text-slate-300">
          <li>iPhone, iPad: giữ biểu tượng BreadTrans rồi chọn mục xoá.</li>
          <li>Android: giữ biểu tượng BreadTrans rồi chọn “Gỡ cài đặt” hoặc xoá khỏi màn hình chính.</li>
          <li>Máy tính Windows: mở Start, bấm chuột phải vào BreadTrans, chọn “Uninstall” (Gỡ cài đặt).</li>
          <li>Hoặc mở edge://apps (Edge) hay chrome://apps (Chrome) rồi gỡ BreadTrans từ đó.</li>
        </ul>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Gỡ xong vẫn cài lại được. Tài khoản và kết quả học lưu trên máy chủ nên không mất.
        </p>
      </div>
    </section>
  );
}
