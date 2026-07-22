import { DeepSeekError, deepSeekErrorFromResponse, normalizeDeepSeekError } from "./deepseekErrors";
import { aiTraceHeaders, createAiTraceId, responseTraceId } from "./aiTrace";

export const DEEPSEEK_STATUS_ENDPOINT = "/api/v05/deepseek-status";

export interface DeepSeekStatus {
  readonly provider: "deepseek";
  readonly model: string;
}

export async function requestDeepSeekStatus(
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<DeepSeekStatus> {
  const traceId = createAiTraceId();
  try {
    const response = await fetcher(DEEPSEEK_STATUS_ENDPOINT, { method: "GET", headers: aiTraceHeaders(traceId), signal });
    if (!response.ok) throw await deepSeekErrorFromResponse(response, traceId);
    const payload = await response.json() as unknown;
    const resolvedTraceId = responseTraceId(response, payload, traceId);
    if (typeof payload !== "object" || payload === null
      || !("provider" in payload) || payload.provider !== "deepseek"
      || !("model" in payload) || typeof payload.model !== "string" || !payload.model.trim()) {
      throw new DeepSeekError("invalid_model_output", undefined, resolvedTraceId);
    }
    return { provider: "deepseek", model: payload.model };
  } catch (error) {
    if (signal.aborted) throw error;
    throw normalizeDeepSeekError(error, traceId);
  }
}
