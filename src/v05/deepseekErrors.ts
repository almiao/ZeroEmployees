export type DeepSeekErrorCode =
  | "not_configured"
  | "authentication_failed"
  | "insufficient_balance"
  | "rate_limited"
  | "invalid_model_output"
  | "upstream_timeout"
  | "upstream_error"
  | "network_error";

const USER_MESSAGES: Readonly<Record<DeepSeekErrorCode, string>> = {
  not_configured: "DeepSeek 尚未配置。请设置 DEEPSEEK_API_KEY 并重启服务。",
  authentication_failed: "DeepSeek 密钥无效，请检查 DEEPSEEK_API_KEY 后重启服务。",
  insufficient_balance: "DeepSeek 账户余额不足，充值后再重试。",
  rate_limited: "DeepSeek 请求达到限速，请稍后重试。",
  invalid_model_output: "DeepSeek 返回内容未通过校验，请重试。",
  upstream_timeout: "DeepSeek 响应超时，请重试。",
  upstream_error: "DeepSeek 服务暂时不可用，请重试。",
  network_error: "无法连接 DeepSeek 服务，请检查网络后重试。",
};

const RETRYABLE_CODES = new Set<DeepSeekErrorCode>([
  "rate_limited",
  "invalid_model_output",
  "upstream_timeout",
  "upstream_error",
  "network_error",
]);

export class DeepSeekError extends Error {
  readonly code: DeepSeekErrorCode;
  readonly retryable: boolean;
  readonly traceId: string | null;

  constructor(code: DeepSeekErrorCode, message = USER_MESSAGES[code], traceId: string | null = null) {
    super(message);
    this.name = "DeepSeekError";
    this.code = code;
    this.retryable = RETRYABLE_CODES.has(code);
    this.traceId = traceId;
  }
}

function knownCode(value: unknown): value is DeepSeekErrorCode {
  return typeof value === "string" && Object.hasOwn(USER_MESSAGES, value);
}

export async function deepSeekErrorFromResponse(response: Response, fallbackTraceId: string | null = null): Promise<DeepSeekError> {
  const payload = await response.json().catch(() => null) as unknown;
  const headerTraceId = response.headers.get("x-trace-id");
  const payloadTraceId = typeof payload === "object" && payload !== null && "traceId" in payload
    ? (payload as { traceId?: unknown }).traceId
    : null;
  const traceId = typeof headerTraceId === "string" && headerTraceId
    ? headerTraceId
    : typeof payloadTraceId === "string" && payloadTraceId ? payloadTraceId : fallbackTraceId;
  if (typeof payload === "object" && payload !== null && "code" in payload) {
    const code = (payload as { code?: unknown }).code;
    if (knownCode(code)) return new DeepSeekError(code, USER_MESSAGES[code], traceId);
  }
  if (typeof payload === "object" && payload !== null && "error" in payload) {
    const error = (payload as { error?: unknown }).error;
    if (typeof error === "object" && error !== null && "code" in error) {
      const code = (error as { code?: unknown }).code;
      if (knownCode(code)) return new DeepSeekError(code, USER_MESSAGES[code], traceId);
    }
  }
  if (response.status === 401) return new DeepSeekError("authentication_failed", USER_MESSAGES.authentication_failed, traceId);
  if (response.status === 402) return new DeepSeekError("insufficient_balance", USER_MESSAGES.insufficient_balance, traceId);
  if (response.status === 429) return new DeepSeekError("rate_limited", USER_MESSAGES.rate_limited, traceId);
  if (response.status === 504) return new DeepSeekError("upstream_timeout", USER_MESSAGES.upstream_timeout, traceId);
  return new DeepSeekError("upstream_error", USER_MESSAGES.upstream_error, traceId);
}

export function normalizeDeepSeekError(error: unknown, traceId: string | null = null): DeepSeekError {
  if (error instanceof DeepSeekError) return error;
  return new DeepSeekError("network_error", USER_MESSAGES.network_error, traceId);
}

export function formatDeepSeekError(error: unknown): string {
  const normalized = normalizeDeepSeekError(error);
  return normalized.traceId
    ? `${normalized.message} 追踪编号：${normalized.traceId}`
    : normalized.message;
}
