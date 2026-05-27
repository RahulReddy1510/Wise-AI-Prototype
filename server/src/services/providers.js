import { LocalRppgProvider } from "./providers/LocalRppgProvider.js";
import { WiseVitalsProvider } from "./providers/WiseVitalsProvider.js";

export function createVitalsProvider() {
  const endpoint = process.env.WISE_AI_ENDPOINT;
  const mode = process.env.WISE_AI_PROVIDER || "auto";

  if (endpoint && mode !== "local") {
    return new WiseVitalsProvider({
      endpoint,
      apiKey: process.env.WISE_AI_API_KEY,
      fallback: new LocalRppgProvider()
    });
  }

  return new LocalRppgProvider();
}
