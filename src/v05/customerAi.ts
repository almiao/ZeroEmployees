import type { CaseConversationLine, CaseSpec } from "../shared/caseSpec/types";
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
  caseSpec: CaseSpec,
  conversation: readonly CaseConversationLine[],
) {
  const nextCustomerTurn = conversation.filter(({ speaker }) => speaker === "customer").length;
  const nextMaterials = caseSpec.evidence
    .filter((evidence) => evidence.disclosure.channel === "customer"
      && evidence.disclosure.turn === nextCustomerTurn)
    .map((evidence) => ({ id: evidence.id, source: evidence.source, content: evidence.content }));
  const body = {
    environment: {
      service: "凌讯科技售后",
      channel: caseSpec.card.channel,
      subject: caseSpec.card.title,
    },
    customer: {
      name: caseSpec.card.customer.split(/[，,]/)[0].trim(),
      role: `${caseSpec.projections.qianmian.visible}。开场陈述：${caseSpec.opening.customerSays}`,
      goal: caseSpec.card.publicSummary,
      boundary: caseSpec.projections.qianmian.boundary,
      nextMaterials,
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
  caseSpec: CaseSpec,
  conversation: readonly CaseConversationLine[],
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<CustomerAiReply> {
  const request = buildCustomerAiRequest(caseSpec, conversation);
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
