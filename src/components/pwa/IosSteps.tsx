import { Share, SquarePlus } from "lucide-react";

/** Adding to the home screen on iPhone and iPad: two taps, each with the button's own picture. */
export function IosSteps() {
  return (
    <div className="text-sm text-slate-700 dark:text-slate-300">
      <ol className="space-y-2">
        <li className="flex items-center gap-2">
          <Share size={22} className="shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <span>1. Bấm nút Chia sẻ của trình duyệt.</span>
        </li>
        <li className="flex items-center gap-2">
          <SquarePlus size={22} className="shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <span>2. Chọn “Thêm vào Màn hình chính”.</span>
        </li>
      </ol>
      <p className="mt-2 text-slate-600 dark:text-slate-400">Không thấy nút Chia sẻ thì bấm biểu tượng bên trái ô địa chỉ hoặc nút ⋯ trước.</p>
    </div>
  );
}
