import { RunningStats, robustAverage } from "../utils/stats.js";

export class VitalsSession {
  constructor({ id, provider, durationSec, chunkSec }) {
    this.id = id;
    this.provider = provider;
    this.durationSec = durationSec;
    this.chunkSec = chunkSec;
    this.startedAt = null;
    this.lastChunkIndex = -1;
    this.readings = [];
    this.chunks = [];
    this.latency = new RunningStats();
    this.frameTime = new RunningStats();
    this.frames = 0;
    this.skippedFrames = 0;
  }

  async ingestFrame(frame, receivedAt) {
    const processingStart = performance.now();
    this.startedAt ??= frame.capturedAt;
    this.frames += 1;

    if (frame.quality.score < 0.3) {
      this.skippedFrames += 1;
    }

    const providerResult = await this.provider.estimate(frame, { sessionId: this.id });
    const processingMs = performance.now() - processingStart;
    const latencyMs = performance.now() - receivedAt + frame.clientMetrics.captureMs + frame.clientMetrics.workerMs;
    const elapsedSec = Math.max(0, (frame.capturedAt - this.startedAt) / 1000);

    this.latency.push(latencyMs);
    this.frameTime.push(processingMs);

    const reading = {
      elapsedSec,
      frameId: frame.clientFrameId,
      hr: cleanBpm(providerResult.hr),
      rr: cleanBpm(providerResult.rr),
      confidence: clamp(providerResult.confidence ?? frame.quality.score, 0, 1),
      quality: frame.quality,
      provider: providerResult.provider,
      providerWarning: providerResult.providerWarning,
      processingMs,
      latencyMs
    };

    this.readings.push(reading);
    const chunk = this.maybeBuildChunk(elapsedSec);
    const metrics = this.metrics(elapsedSec);

    if (elapsedSec >= this.durationSec) {
      return {
        type: "session_complete",
        reading,
        chunk,
        final: this.finalEstimate(),
        metrics
      };
    }

    return {
      type: "frame_result",
      reading,
      chunk,
      metrics
    };
  }

  maybeBuildChunk(elapsedSec) {
    const chunkIndex = Math.floor(elapsedSec / this.chunkSec);
    if (chunkIndex <= this.lastChunkIndex || elapsedSec < this.chunkSec) {
      return null;
    }

    const start = chunkIndex * this.chunkSec - this.chunkSec;
    const end = chunkIndex * this.chunkSec;
    const readings = this.readings.filter((reading) => reading.elapsedSec >= start && reading.elapsedSec < end);
    const chunk = summarizeReadings(readings, start, end);

    this.lastChunkIndex = chunkIndex;
    this.chunks.push(chunk);
    return chunk;
  }

  finalEstimate() {
    const stableReadings = this.readings.filter((reading) => reading.elapsedSec >= 8 && reading.confidence >= 0.35);
    return summarizeReadings(stableReadings.length ? stableReadings : this.readings, 0, this.durationSec);
  }

  metrics(elapsedSec) {
    return {
      elapsedSec,
      framesProcessed: this.frames,
      skippedFrames: this.skippedFrames,
      effectiveFps: elapsedSec > 0 ? this.frames / elapsedSec : 0,
      avgLatencyMs: this.latency.mean(),
      p95LatencyMs: this.latency.percentile(95),
      avgFrameProcessingMs: this.frameTime.mean(),
      p95FrameProcessingMs: this.frameTime.percentile(95)
    };
  }

  close() {}
}

function summarizeReadings(readings, startSec, endSec) {
  const validHr = readings.filter((reading) => reading.hr).map(weightedBpm("hr"));
  const validRr = readings.filter((reading) => reading.rr).map(weightedBpm("rr"));
  const confidence = robustAverage(readings.map((reading) => reading.confidence));

  return {
    startSec,
    endSec,
    hr: robustAverage(validHr),
    rr: robustAverage(validRr),
    confidence,
    samples: readings.length
  };
}

function weightedBpm(key) {
  return (reading) => ({
    value: reading[key],
    weight: Math.max(0.15, reading.confidence)
  });
}

function cleanBpm(value) {
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 10) / 10;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
