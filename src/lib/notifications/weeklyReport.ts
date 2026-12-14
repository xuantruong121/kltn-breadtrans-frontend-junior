/** The Monday report: which week a notification is about, and how its numbers read. */

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const pad = (value: number) => String(value).padStart(2, "0");

/** The type is "weekly_report:<Monday>", so reports sent before the dialog open it too. */
export function weeklyReportWeek(item: { type?: string | null }): string | null {
  const [kind, week] = String(item.type ?? "").split(":");
  return kind === "weekly_report" && DAY.test(week ?? "") ? week : null;
}

/** "?report=2026-12-14", where a click on the browser notification lands. */
export function weekFromSearch(search: string): string | null {
  const week = new URLSearchParams(search).get("report");
  return week && DAY.test(week) ? week : null;
}

export function scoreDelta(average: number | null, previous: number | null): string | null {
  if (average === null || previous === null) return null;
  if (average === previous) return "bằng tuần trước";
  return average > previous ? `tăng ${average - previous} điểm` : `giảm ${previous - average} điểm`;
}

/** "T2 07/12", the Vietnam day whatever the device's time zone. */
export function reportDayText(iso: string): string {
  const day = new Date(new Date(iso).getTime() + VN_OFFSET_MS);
  return `${WEEKDAY[day.getUTCDay()]} ${pad(day.getUTCDate())}/${pad(day.getUTCMonth() + 1)}`;
}
