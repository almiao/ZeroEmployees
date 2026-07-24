import { SERVICE_MANUAL } from "../shared/aftersales/manual";
import { standardOrderOperationContext } from "../shared/aftersales/orderOperations";
import type { CaseSpec } from "../shared/caseSpec/types";
import { manualClause } from "./content";
import { DeepSeekError, deepSeekErrorFromResponse, normalizeDeepSeekError } from "./deepseekErrors";
import { aiTraceHeaders, createAiTraceId, responseTraceId } from "./aiTrace";
import type { CopilotFact, CopilotTurnSuggestion, PlaybookPage, ShiftTicketProfile } from "./types";

export const COPILOT_ENDPOINT = "/api/v05/copilot";

export interface CopilotRuntimeContext {
  readonly currentMinute: number;
  readonly dueMinute: number;
  readonly responseTurns: number;
  readonly openedArtifactIds: readonly string[];
  readonly askedFollowUpIds: readonly string[];
  readonly citedClauseIds: readonly string[];
  readonly previousReply: string | null;
  readonly replyFeedback: string | null;
}

function stableHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function buildCopilotRequest(
  caseSpec: CaseSpec,
  profile: ShiftTicketProfile,
  playbook: readonly PlaybookPage[],
  revealedFacts: readonly CopilotFact[],
  runtime: CopilotRuntimeContext = {
    currentMinute: 0,
    dueMinute: profile.dueAt,
    responseTurns: 0,
    openedArtifactIds: [],
    askedFollowUpIds: [],
    citedClauseIds: [],
    previousReply: null,
    replyFeedback: null,
  },
) {
  const clause = manualClause(profile.manualClauseId);
  const body = {
    case: {
      id: caseSpec.id,
      customer: caseSpec.card.customer.split(/[，,]/)[0].trim(),
      title: caseSpec.card.title,
      facts: revealedFacts,
      scope: caseSpec.projections.oula.visible,
      boundary: caseSpec.projections.oula.boundary,
    },
    turn: runtime,
    manual: {
      version: SERVICE_MANUAL.version,
      clause: clause ? { id: clause.id, title: clause.title, text: clause.text } : null,
    },
    playbook: playbook.map((page) => ({
      id: page.id,
      title: page.title,
      sentence: page.sentence,
      problemKind: page.problemKind,
      action: page.action,
      requiredEvidence: page.requiredEvidence,
      manualClauseId: page.manualClauseId,
      autonomousSpendCap: page.autonomousSpendCap,
    })),
    operations: standardOrderOperationContext(caseSpec).map((operation) => ({
      id: operation.id,
      label: operation.label,
      description: operation.description,
      cost: operation.cost,
    })),
  };
  return { inputHash: stableHash(JSON.stringify(body)), ...body };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validText(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

function parseSuggestion(
  value: unknown,
  profile: ShiftTicketProfile,
  facts: readonly CopilotFact[],
  playbook: readonly PlaybookPage[],
  caseSpec: CaseSpec,
): CopilotTurnSuggestion | null {
  if (!isRecord(value) || !isRecord(value.suggestion)) return null;
  const suggestion = value.suggestion;
  const expectedKeys = [
    "replyDraft",
    "replyPurpose",
    "nextCheck",
    "recommendedOperationId",
    "actionReason",
    "manualClauseId",
    "citedFactIds",
    "citedPlaybookPageIds",
  ];
  if (Object.keys(suggestion).length !== expectedKeys.length || expectedKeys.some((key) => !Object.hasOwn(suggestion, key))) return null;
  const factIds = new Set(facts.map((fact) => fact.id));
  const pageIds = new Set(playbook.map((page) => page.id));
  const operation = standardOrderOperationContext(caseSpec)
    .find(({ id }) => id === suggestion.recommendedOperationId);
  if (
    !validText(suggestion.replyDraft, 500)
    || !validText(suggestion.replyPurpose, 240)
    || !validText(suggestion.nextCheck, 240)
    || !validText(suggestion.actionReason, 800)
    || !operation
    || suggestion.manualClauseId !== profile.manualClauseId
    || !Array.isArray(suggestion.citedFactIds)
    || suggestion.citedFactIds.length === 0
    || suggestion.citedFactIds.some((id) => typeof id !== "string" || !factIds.has(id))
    || !Array.isArray(suggestion.citedPlaybookPageIds)
    || suggestion.citedPlaybookPageIds.some((id) => typeof id !== "string" || !pageIds.has(id))
    || typeof value.model !== "string"
    || !value.model.trim()
  ) return null;
  return {
    replyDraft: suggestion.replyDraft.trim(),
    replyPurpose: suggestion.replyPurpose.trim(),
    nextCheck: suggestion.nextCheck.trim(),
    recommendedAction: operation.action,
    actionReason: suggestion.actionReason.trim(),
    manualClauseId: profile.manualClauseId,
    citedFactIds: suggestion.citedFactIds as string[],
    citedPlaybookPageIds: suggestion.citedPlaybookPageIds as string[],
    source: "deepseek",
    model: value.model,
  };
}

export async function requestCopilotSuggestion(
  caseSpec: CaseSpec,
  profile: ShiftTicketProfile,
  playbook: readonly PlaybookPage[],
  revealedFacts: readonly CopilotFact[],
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
  runtime?: CopilotRuntimeContext,
): Promise<CopilotTurnSuggestion> {
  const request = buildCopilotRequest(caseSpec, profile, playbook, revealedFacts, runtime);
  const traceId = createAiTraceId();
  try {
    const response = await fetcher(COPILOT_ENDPOINT, {
      method: "POST",
      headers: aiTraceHeaders(traceId),
      body: JSON.stringify(request),
      signal,
    });
    if (!response.ok) throw await deepSeekErrorFromResponse(response, traceId);
    const payload = await response.json();
    const resolvedTraceId = responseTraceId(response, payload, traceId);
    if (!isRecord(payload) || payload.inputHash !== request.inputHash) {
      throw new DeepSeekError("invalid_model_output", undefined, resolvedTraceId);
    }
    const suggestion = parseSuggestion(payload, profile, revealedFacts, playbook, caseSpec);
    if (!suggestion) throw new DeepSeekError("invalid_model_output", undefined, resolvedTraceId);
    return suggestion;
  } catch (error) {
    if (signal.aborted) throw error;
    throw normalizeDeepSeekError(error, traceId);
  }
}
