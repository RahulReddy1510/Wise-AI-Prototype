export function robustAverage(items) {
  const normalized = items
    .map((item) => (typeof item === "number" ? { value: item, weight: 1 } : item))
    .filter((item) => Number.isFinite(item?.value));

  if (!normalized.length) return null;

  const sorted = normalized.toSorted((a, b) => a.value - b.value);
  const trim = sorted.length >= 8 ? Math.floor(sorted.length * 0.15) : 0;
  const trimmed = sorted.slice(trim, sorted.length - trim);
  const weightSum = trimmed.reduce((sum, item) => sum + (item.weight ?? 1), 0);
  const value = trimmed.reduce((sum, item) => sum + item.value * (item.weight ?? 1), 0) / weightSum;

  return Math.round(value * 10) / 10;
}
