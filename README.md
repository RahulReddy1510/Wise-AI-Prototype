# Near Real-Time rPPG Integration

Production-style prototype for webcam-based HR/RR estimation over a 60-second session. The app captures live camera input incrementally, runs WiseAI WebSDK vitals inference in near real time, uses a worker for runtime quality/performance telemetry, and returns continuous vitals, chunk summaries, final estimates, and runtime metrics.

The app uses the supplied WiseAI browser SDK for live webcam vitals. The backend exposes a small proxy so the API key remains server-side while the SDK can call `/resolve-model`, `/stream`, and `/file`.

## Folder Structure

```text
.
|-- client
|   |-- src
|   |   |-- components
|   |   |-- hooks
|   |   |-- lib
|   |   `-- workers
|   |-- public
|   |   |-- wiseai-loader.js
|   |   `-- wiseai-sdk
|   `-- vite.config.js
|-- server
|   `-- src
|       |-- routes
|       |-- services
|       |   `-- providers
|       `-- utils
|-- docs
|   |-- architecture.md
|   |-- sample-output.json
|   `-- verification.md
|-- .env.example
`-- package.json
```

## Execution Order

1. Install dependencies:

```bash
npm install
```

2. Create environment config:

```bash
cp .env.example .env
```

3. Set backend configuration:

```bash
WISE_AI_API_KEY=<your-key>
CLIENT_ORIGIN=http://localhost:5173
PORT=8080
VITE_WISEAI_PROXY_URL=http://localhost:8080/wiseai-proxy
VITE_WISEAI_METHOD=wiseai
```

4. Start the full stack locally:

```bash
npm run dev
```

5. Open the app:

```text
http://localhost:5173
```

6. Start a scan, keep the face centered, and stay still for 60 seconds. Chunk estimates appear every 5 seconds; final HR/RR estimates appear at completion.

## Architecture

```mermaid
flowchart LR
  Camera["WebRTC camera"] --> Worker["Frame worker"]
  Worker --> UI["React UI metrics + quality"]
  Camera --> SDK["WiseAI browser SDK"]
  SDK --> Proxy["Express WiseAI proxy"]
  Proxy --> API["WiseAI cloud vitals API"]
  API --> SDK
  SDK --> Aggregator["Chunk and final aggregation"]
  Aggregator --> UI
```

Key implementation points:

- `client/public/wiseai-sdk/` contains the supplied SDK bundle.
- `client/src/hooks/useRppgSession.js` starts the SDK live stream, listens for `vitals`, `faceDetected`, and `streamReset`, and owns the 60-second session state.
- `client/src/workers/frameWorker.js` runs lightweight quality/performance analysis off the UI thread.
- `client/src/lib/frameScheduler.js` throttles metrics capture to 5 FPS and tracks dropped frames.
- `server/src/routes/wiseAiProxy.js` forwards SDK requests to the WiseAI/VitalLens endpoints with `WISE_AI_API_KEY`.
- `server/src/routes/vitalsSocket.js` and the local rPPG provider remain available as an integration fallback/reference path.

## Wise AI Integration

The SDK is loaded from `/wiseai-sdk/wiseai-sdk.browser.js` and instantiated with:

```js
new WiseAI({
  method: "wiseai",
  proxyUrl: "http://localhost:8080/wiseai-proxy",
  waveformMode: "incremental",
  overrideFpsTarget: 5
});
```

The proxy keeps `WISE_AI_API_KEY` off the client and forwards:

- `GET /wiseai-proxy/resolve-model`
- `POST /wiseai-proxy/stream`
- `POST /wiseai-proxy/file`

SDK `vitals` events are normalized into HR, RR, confidence, chunk rows, and final session output.

## Runtime Metrics

The UI reports:

- Effective FPS
- Average and p95 end-to-end latency
- Average and p95 backend frame processing time
- Dropped/skipped frames
- Signal confidence and quality flags

Quality flags include:

- `NO_FACE`
- `POOR_LIGHTING`
- `EXCESSIVE_MOTION`
- `LOW_SHARPNESS`

## Sample Output

See [docs/sample-output.json](docs/sample-output.json) for the expected session-complete payload shape, including chunk-level BPM, final BPM, and metrics.

## AI Tool Usage

AI was used to accelerate architecture planning, SDK surface inspection, implementation scaffolding, real-time pipeline design, failure-case review, and verification checklist generation. The final implementation was still validated through local builds, endpoint checks, browser smoke tests, and SDK proxy model resolution.

## Deployment

### Frontend on Vercel

Set the project root to `client`.

```bash
npm install
npm run build
```

Environment:

```text
VITE_WISEAI_PROXY_URL=https://<backend-host>/wiseai-proxy
VITE_WISEAI_METHOD=wiseai
```

### Backend on Render or Railway

Set the project root to `server`.

```bash
npm install
npm start
```

Environment:

```text
PORT=8080
CLIENT_ORIGIN=https://<frontend-host>
WISE_AI_API_KEY=<secret>
```

Use HTTPS/WSS in production. Browsers require secure origins for camera access outside localhost.

## Limitations and Failure Cases

This is a prototype, not a medical device. rPPG can fail under low light, large head motion, occlusion, heavy compression, makeup, unusual camera exposure, or unstable frame rates. The local estimator is intended as a runnable integration fallback; production accuracy should use a validated SDK/model and device-specific calibration.

The app degrades gracefully by lowering confidence, showing quality flags, skipping weak frames from final aggregation, and keeping capture throttled so the UI remains responsive.
