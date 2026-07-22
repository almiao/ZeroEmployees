import type { AftersalesCaseDefinition, CustomerServiceLine } from "../shared/aftersales/types";
import type { ShiftTicketProfile } from "./types";
import { DeepSeekError, deepSeekErrorFromResponse, normalizeDeepSeekError } from "./deepseekErrors";
import { aiTraceHeaders, createAiTraceId, responseTraceId } from "./aiTrace";

export const CUSTOMER_AI_ENDPOINT = "/api/v05/customer";

export interface CustomerAiReply {
  readonly text: string;
  readonly source: "deepseek";
  readonly model: string;
}

function stableHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function buildCustomerAiRequest(
  scenario: AftersalesCaseDefinition,
  profile: ShiftTicketProfile,
  conversation: readonly CustomerServiceLine[],
) {
  const body = {
    environment: {
      service: "澜川科技售后",
      channel: "在线会话",
      subject: scenario.title,
    },
    customer: {
      name: scenario.customer,
      role: profile.customerRole,
      goal: profile.customerGoal,
    },
    conversation: conversation
      .filter((line) => line.speaker === "customer" || line.speaker === "owner")
      .map((line) => ({ speaker: line.speaker, text: line.text })),
  };
  return { inputHash: stableHash(JSON.stringify(body)), ...body };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function requestCustomerAiReply(
  scenario: AftersalesCaseDefinition,
  profile: ShiftTicketProfile,
  conversation: readonly CustomerServiceLine[],
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<CustomerAiReply> {
  const request = buildCustomerAiRequest(scenario, profile, conversation);
  const traceId = createAiTraceId();
  try {
    const response = await fetcher(CUSTOMER_AI_ENDPOINT, {
      method: "POST",
      headers: aiTraceHeaders(traceId),
      body: JSON.stringify(request),
      signal,
    });
    if (!response.ok) throw await deepSeekErrorFromResponse(response, traceId);
    const payload = await response.json();
    const resolvedTraceId = responseTraceId(response, payload, traceId);
    if (!isRecord(payload) || payload.inputHash !== request.inputHash
      || typeof payload.model !== "string" || !payload.model.trim()
      || !isRecord(payload.reply) || typeof payload.reply.text !== "string"
      || !payload.reply.text.trim() || payload.reply.text.length > 500) {
      throw new DeepSeekError("invalid_model_output", undefined, resolvedTraceId);
    }
    return { text: payload.reply.text.trim(), source: "deepseek", model: payload.model };
  } catch (error) {
    if (signal.aborted) throw error;
    throw normalizeDeepSeekError(error, traceId);
  }
}
