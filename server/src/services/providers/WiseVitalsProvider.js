export class WiseVitalsProvider {
  constructor({ endpoint, apiKey, fallback }) {
    this.name = "wise-ai";
    this.endpoint = endpoint;
    this.apiKey = apiKey;
    this.fallback = fallback;
  }

  async estimate(frame, context) {
    try {
      const response = await fetch(this.endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          sessionId: context.sessionId,
          frameId: frame.clientFrameId,
          capturedAt: frame.capturedAt,
          image: frame.image,
          roi: frame.roi,
          quality: frame.quality
        }),
        signal: AbortSignal.timeout(1800)
      });

      if (!response.ok) {
        throw new Error(`Wise AI returned ${response.status}`);
      }

      const data = await response.json();
      return normalizeWiseResponse(data);
    } catch (error) {
      const fallbackResult = await this.fallback.estimate(frame, context);
      return {
        ...fallbackResult,
        provider: "local-rppg-fallback",
        providerWarning: error.message
      };
    }
  }
}

function normalizeWiseResponse(data) {
  const hr = data.hr ?? data.heartRate ?? data.vitals?.heart_rate?.value ?? null;
  const rr = data.rr ?? data.respirationRate ?? data.vitals?.respiratory_rate?.value ?? null;
  const confidence = data.confidence ?? data.signalQuality ?? data.vitals?.confidence ?? null;

  return {
    provider: "wise-ai",
    hr,
    rr,
    confidence,
    raw: data
  };
}
