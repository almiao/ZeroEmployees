import { describe, expect, it } from "vitest";
import { deepSeekErrorFromResponse, formatDeepSeekError } from "./deepseekErrors";

describe("V0.5 DeepSeek trace errors", () => {
  it("preserves the server trace id in the user-visible diagnostic message", async () => {
    const traceId = "v05-test-trace-1234";
    const error = await deepSeekErrorFromResponse(new Response(JSON.stringify({
      code: "invalid_model_output",
      traceId,
    }), {
      status: 502,
      headers: { "x-trace-id": traceId },
    }));

    expect(error).toMatchObject({ code: "invalid_model_output", traceId, retryable: true });
    expect(formatDeepSeekError(error)).toContain(`追踪编号：${traceId}`);
  });
});
