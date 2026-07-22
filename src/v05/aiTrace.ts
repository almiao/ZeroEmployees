const TRACE_ID_PATTERN = /^[a-zA-Z0-9_-]{8,80}$/;

export function createAiTraceId(): string {
  const randomId = globalThis.crypto?.randomUUID?.();
  if (randomId) return `v05-${randomId}`;
  return `v05-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
}

export function validAiTraceId(value: unknown): value is string {
  return typeof value === "string" && TRACE_ID_PATTERN.test(value);
}

export function aiTraceHeaders(traceId: string): HeadersInit {
  return {
    "content-type": "application/json",
    "x-trace-id": traceId,
  };
}

export function responseTraceId(response: Response, payload: unknown, fallback: string): string {
  const headerTraceId = response.headers.get("x-trace-id");
  if (validAiTraceId(headerTraceId)) return headerTraceId;
  if (typeof payload === "object" && payload !== null && "traceId" in payload) {
    const payloadTraceId = (payload as { traceId?: unknown }).traceId;
    if (validAiTraceId(payloadTraceId)) return payloadTraceId;
  }
  return fallback;
}
