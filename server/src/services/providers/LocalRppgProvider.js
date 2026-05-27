import { estimateBpm } from "../../utils/signal.js";

export class LocalRppgProvider {
  constructor() {
    this.name = "local-rppg";
    this.samples = [];
  }

  async estimate(frame) {
    const t = frame.capturedAt / 1000;
    const { r, g, b } = frame.roi.mean;
    const chrom = 3 * r - 2 * g;
    const intensity = (r + g + b) / 3;

    this.samples.push({
      t,
      green: g,
      chrom,
      respirationProxy: intensity,
      quality: frame.quality.score
    });

    const cutoff = t - 35;
    while (this.samples.length && this.samples[0].t < cutoff) {
      this.samples.shift();
    }

    const hr = estimateBpm(this.samples, "chrom", { minBpm: 42, maxBpm: 180 });
    const rr = estimateBpm(this.samples, "respirationProxy", { minBpm: 6, maxBpm: 30 });
    const avgQuality = average(this.samples.slice(-20).map((sample) => sample.quality));

    return {
      provider: this.name,
      hr: hr?.bpm ?? null,
      rr: rr?.bpm ?? null,
      confidence: hr && rr ? Math.min(hr.confidence, rr.confidence, avgQuality) : avgQuality,
      signal: {
        hrConfidence: hr?.confidence ?? 0,
        rrConfidence: rr?.confidence ?? 0
      }
    };
  }
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
