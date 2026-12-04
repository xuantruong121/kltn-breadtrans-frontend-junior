/**
 * Cards on a practice list show only a description of their own: a sentence
 * that two or more items share tells them apart from nothing, so it is dropped
 * from all of them. Pure.
 */
export function dropRepeatedDescriptions<T extends { description?: string | null }>(
  items: T[],
): (T & { description?: string })[] {
  const keyOf = (item: T) => item.description?.trim().toLocaleLowerCase("vi-VN") ?? "";
  const seen = new Map<string, number>();
  for (const item of items) seen.set(keyOf(item), (seen.get(keyOf(item)) ?? 0) + 1);
  return items.map((item) => ({
    ...item,
    description: keyOf(item) && seen.get(keyOf(item)) === 1 ? item.description!.trim() : undefined,
  }));
}
