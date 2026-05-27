import React from "react";
import { createRoot } from "react-dom/client";
import { Activity, Camera, CircleStop, Play, Signal, Timer } from "lucide-react";
import { useRppgSession } from "./hooks/useRppgSession.js";
import { CameraPreview } from "./components/CameraPreview.jsx";
import { ChunkTable } from "./components/ChunkTable.jsx";
import { MetricCard } from "./components/MetricCard.jsx";
import { QualityIndicator } from "./components/QualityIndicator.jsx";
import "./styles.css";

function App() {
  const {
    videoRef,
    status,
    error,
    reading,
    chunks,
    metrics,
    final,
    quality,
    startSession,
    stopSession
  } = useRppgSession();

  const isRunning = status === "running";

  return (
    <main className="app-shell">
      <section className="topbar">
        <div>
          <p className="eyebrow">Near real-time rPPG</p>
          <h1>Contactless vitals session</h1>
        </div>
        <button className={isRunning ? "danger" : "primary"} onClick={isRunning ? stopSession : startSession}>
          {isRunning ? <CircleStop size={18} /> : <Play size={18} />}
          {isRunning ? "Stop" : "Start 60s Scan"}
        </button>
      </section>

      {error && <div className="alert">{error}</div>}

      <section className="workspace">
        <CameraPreview videoRef={videoRef} status={status} />

        <aside className="vitals-panel">
          <div className="timer">
            <Timer size={20} />
            <span>{formatDuration(metrics.elapsedSec)} / 01:00</span>
          </div>

          <div className="vitals-grid">
            <MetricCard label="Heart Rate" value={formatBpm(reading.hr)} unit="BPM" icon={<Activity size={20} />} />
            <MetricCard label="Respiration" value={formatBpm(reading.rr)} unit="BPM" icon={<Signal size={20} />} />
          </div>

          <QualityIndicator quality={quality} confidence={reading.confidence} />

          <div className="metrics-grid">
            <MetricCard label="FPS" value={metrics.effectiveFps.toFixed(1)} />
            <MetricCard label="Latency" value={Math.round(metrics.avgLatencyMs)} unit="ms" />
            <MetricCard label="Frame time" value={Math.round(metrics.avgFrameProcessingMs)} unit="ms" />
            <MetricCard label="Skipped" value={metrics.skippedFrames} />
          </div>
        </aside>
      </section>

      <section className="results-layout">
        <ChunkTable chunks={chunks} />

        <div className="final-panel">
          <div className="section-title">
            <Camera size={18} />
            <h2>Final estimate</h2>
          </div>
          {final ? (
            <div className="final-grid">
              <MetricCard label="Overall HR" value={formatBpm(final.hr)} unit="BPM" />
              <MetricCard label="Overall RR" value={formatBpm(final.rr)} unit="BPM" />
              <MetricCard label="Confidence" value={final.confidence ?? "--"} />
              <MetricCard label="Samples" value={final.samples} />
            </div>
          ) : (
            <p className="empty-state">Final results will appear when the 60-second session completes.</p>
          )}
        </div>
      </section>
    </main>
  );
}

function formatBpm(value) {
  return Number.isFinite(value) ? Math.round(value) : "--";
}

function formatDuration(seconds = 0) {
  const safeSeconds = Math.min(60, Math.max(0, Math.floor(seconds)));
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

createRoot(document.getElementById("root")).render(<App />);
