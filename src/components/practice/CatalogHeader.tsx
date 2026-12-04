/**
 * The heading of a practice list: title, one line, and how many items are
 * done. Same shape as the Flashcard page; no hero card.
 */
export function CatalogHeader({
  title,
  description,
  done,
  total,
  unit,
}: {
  title: string;
  description: string;
  done: number;
  /** Null when the catalog total is unknown: only the number done is shown. */
  total: number | null;
  /** What is counted, e.g. "bài". */
  unit: string;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{title}</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{description}</p>
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Đã xong{" "}
        <strong className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
          {total === null ? done : `${done}/${total}`}
        </strong>{" "}
        {unit}
      </p>
    </header>
  );
}
