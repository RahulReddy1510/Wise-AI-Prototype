import { nanoid } from "nanoid";
import { z } from "zod";
import { VitalsSession } from "../services/VitalsSession.js";
import { createVitalsProvider } from "../services/providers.js";

const frameSchema = z.object({
  type: z.literal("frame"),
  clientFrameId: z.number(),
  capturedAt: z.number(),
  width: z.number(),
  height: z.number(),
  image: z.string().optional(),
  roi: z.object({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
    mean: z.object({
      r: z.number(),
      g: z.number(),
      b: z.number()
    })
  }),
  quality: z.object({
    brightness: z.number(),
    motion: z.number(),
    sharpness: z.number(),
    facePresent: z.boolean(),
    score: z.number(),
    flags: z.array(z.string())
  }),
  clientMetrics: z.object({
    captureMs: z.number(),
    workerMs: z.number(),
    droppedFrames: z.number()
  })
});

export function handleVitalsSocket(ws) {
  const session = new VitalsSession({
    id: nanoid(10),
    provider: createVitalsProvider(),
    durationSec: 60,
    chunkSec: 5
  });

  ws.send(JSON.stringify({ type: "session_started", sessionId: session.id }));

  ws.on("message", async (raw) => {
    const receivedAt = performance.now();
    let parsed;

    try {
      parsed = frameSchema.parse(JSON.parse(raw.toString()));
    } catch (error) {
      ws.send(JSON.stringify({ type: "error", code: "BAD_FRAME", message: "Invalid frame payload" }));
      return;
    }

    try {
      const result = await session.ingestFrame(parsed, receivedAt);
      ws.send(JSON.stringify(result));

      if (result.type === "session_complete") {
        ws.close(1000, "session complete");
      }
    } catch (error) {
      ws.send(JSON.stringify({ type: "error", code: "PROCESSING_ERROR", message: error.message }));
    }
  });

  ws.on("close", () => {
    session.close();
  });
}
