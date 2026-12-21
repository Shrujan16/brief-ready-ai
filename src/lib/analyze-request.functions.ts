import { createServerFn } from "@tanstack/react-start";
import { GatewayError, PaymentRequiredError, RateLimitError } from "@lovable.dev/ai-gateway";
import { z } from "zod";

import { analyseWithAi } from "./analyze-request.server";
import {
  MAX_REQUEST_LENGTH,
  fallbackAnalysis,
  sanitizeAnalysis,
  type AnalysisResult,
  type FallbackReason,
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
      // Only a real failure lands here: the gateway refused or dropped the call, or the
      // model's answer was not usable JSON. Log the error code only, never the request text.
      const reason: FallbackReason =
        error instanceof RateLimitError || (error instanceof GatewayError && error.httpStatus === 429)
          ? "rate_limited"
          : error instanceof PaymentRequiredError ||
              (error instanceof GatewayError && error.httpStatus === 402)
            ? "payment_required"
            : "unavailable";
      console.error(
        "analyze-request: AI analysis failed, using basic checks:",
        error instanceof GatewayError ? `${error.code} (HTTP ${error.httpStatus ?? "n/a"})` : "invalid_output",
      );
      return { analysis: fallbackAnalysis(data.text), source: "basic", reason };
    }
  });
