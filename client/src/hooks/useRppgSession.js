import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFrameScheduler } from "../lib/frameScheduler.js";
import { robustAverage } from "../lib/aggregation.js";

const SESSION_SECONDS = 60;
const CHUNK_SECONDS = 5;

const DEFAULT_METRICS = {
  elapsedSec: 0,
  framesProcessed: 0,
  skippedFrames: 0,
  effectiveFps: 0,
  avgLatencyMs: 0,
  p95LatencyMs: 0,
  avgFrameProcessingMs: 0,
  p95FrameProcessingMs: 0
};

const DEFAULT_READING = {
  hr: null,
  rr: null,
  confidence: 0,
  provider: "wiseai-sdk"
};

export function useRppgSession() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const schedulerRef = useRef(null);
  const wiseAiRef = useRef(null);
  const timerRef = useRef(null);
  const readingsRef = useRef([]);
  const nextChunkEndRef = useRef(CHUNK_SECONDS);
  const qualityRef = useRef(null);
  const frameMetricsRef = useRef({ latencies: [], frameTimes: [], frames: 0, skipped: 0, startedAt: 0 });

  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(DEFAULT_READING);
  const [quality, setQuality] = useState(null);
  const [chunks, setChunks] = useState([]);
  const [final, setFinal] = useState(null);
  const [metrics, setMetrics] = useState(DEFAULT_METRICS);

  const proxyUrl = useMemo(() => {
    return import.meta.env.VITE_WISEAI_PROXY_URL || "http://localhost:8080/wiseai-proxy";
  }, []);

  const stopSession = useCallback(() => {
    clearInterval(timerRef.current);
    timerRef.current = null;

    schedulerRef.current?.stop();
    schedulerRef.current = null;

    wiseAiRef.current?.stopVideoStream?.();
    wiseAiRef.current = null;

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setStatus((current) => (current === "complete" ? "complete" : "idle"));
  }, []);

  const completeSession = useCallback(() => {
    const finalEstimate = summarizeReadings(
      readingsRef.current.filter((item) => item.elapsedSec >= 8 && item.confidence >= 0.35),
      0,
      SESSION_SECONDS
    );

    stopSession();
    setFinal(finalEstimate.samples ? finalEstimate : summarizeReadings(readingsRef.current, 0, SESSION_SECONDS));
    setStatus("complete");
  }, [stopSession]);

  const updateFrameMetrics = useCallback((frame) => {
    const state = frameMetricsRef.current;
    const frameMs = frame.clientMetrics.workerMs;
    const latencyMs = frame.clientMetrics.captureMs + frame.clientMetrics.workerMs;

    state.frames += 1;
    state.skipped = frame.clientMetrics.droppedFrames;
    state.latencies.push(latencyMs);
    state.frameTimes.push(frameMs);

    if (state.latencies.length > 600) state.latencies.shift();
    if (state.frameTimes.length > 600) state.frameTimes.shift();

    const elapsedSec = (performance.now() - state.startedAt) / 1000;
    setMetrics({
      elapsedSec: Math.min(SESSION_SECONDS, elapsedSec),
      framesProcessed: state.frames,
      skippedFrames: state.skipped,
      effectiveFps: elapsedSec > 0 ? state.frames / elapsedSec : 0,
      avgLatencyMs: average(state.latencies),
      p95LatencyMs: percentile(state.latencies, 95),
      avgFrameProcessingMs: average(state.frameTimes),
      p95FrameProcessingMs: percentile(state.frameTimes, 95)
    });
  }, []);

  const startSession = useCallback(async () => {
    setStatus("starting");
    setError("");
    setReading(DEFAULT_READING);
    setQuality(null);
    setChunks([]);
    setFinal(null);
    setMetrics(DEFAULT_METRICS);

    readingsRef.current = [];
    nextChunkEndRef.current = CHUNK_SECONDS;
    qualityRef.current = null;
    frameMetricsRef.current = { latencies: [], frameTimes: [], frames: 0, skipped: 0, startedAt: performance.now() };

    try {
      const [WiseAI, stream] = await Promise.all([
        loadWiseAiSdk(),
        navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30 }
          },
          audio: false
        })
      ]);

      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();

      const wiseai = new WiseAI({
        method: import.meta.env.VITE_WISEAI_METHOD || "wiseai",
        proxyUrl,
        waveformMode: "incremental"
      });

      wiseAiRef.current = wiseai;

      wiseai.addEventListener("vitals", (result) => {
        const next = normalizeWiseAiResult(result);
        if (!next.hr && !next.rr) return;

        const elapsedSec = (performance.now() - frameMetricsRef.current.startedAt) / 1000;
        const sample = {
          ...next,
          elapsedSec,
          quality: qualityRef.current,
          provider: "wiseai-sdk"
        };

        readingsRef.current.push(sample);
        setReading(sample);

        const dueChunks = createDueChunks(readingsRef.current, nextChunkEndRef.current, elapsedSec);
        nextChunkEndRef.current = dueChunks.nextChunkEnd;

        if (dueChunks.chunks.length) {
          setChunks((current) => [...current, ...dueChunks.chunks]);
        }
      });

      wiseai.addEventListener("faceDetected", (face) => {
        if (!face) {
          setQuality((current) => ({
            ...(current || {}),
            facePresent: false,
            score: Math.min(current?.score ?? 0.25, 0.25),
            flags: [...new Set([...(current?.flags || []), "NO_FACE"])]
          }));
        }
      });

      wiseai.addEventListener("streamReset", (event) => {
        setError(event?.message || "WiseAI stream reset due to unstable network conditions.");
      });

      await wiseai.setVideoStream(stream, videoRef.current);
      wiseai.startVideoStream();

      schedulerRef.current = createFrameScheduler({
        video: videoRef.current,
        targetFps: 5,
        onFrame: updateFrameMetrics,
        onQuality: (nextQuality) => {
          qualityRef.current = nextQuality;
          setQuality(nextQuality);
        },
        onError: setError
      });
      schedulerRef.current.start();

      timerRef.current = setInterval(() => {
        const elapsedSec = (performance.now() - frameMetricsRef.current.startedAt) / 1000;
        setMetrics((current) => ({ ...current, elapsedSec: Math.min(SESSION_SECONDS, elapsedSec) }));
        if (elapsedSec >= SESSION_SECONDS) {
          completeSession();
        }
      }, 250);

      setStatus("running");
    } catch (cameraError) {
      setError(cameraError.message || "Unable to start WiseAI scan.");
      setStatus("idle");
      stopSession();
    }
  }, [completeSession, proxyUrl, stopSession, updateFrameMetrics]);

  useEffect(() => stopSession, [stopSession]);

  return {
    videoRef,
    status,
    error,
    reading,
    chunks,
    final,
    metrics,
    quality,
    startSession,
    stopSession
  };
}

