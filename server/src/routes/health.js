import { Router } from "express";

export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  res.json({
    ok: true,
    provider: process.env.WISE_AI_API_KEY ? "wiseai-sdk-proxy" : "local-rppg",
    wiseAiProxyConfigured: Boolean(process.env.WISE_AI_API_KEY),
    timestamp: new Date().toISOString()
  });
});
