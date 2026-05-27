import { Router } from "express";
import express from "express";

const WISEAI_FILE_ENDPOINT = process.env.WISE_AI_FILE_ENDPOINT || "https://api.rouast.com/vitallens-v3/file";
const WISEAI_STREAM_ENDPOINT = process.env.WISE_AI_STREAM_ENDPOINT || "https://api.rouast.com/vitallens-v3/stream";
const WISEAI_RESOLVE_MODEL_ENDPOINT =
  process.env.WISE_AI_RESOLVE_MODEL_ENDPOINT || "https://api.rouast.com/vitallens-v3/resolve-model";

export const wiseAiProxyRouter = Router();

wiseAiProxyRouter.get("/resolve-model", async (req, res) => {
  const url = new URL(WISEAI_RESOLVE_MODEL_ENDPOINT);
  if (req.query.model) {
    url.searchParams.set("model", String(req.query.model));
  }

  await forward(req, res, url.toString(), {
    method: "GET"
  });
});

wiseAiProxyRouter.post("/stream", expressRaw(), async (req, res) => {
  await forward(req, res, WISEAI_STREAM_ENDPOINT, {
    method: "POST",
    body: req.body,
    headers: copyWiseAiHeaders(req)
  });
});

wiseAiProxyRouter.post("/file", expressJson(), async (req, res) => {
  await forward(req, res, WISEAI_FILE_ENDPOINT, {
    method: "POST",
    body: JSON.stringify(req.body),
    headers: {
      ...copyWiseAiHeaders(req),
      "content-type": "application/json"
    }
  });
});

async function forward(req, res, endpoint, options) {
  if (!process.env.WISE_AI_API_KEY) {
    res.status(500).json({ message: "WISE_AI_API_KEY is not configured on the backend." });
    return;
  }

  try {
    const response = await fetch(endpoint, {
      ...options,
      headers: {
        ...(options.headers || {}),
        "x-api-key": process.env.WISE_AI_API_KEY
      }
    });

    const contentType = response.headers.get("content-type") || "application/json";
    const body = await response.arrayBuffer();

    res.status(response.status);
    res.setHeader("content-type", contentType);
    res.send(Buffer.from(body));
  } catch (error) {
    res.status(502).json({
      message: "WiseAI upstream request failed.",
      detail: error instanceof Error ? error.message : String(error)
    });
  }
}

function copyWiseAiHeaders(req) {
  const headers = {};

  for (const [key, value] of Object.entries(req.headers)) {
    const lower = key.toLowerCase();
    if (lower.startsWith("x-") && lower !== "x-api-key" && value !== undefined) {
      headers[key] = Array.isArray(value) ? value.join(",") : String(value);
    }
  }

  if (req.headers["content-type"]) {
    headers["content-type"] = req.headers["content-type"];
  }

  return headers;
}

function expressRaw() {
  return express.raw({ type: "application/octet-stream", limit: "20mb" });
}

function expressJson() {
  return express.json({ limit: "20mb" });
}
