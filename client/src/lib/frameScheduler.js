export function createFrameScheduler({ video, targetFps, onFrame, onQuality, onError }) {
  const worker = new Worker(new URL("../workers/frameWorker.js", import.meta.url), { type: "module" });
  const intervalMs = 1000 / targetFps;
  let running = false;
  let inFlight = false;
  let timer = null;
  let frameId = 0;
  let droppedFrames = 0;

  worker.onmessage = (event) => {
    inFlight = false;
    const { type, payload, error } = event.data;

    if (type === "frame") {
      onQuality(payload.quality);
      onFrame({ type: "frame", ...payload });
      return;
    }

    if (type === "error") {
      onError(error);
    }
  };

  async function tick() {
    if (!running) return;

    if (inFlight) {
      droppedFrames += 1;
      schedule();
      return;
    }

    try {
      const started = performance.now();
      const bitmap = await createImageBitmap(video);
      inFlight = true;
      frameId += 1;
      worker.postMessage(
        {
          type: "process",
          frameId,
          capturedAt: performance.timeOrigin + performance.now(),
          captureMs: performance.now() - started,
          droppedFrames,
          bitmap
        },
        [bitmap]
      );
    } catch (error) {
      onError(error.message || "Frame capture failed.");
    } finally {
      schedule();
    }
  }

  function schedule() {
    if (!running) return;
    timer = setTimeout(tick, intervalMs);
  }

  return {
    start() {
      running = true;
      tick();
    },
    stop() {
      running = false;
      clearTimeout(timer);
      worker.terminate();
    }
  };
}
