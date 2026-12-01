/**
 * Đăng nhập Google toàn trang rời khỏi web sang Google rồi quay lại, nên lựa chọn
 * "Ghi nhớ đăng nhập" phải được giữ qua lần chuyển hướng. Nó nằm trong
 * sessionStorage của tab đang đăng nhập và bị xoá ngay khi đọc.
 */
export const REMEMBER_CHOICE_KEY = "auth:remember";

type ChoiceStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): ChoiceStorage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

/** Ghi lựa chọn trước khi sang Google. Không có storage thì bỏ qua: khi đó coi là không ghi nhớ. */
export function saveRememberChoice(
  remember: boolean,
  storage: ChoiceStorage | null = browserStorage(),
): void {
  try {
    storage?.setItem(REMEMBER_CHOICE_KEY, remember ? "1" : "0");
  } catch {
    // Trình duyệt chặn storage: giữ mặc định không ghi nhớ.
  }
}

/** Đọc rồi xoá lựa chọn. Thiếu hoặc lạ thì là không ghi nhớ. */
export function takeRememberChoice(
  storage: ChoiceStorage | null = browserStorage(),
): boolean {
  try {
    const value = storage?.getItem(REMEMBER_CHOICE_KEY) ?? null;
    storage?.removeItem(REMEMBER_CHOICE_KEY);
    return value === "1";
  } catch {
    return false;
  }
}
