// Statistik sederhana (mean + persentil nearest-rank) — selaras dengan metode analisis di proposal (p50/p95/p99).

export function percentile(sortedAsc, p) {
  if (!sortedAsc.length) return null;
  const rank = Math.ceil((p / 100) * sortedAsc.length);
  return sortedAsc[Math.min(sortedAsc.length - 1, Math.max(0, rank - 1))];
}

export class Sampler {
  constructor(maxSamples = 2000) {
    this.max = maxSamples;
    this.values = [];
  }
  add(value) {
    if (!Number.isFinite(value)) return;
    this.values.push(value);
    if (this.values.length > this.max) this.values.shift();
  }
  summary() {
    const n = this.values.length;
    if (!n) return { n: 0, mean: null, p50: null, p95: null, p99: null, max: null };
    const sorted = [...this.values].sort((a, b) => a - b);
    const mean = sorted.reduce((a, b) => a + b, 0) / n;
    return {
      n,
      mean: Math.round(mean * 10) / 10,
      p50: percentile(sorted, 50),
      p95: percentile(sorted, 95),
      p99: percentile(sorted, 99),
      max: sorted[n - 1],
    };
  }
}
