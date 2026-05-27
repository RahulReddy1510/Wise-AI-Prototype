# Architecture Notes

## Session Flow

1. React requests webcam access through `navigator.mediaDevices.getUserMedia`.
2. A capture scheduler creates `ImageBitmap` frames at 5 FPS.
3. The WiseAI browser SDK receives the live stream and emits incremental `vitals` events.
4. The SDK calls the Express proxy for `/resolve-model`, `/stream`, and `/file`; the proxy attaches the API key server-side.
5. A Web Worker runs in parallel for quality and performance telemetry.
6. React aggregates SDK readings into frame-level display, 5-second chunk estimates, and a final 60-second estimate.

## Aggregation Logic

SDK readings are retained with confidence and quality metadata. Chunk estimates use weighted robust averages, trimming outliers when there are enough samples. The final estimate excludes the first 8 seconds when possible to avoid startup transients and filters very low-confidence readings.

## Performance Strategy

The browser avoids blocking the UI thread by moving resize, ROI, JPEG encoding, and quality checks into a worker. Capture is backpressured: if the worker is still processing the previous frame, the scheduler records a dropped frame instead of queueing unbounded work. WiseAI SDK inference runs independently on the live media stream.

The backend keeps per-session memory bounded by aggregating simple reading objects and maintaining rolling provider samples for the local fallback.

## Production Hardening

- Store API keys only in backend environment variables.
- Add authentication for scan sessions.
- Add server-side rate limits and max payload size enforcement at the WebSocket layer.
- Persist anonymized session summaries only when consent and retention policy are explicit.
- Add device/browser compatibility checks before scan start.
