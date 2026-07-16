import type { ReplyLessonDraft } from "./replyTeachingCatalog";
import type { ReplyLessonProvider } from "./review";
import type {
  CaseReviewTarget,
  CaseSimulation,
  ScenarioDefinition,
  TranscriptLine,
} from "./types";

export const REPLY_LESSON_PROMPT_VERSION = "reply-lessons-v1";
export const REPLY_LESSON_ENDPOINT = "/api/v03/reply-lessons";
export const REPLY_LESSON_PROVIDER_ID = "openai-compatible-chat-completions";

export type ReplyLessonFailureCategory =
  | "cancelled"
  | "invalid_response"
  | "not_configured"
  | "provider_error"
  | "rate_limited"
  | "safety_authored_only"
  | "timeout";

interface ReplyLessonFactInput {
  readonly id: string;
  readonly source: string;
  readonly visibleText: string;
}

export interface ReplyLessonGenerationRequest {
  readonly inputHash: string;
  readonly target: CaseReviewTarget;
  readonly caseContext: {
    readonly customer: string;
    readonly title: string;
  };
  readonly selectedReply: string;
  readonly conversationAvailableAtReply: readonly TranscriptLine[];
  readonly factsKnownAtReply: readonly ReplyLessonFactInput[];
  readonly laterReviewEvidence: {
    readonly facts: readonly ReplyLessonFactInput[];
    readonly outcomeSummary: string;
    readonly customerReply: string;
  };
}

export interface ReplyLessonSnapshot {
  readonly snapshotId: string;
  readonly providerId: string;
  readonly model: string;
  readonly promptVersion: typeof REPLY_LESSON_PROMPT_VERSION;
  readonly inputHash: string;
  readonly latencyMs: number;
  readonly target: CaseReviewTarget;
  readonly drafts: readonly ReplyLessonDraft[];
}

export class ReplyLessonGenerationError extends Error {
  constructor(readonly category: ReplyLessonFailureCategory) {
    super(category);
    this.name = "ReplyLessonGenerationError";
  }
}

function stableHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function factInput(fact: CaseSimulation["knownFacts"][number]): ReplyLessonFactInput {
  return { id: fact.id, source: fact.source, visibleText: fact.visibleText };
}

