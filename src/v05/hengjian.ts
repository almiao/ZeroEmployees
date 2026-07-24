import type { ShiftTicket } from "./types";
import { standardOrderOperationContext } from "../shared/aftersales/orderOperations";
import { DeepSeekError, deepSeekErrorFromResponse, normalizeDeepSeekError } from "./deepseekErrors";
import { aiTraceHeaders, createAiTraceId, responseTraceId } from "./aiTrace";

export const HENGJIAN_ENDPOINT = "/api/v05/hengjian";

export interface HengjianJudgment {
  readonly outcomeId: string;
  readonly redLineHit: string | null;
  readonly citedEvidenceIds: readonly string[];
  readonly auditNote: string;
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

export function buildHengjianRequest(ticket: ShiftTicket) {
  if (ticket.status !== "decision_frozen" || !ticket.frozenDecision) {
    throw new Error(`${ticket.caseSpec.id} 尚未冻结，不能提交衡鉴。`);
  }
  const { caseSpec, frozenDecision, profile } = ticket;
  const frozenOperation = standardOrderOperationContext(caseSpec)
    .find(({ action }) => action === frozenDecision.action);
  if (!frozenOperation) throw new Error(`${caseSpec.id} 缺少冻结动作定义：${frozenDecision.action}`);
  const body = {
    case: {
      id: caseSpec.id,
      title: caseSpec.card.title,
      completion: caseSpec.sla.completion,
      truth: caseSpec.truth,
      visibleAfterFreeze: caseSpec.projections.hengjian.visibleAfterFreeze,
      evidence: caseSpec.evidence.map((item) => ({
        id: item.id,
        source: item.source,
        content: item.content,
        proves: item.proves,
        cannotProve: item.cannotProve,
      })),
      decisionTree: caseSpec.settlement.decisionTree,
      redlines: caseSpec.settlement.redlines,
      outcomes: caseSpec.settlement.outcomes.map((outcome) => ({
        id: outcome.id,
        name: outcome.name,
        match: outcome.match,
        grade: outcome.grade,
        customerResult: outcome.customerResult,
        spend: outcome.spend,
        penalties: outcome.penalties,
        impact: outcome.impact,
        reworkComplaintIncident: outcome.reworkComplaintIncident,
        riskFacts: outcome.riskFacts,
        plotTags: outcome.plotTags,
        dayEndAlert: outcome.dayEndAlert,
        auditBasis: outcome.auditBasis,
        auditNote: outcome.auditNote,
      })),
    },
    freeze: {
      action: frozenDecision.action,
      actionLabel: frozenOperation.label,
      actionDescription: frozenOperation.description,
      handledBy: frozenDecision.handledBy,
      frozenAt: frozenDecision.frozenAt,
      dueAt: profile.dueAt,
      conversation: frozenDecision.conversation,
      openedEvidenceIds: frozenDecision.openedEvidenceIds,
      citedClauseIds: frozenDecision.citedClauseIds,
    },
  };
  return { inputHash: stableHash(JSON.stringify(body)), ...body };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function requestHengjianJudgment(
  ticket: ShiftTicket,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<HengjianJudgment> {
  const request = buildHengjianRequest(ticket);
  const traceId = createAiTraceId();
  try {
    const response = await fetcher(HENGJIAN_ENDPOINT, {
      method: "POST",
      headers: aiTraceHeaders(traceId),
      body: JSON.stringify(request),
      signal,
    });
    if (!response.ok) throw await deepSeekErrorFromResponse(response, traceId);
    const payload = await response.json() as unknown;
    const resolvedTraceId = responseTraceId(response, payload, traceId);
    if (!isRecord(payload) || payload.inputHash !== request.inputHash
      || typeof payload.model !== "string" || !payload.model.trim()
      || !isRecord(payload.judgment)) {
      throw new DeepSeekError("invalid_model_output", undefined, resolvedTraceId);
    }
    const judgment = payload.judgment;
    const outcomeIds = new Set(ticket.caseSpec.settlement.outcomes.map(({ id }) => id));
    const evidenceIds = new Set(ticket.caseSpec.evidence.map(({ id }) => id));
    if (typeof judgment.outcomeId !== "string" || !outcomeIds.has(judgment.outcomeId)
      || (judgment.redLineHit !== null && (typeof judgment.redLineHit !== "string" || !judgment.redLineHit.trim()))
      || !Array.isArray(judgment.citedEvidenceIds)
      || judgment.citedEvidenceIds.length === 0
      || judgment.citedEvidenceIds.some((id) => typeof id !== "string" || !evidenceIds.has(id))
      || typeof judgment.auditNote !== "string" || !judgment.auditNote.trim() || judgment.auditNote.length > 1_000) {
      throw new DeepSeekError("invalid_model_output", undefined, resolvedTraceId);
    }
    return {
      outcomeId: judgment.outcomeId,
      redLineHit: judgment.redLineHit === null ? null : judgment.redLineHit.trim(),
      citedEvidenceIds: [...new Set(judgment.citedEvidenceIds as string[])],
      auditNote: judgment.auditNote.trim(),
      source: "deepseek",
      model: payload.model,
    };
  } catch (error) {
    if (signal.aborted) throw error;
    throw normalizeDeepSeekError(error, traceId);
  }
}
