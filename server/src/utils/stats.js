export class RunningStats {
  constructor(limit = 600) {
    this.limit = limit;
    this.values = [];
  }

  push(value) {
    if (!Number.isFinite(value)) return;
    this.values.push(value);
    if (this.values.length > this.limit) this.values.shift();
  }

  mean() {
    if (!this.values.length) return 0;
    return this.values.reduce((sum, value) => sum + value, 0) / this.values.length;
  }

  percentile(p) {
    if (!this.values.length) return 0;
    const sorted = [...this.values].sort((a, b) => a - b);
    const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
    return sorted[index];
  }
}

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
