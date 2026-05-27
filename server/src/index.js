import { config } from "dotenv";
import http from "node:http";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { WebSocketServer } from "ws";
import { healthRouter } from "./routes/health.js";
import { handleVitalsSocket } from "./routes/vitalsSocket.js";
import { wiseAiProxyRouter } from "./routes/wiseAiProxy.js";

config({ path: new URL("../../.env", import.meta.url) });
config();

const app = express();
const port = Number(process.env.PORT || 8080);
const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const allowedOrigins = new Set([clientOrigin, "http://localhost:5173", "http://localhost:5174"]);

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin) || /^http:\/\/localhost:\d+$/.test(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`Origin not allowed by CORS: ${origin}`));
    }
  })
);
app.use("/health", healthRouter);
app.use("/wiseai-proxy", wiseAiProxyRouter);
app.use(express.json({ limit: "1mb" }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/vitals/stream" });
wss.on("connection", handleVitalsSocket);

server.listen(port, () => {
  console.log(`rPPG backend listening on :${port}`);
});