function normalizeWiseAiResult(result) {
  const hrVital = result?.vitals?.heart_rate;
  const rrVital = result?.vitals?.respiratory_rate;
  const confidenceValues = [hrVital?.confidence, rrVital?.confidence].filter(Number.isFinite);

  return {
    hr: Number.isFinite(hrVital?.value) ? Math.round(hrVital.value * 10) / 10 : null,
    rr: Number.isFinite(rrVital?.value) ? Math.round(rrVital.value * 10) / 10 : null,
    confidence: confidenceValues.length ? average(confidenceValues) : 0,
    raw: result
  };
}

function loadWiseAiSdk() {
  if (window.WiseAI) {
    return Promise.resolve(window.WiseAI);
  }

  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      window.removeEventListener("wiseai-sdk-ready", onReady);
      reject(new Error("WiseAI SDK did not finish loading."));
    }, 10000);

    function onReady() {
      window.clearTimeout(timeout);
      if (window.WiseAI) {
        resolve(window.WiseAI);
      } else {
        reject(new Error("WiseAI SDK loaded without exporting WiseAI."));
      }
    }

    window.addEventListener("wiseai-sdk-ready", onReady, { once: true });
  });
}

function createDueChunks(readings, nextChunkEnd, elapsedSec) {
  const chunks = [];
  let cursor = nextChunkEnd;

  while (elapsedSec >= cursor) {
    const start = cursor - CHUNK_SECONDS;
    const chunkReadings = readings.filter((reading) => reading.elapsedSec >= start && reading.elapsedSec < cursor);

    if (chunkReadings.length) {
      chunks.push(summarizeReadings(chunkReadings, start, cursor));
    }

    cursor += CHUNK_SECONDS;
  }

  return { chunks, nextChunkEnd: cursor };
}

function summarizeReadings(readings, startSec, endSec) {
  const filtered = readings.filter((reading) => reading.confidence >= 0.2);
  const source = filtered.length ? filtered : readings;

  return {
    startSec,
    endSec,
    hr: robustAverage(source.filter((reading) => isValidHr(reading.hr)).map(weighted("hr"))),
    rr: robustAverage(source.filter((reading) => isValidRr(reading.rr)).map(weighted("rr"))),
    confidence: robustAverage(source.map((reading) => reading.confidence)),
    samples: source.length
  };
}

function isValidHr(value) {
  return Number.isFinite(value) && value >= 35 && value <= 220;
}

function isValidRr(value) {
  return Number.isFinite(value) && value >= 8 && value <= 40;
}

function weighted(key) {
  return (reading) => ({ value: reading[key], weight: Math.max(0.15, reading.confidence) });
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index];
}
