import { SERVICE_MANUAL } from "../v04/manual";
import type { AftersalesCaseDefinition } from "../v04/types";
import { localPlanFor, manualClause } from "./content";
import type { CopilotFact, CopilotPlan, CopilotTurnSuggestion, PlaybookPage, ShiftTicketProfile } from "./types";

export const COPILOT_ENDPOINT = "/api/v05/copilot";

function stableHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function buildCopilotRequest(
  scenario: AftersalesCaseDefinition,
  profile: ShiftTicketProfile,
  playbook: readonly PlaybookPage[],
  revealedFacts: readonly CopilotFact[],
) {
  const clause = manualClause(profile.manualClauseId);
  const body = {
    case: {
      id: scenario.id,
      customer: scenario.customer,
      title: scenario.title,
      facts: revealedFacts,
    },
    manual: {
      version: SERVICE_MANUAL.version,
      clause: clause ? { id: clause.id, title: clause.title, text: clause.text } : null,
    },
    playbook: playbook.map((page) => ({ id: page.id, sentence: page.sentence })),
  };
  return { inputHash: stableHash(JSON.stringify(body)), ...body };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validText(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

function localSuggestion(profile: ShiftTicketProfile, facts: readonly CopilotFact[]): CopilotTurnSuggestion {
  return {
    replyDraft: "收到，我先核对当前订单和已经提交的材料，再回复您下一步安排。",
    replyPurpose: "确认已经受理，避免在资料不足时提前承诺最终方案。",
    nextCheck: profile.recommendedCheck,
    manualClauseId: profile.manualClauseId,
    citedFactIds: facts.slice(0, 2).map((fact) => fact.id),
    source: "local_fallback",
  };
}

function parseSuggestion(
  value: unknown,
  profile: ShiftTicketProfile,
  facts: readonly CopilotFact[],
): CopilotTurnSuggestion | null {
  if (!isRecord(value) || !isRecord(value.suggestion)) return null;
  const suggestion = value.suggestion;
  const expectedKeys = ["replyDraft", "replyPurpose", "nextCheck", "manualClauseId", "citedFactIds"];
  if (Object.keys(suggestion).length !== expectedKeys.length || expectedKeys.some((key) => !Object.hasOwn(suggestion, key))) return null;
  const factIds = new Set(facts.map((fact) => fact.id));
  if (
    !validText(suggestion.replyDraft, 320)
    || !validText(suggestion.replyPurpose, 180)
    || !validText(suggestion.nextCheck, 180)
    || suggestion.manualClauseId !== profile.manualClauseId
    || !Array.isArray(suggestion.citedFactIds)
    || suggestion.citedFactIds.length === 0
    || suggestion.citedFactIds.length > 5
    || suggestion.citedFactIds.some((id) => typeof id !== "string" || !factIds.has(id))
    || typeof value.model !== "string"
    || !value.model.trim()
  ) return null;
  return {
    replyDraft: suggestion.replyDraft.trim(),
    replyPurpose: suggestion.replyPurpose.trim(),
    nextCheck: suggestion.nextCheck.trim(),
    manualClauseId: profile.manualClauseId,
    citedFactIds: suggestion.citedFactIds as string[],
    source: "ai",
    model: value.model,
  };
}

export async function requestCopilotSuggestion(
  scenario: AftersalesCaseDefinition,
  profile: ShiftTicketProfile,
  playbook: readonly PlaybookPage[],
  revealedFacts: readonly CopilotFact[],
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<CopilotTurnSuggestion> {
  const fallback = localSuggestion(profile, revealedFacts);
  const request = buildCopilotRequest(scenario, profile, playbook, revealedFacts);
  try {
    const response = await fetcher(COPILOT_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      signal,
    });
    if (!response.ok) return fallback;
    const payload = await response.json();
    if (!isRecord(payload) || payload.inputHash !== request.inputHash) return fallback;
    return parseSuggestion(payload, profile, revealedFacts) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Temporary adapter for the pre-workbench V0.5 screen. */
export async function requestCopilotPlan(
  scenario: AftersalesCaseDefinition,
  profile: ShiftTicketProfile,
  playbook: readonly PlaybookPage[],
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<CopilotPlan> {
  const facts: readonly CopilotFact[] = scenario.transcript.map((line, index) => ({
    id: `${scenario.id}-fact-${index + 1}`,
    source: line.speaker,
    text: line.text,
  }));
  const suggestion = await requestCopilotSuggestion(scenario, profile, playbook, facts, signal, fetcher);
  return {
    ...localPlanFor(scenario, profile),
    summary: suggestion.replyDraft,
    nextCheck: suggestion.nextCheck,
    manualClauseId: suggestion.manualClauseId,
    citedFactIds: suggestion.citedFactIds,
    source: suggestion.source,
    model: suggestion.model,
  };
}
