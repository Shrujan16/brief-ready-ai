import { createServerFn } from "@tanstack/react-start";
import { GatewayError } from "@lovable.dev/ai-gateway";
import { z } from "zod";

import { analyseWithAi } from "./analyze-request.server";
import {
  MAX_REQUEST_LENGTH,
  fallbackAnalysis,
  sanitizeAnalysis,
  type AnalysisResult,
} from "./brief";

const InputSchema = z.object({
  text: z.string().trim().min(1).max(MAX_REQUEST_LENGTH),
});

/** "analyze-request": reviews a client request. The request is never stored or logged. */
export const analyzeRequest = createServerFn({ method: "POST" })
  .inputValidator((data) => InputSchema.parse(data))
  .handler(async ({ data }): Promise<AnalysisResult> => {
    try {
      const raw = await analyseWithAi(data.text);
      return { analysis: sanitizeAnalysis(data.text, raw), source: "ai" };
    } catch (error) {
      console.error(
        "analyze-request: AI analysis failed, using basic checks:",
        error instanceof GatewayError ? error.code : "invalid_output",
      );
      return { analysis: fallbackAnalysis(data.text), source: "basic" };
    }
  });
