const PLACEHOLDER_ORIGIN = "http://safe-redirect.invalid";

/**
 * Đường dẫn sau đăng nhập hoặc đăng ký chỉ được nằm trong chính trang web.
 * Trình duyệt bỏ dấu tab, xuống dòng và đổi `\` thành `/` khi đọc URL, nên
 * `/\evil.com` và `/<tab>/evil.com` trở thành `//evil.com`, một địa chỉ ngoài.
 * Vì vậy hàm từ chối các ký tự đó, rồi dựng thử URL để chắc origin không đổi.
 */
export function getSafeRedirect(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.includes(":") || value.startsWith("/login")) return null;
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (char === "\\" || code < 0x20 || code === 0x7f) return null;
  }
  try {
    if (new URL(value, PLACEHOLDER_ORIGIN).origin !== PLACEHOLDER_ORIGIN) return null;
  } catch {
    return null;
  }
  return value;
}