export function buildReplyLessonGenerationRequest(
  run: CaseSimulation,
  scenario: ScenarioDefinition,
  transcriptLineId: string,
): ReplyLessonGenerationRequest {
  if (run.scenarioId !== scenario.id) throw new Error("reply lesson case does not match its scenario");
  const lineIndex = run.transcript.findIndex((line) => line.id === transcriptLineId);
  const selectedLine = run.transcript[lineIndex];
  if (lineIndex < 0 || selectedLine?.speaker !== "vera") {
    throw new Error("reply lesson target must be a completed Euler reply");
  }

  const requestWithoutHash = {
    target: { scenarioId: run.scenarioId, transcriptLineId },
    caseContext: { customer: scenario.customer, title: scenario.title },
    selectedReply: selectedLine.text,
    conversationAvailableAtReply: run.transcript.slice(0, lineIndex + 1).map((line) => ({ ...line })),
    // The current simulation stores the complete decision-time fact set, but
    // does not timestamp individual facts inside the authored opening chat.
    // Earlier replies therefore rely only on the transcript prefix; exposing
    // the full fact set there would let a rewrite know later opening messages.
    factsKnownAtReply: transcriptLineId === `${run.scenarioId}-decision`
      ? run.knownFacts.map(factInput)
      : [],
    laterReviewEvidence: {
      facts: run.revealedFacts.map(factInput),
      outcomeSummary: run.outcome.summary,
      customerReply: run.outcome.customerReply,
    },
  };

  return {
    inputHash: stableHash(JSON.stringify(requestWithoutHash)),
    ...requestWithoutHash,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validText(value: unknown, maximum: number): value is string {
  if (typeof value !== "string") return false;
  const text = value.trim();
  if (!text || text.length > maximum) return false;
  if (/[<>]/.test(text) || /```|\[[^\]]+\]\(/.test(text)) return false;
  if (/(小本本|模型判断|系统提示|提示词)/.test(text)) return false;
  return true;
}

function parseDraft(value: unknown): ReplyLessonDraft | undefined {
  if (!isRecord(value)) return undefined;
  const { idSuffix, label, coachingPoint, revisedText } = value;
  if (
    typeof idSuffix !== "string"
    || !/^ai-[a-f0-9]{8}-[12]$/.test(idSuffix)
    || !validText(label, 32)
    || !validText(coachingPoint, 160)
    || !validText(revisedText, 320)
  ) return undefined;
  return {
    idSuffix,
    label: label.trim(),
    coachingPoint: coachingPoint.trim(),
    revisedText: revisedText.trim(),
  };
}

function parseSnapshot(
  value: unknown,
  request: ReplyLessonGenerationRequest,
): ReplyLessonSnapshot {
  if (!isRecord(value) || !Array.isArray(value.drafts)) {
    throw new ReplyLessonGenerationError("invalid_response");
  }
  const drafts = value.drafts.map(parseDraft);
  const revisedTexts = drafts.map((draft) => draft?.revisedText.normalize("NFKC"));
  if (
    typeof value.snapshotId !== "string"
    || !value.snapshotId.trim()
    || value.providerId !== REPLY_LESSON_PROVIDER_ID
    || typeof value.model !== "string"
    || !value.model.trim()
    || value.promptVersion !== REPLY_LESSON_PROMPT_VERSION
    || value.inputHash !== request.inputHash
    || typeof value.latencyMs !== "number"
    || !Number.isFinite(value.latencyMs)
    || value.latencyMs < 0
    || drafts.length !== 2
    || drafts.some((draft) => !draft)
    || new Set(revisedTexts).size !== drafts.length
  ) throw new ReplyLessonGenerationError("invalid_response");

  return {
    snapshotId: value.snapshotId,
    providerId: value.providerId,
    model: value.model,
    promptVersion: REPLY_LESSON_PROMPT_VERSION,
    inputHash: request.inputHash,
    latencyMs: value.latencyMs,
    target: { ...request.target },
    drafts: drafts as ReplyLessonDraft[],
  };
}

function statusCategory(status: number, code: unknown): ReplyLessonFailureCategory {
  if (code === "not_configured") return "not_configured";
  if (code === "safety_authored_only") return "safety_authored_only";
  if (code === "rate_limited" || code === "upstream_rate_limited") return "rate_limited";
  if (code === "timeout" || code === "upstream_timeout") return "timeout";
  if (status === 409) return "safety_authored_only";
  if (status === 429) return "rate_limited";
  if (status === 504) return "timeout";
  if (status === 503) return "not_configured";
  return "provider_error";
}

export async function requestReplyLessonSnapshot(
  request: ReplyLessonGenerationRequest,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<ReplyLessonSnapshot> {
  let response: Response;
  try {
    response = await fetcher(REPLY_LESSON_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      signal,
    });
  } catch (error) {
    if (signal.aborted || (error instanceof DOMException && error.name === "AbortError")) {
      throw new ReplyLessonGenerationError("cancelled");
    }
    throw new ReplyLessonGenerationError("provider_error");
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ReplyLessonGenerationError(response.ok ? "invalid_response" : "provider_error");
  }
  if (!response.ok) {
    throw new ReplyLessonGenerationError(statusCategory(
      response.status,
      isRecord(payload) ? payload.code : undefined,
    ));
  }
  return parseSnapshot(payload, request);
}

export function createReplyLessonSnapshotProvider(
  snapshot: ReplyLessonSnapshot,
): ReplyLessonProvider {
  return {
    id: `${snapshot.providerId}:${snapshot.snapshotId}`,
    getDrafts: (target) => target.scenarioId === snapshot.target.scenarioId
      && target.transcriptLineId === snapshot.target.transcriptLineId
      ? snapshot.drafts
      : [],
  };
}

export function replyLessonFailureCopy(category: ReplyLessonFailureCategory): string {
  if (category === "cancelled") return "上一次生成已停止，固定候选仍可正常使用。";
  if (category === "not_configured") return "AI 尚未配置，固定候选仍可正常使用。";
  if (category === "safety_authored_only") return "安全场景暂时只使用经过验证的固定候选。";
  if (category === "rate_limited") return "即时建议请求较多，固定候选仍可正常使用。";
  if (category === "timeout") return "即时建议生成超时，固定候选仍可正常使用。";
  return "即时建议暂时不可用，固定候选仍可正常使用。";
}
