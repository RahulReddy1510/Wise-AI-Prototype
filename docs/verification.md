# Verification Checklist

Local test URL:

```text
http://localhost:5173
```

Backend health:

```text
http://localhost:8080/health
```

## Requirement Matrix

| Requirement | Status | Evidence |
| --- | --- | --- |
| 60-second on-device camera session | Pass | `SESSION_SECONDS = 60`; WebRTC `getUserMedia`; timer completes session after 60 seconds. |
| Real-time HR estimate | Pass | WiseAI SDK `vitals` event normalized from `vitals.heart_rate.value`. |
| Real-time RR estimate | Pass | WiseAI SDK `vitals` event normalized from `vitals.respiratory_rate.value`. |
| Full-session HR/RR | Pass | Final robust weighted average after 60 seconds, excluding startup/low-confidence readings when possible. |
| Chunk-level BPM | Pass | 5-second chunks via `CHUNK_SECONDS = 5`; shown in the chunk table. |
| Incremental processing | Pass | `setVideoStream`, `startVideoStream`, SDK `vitals` listener, and worker metrics run while the camera stream is active. |
| WiseAI SDK integration | Pass | SDK loaded from `client/public/wiseai-sdk`; backend proxy resolves `vitallens-2.0`. |
| Runtime metrics | Pass | FPS, latency, frame time, skipped frames, confidence, and quality flags displayed. |
| Failure handling | Pass | Handles camera failure, SDK stream reset, no face, poor lighting, motion, and low sharpness flags. |
| Deployment readiness | Pass | Vercel frontend and Render/Railway backend instructions in README. |
| AI usage disclosure | Pass | README includes AI tool usage note. |

## Verified Commands

```bash
npm run build --workspace client
```

Expected result: Vite production build succeeds.

```bash
Invoke-RestMethod -Uri http://localhost:8080/health
```

Expected result: `ok: true`, `provider: wiseai-sdk-proxy`, `wiseAiProxyConfigured: true`.

```bash
Invoke-RestMethod -Uri http://localhost:8080/wiseai-proxy/resolve-model
```

Expected result: `resolved_model: vitallens-2.0` with supported vitals including HR and RR.

Browser smoke test:

- App loads at `http://localhost:5173`
- No Vite error overlay
- `document.documentElement.dataset.wiseaiSdk === "ready"`
- Start button is visible

## Manual Camera Test

1. Start the app with `npm run dev`.
2. Open `http://localhost:5173`.
3. Click `Start 60s Scan`.
4. Allow camera access.
5. Keep face centered and minimize motion.
6. Confirm HR/RR update during the scan.
7. Confirm chunk rows appear every 5 seconds.
8. Confirm final HR/RR appears after 60 seconds.

Automated browser checks cannot fully validate physiological accuracy because they do not provide a real face, controlled lighting, or reference HR/RR device. Accuracy should be validated against a pulse oximeter or chest strap under stable lighting.

## Demo Quality Expectations

For a normal seated adult demo, HR often lands in the 55-100 BPM range and RR often lands around 12-20 BPM. Values far below that range, such as RR near 3-6 BPM, usually indicate poor respiratory signal quality, unstable lighting/motion, camera frame-rate issues, or a scan that needs to be repeated. Re-run the scan after improving lighting, keeping the face still, and closing CPU-heavy apps.
