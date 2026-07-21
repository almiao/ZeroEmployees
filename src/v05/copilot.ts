import { SERVICE_MANUAL } from "../v04/manual";
import type { AftersalesCaseDefinition } from "../v04/types";
import { localPlanFor, manualClause } from "./content";
import type { CopilotPlan, PlaybookPage, ShiftTicketProfile } from "./types";

export const COPILOT_ENDPOINT = "/api/v05/copilot";

function stableHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function buildCopilotRequest(scenario: AftersalesCaseDefinition, profile: ShiftTicketProfile, playbook: readonly PlaybookPage[]) {
  const clause = manualClause(profile.manualClauseId);
  const body = {
    case: {
      id: scenario.id,
      customer: scenario.customer,
      title: scenario.title,
      facts: scenario.transcript.map((line, index) => ({ id: `${scenario.id}-fact-${index + 1}`, source: line.speaker, text: line.text })),
      allowedActions: scenario.routes.map((route) => route.action),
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

function parsePlan(value: unknown, scenario: AftersalesCaseDefinition, profile: ShiftTicketProfile): CopilotPlan | null {
  if (!isRecord(value) || !isRecord(value.plan)) return null;
  const plan = value.plan;
  const factIds = new Set(scenario.transcript.map((_, index) => `${scenario.id}-fact-${index + 1}`));
  const allowedActions = new Set(scenario.routes.map((route) => route.action));
  if (
    typeof plan.summary !== "string" || !plan.summary.trim() || plan.summary.length > 180
    || !["normal", "urgent", "critical"].includes(String(plan.urgency))
    || typeof plan.nextCheck !== "string" || !plan.nextCheck.trim() || plan.nextCheck.length > 160
    || typeof plan.recommendedAction !== "string" || !allowedActions.has(plan.recommendedAction as never)
    || plan.manualClauseId !== profile.manualClauseId
    || typeof plan.rationale !== "string" || !plan.rationale.trim() || plan.rationale.length > 240
    || !Array.isArray(plan.citedFactIds) || plan.citedFactIds.length === 0 || plan.citedFactIds.some((id) => typeof id !== "string" || !factIds.has(id))
    || typeof value.model !== "string" || !value.model.trim()
  ) return null;
  return {
    summary: plan.summary.trim(),
    urgency: plan.urgency as CopilotPlan["urgency"],
    nextCheck: plan.nextCheck.trim(),
    recommendedAction: plan.recommendedAction as CopilotPlan["recommendedAction"],
    manualClauseId: profile.manualClauseId,
    rationale: plan.rationale.trim(),
    citedFactIds: plan.citedFactIds as string[],
    source: "ai",
    model: value.model,
  };
}

export async function requestCopilotPlan(
  scenario: AftersalesCaseDefinition,
  profile: ShiftTicketProfile,
  playbook: readonly PlaybookPage[],
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<CopilotPlan> {
  const fallback = localPlanFor(scenario, profile);
  const request = buildCopilotRequest(scenario, profile, playbook);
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
    const parsed = parsePlan(payload, scenario, profile);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}
