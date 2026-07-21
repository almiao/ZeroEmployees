import type { AftersalesCaseDefinition, CustomerServiceLine, EvidenceKind } from "../v04/types";
import {
  askFollowUp,
  availableArtifacts,
  initialVerification,
  type VerificationState,
} from "../v04/verification";
import { verificationSpecForScenario } from "../v04/verificationContent";
import type { CopilotFact, CopilotTurnSuggestion } from "./types";

export interface OwnerWorkflowState {
  readonly verification: VerificationState;
  readonly conversation: readonly CustomerServiceLine[];
  readonly sentReplies: readonly string[];
  readonly suggestion: CopilotTurnSuggestion | null;
}

const FACT_SOURCE_BY_EVIDENCE: Readonly<Record<EvidenceKind, CopilotFact["source"]>> = {
  customer: "customer",
  order: "order",
  logistics: "logistics",
  photo: "photo",
  device: "device",
  account: "account",
  policy: "policy",
};

export function createOwnerWorkflow(scenario: AftersalesCaseDefinition): OwnerWorkflowState {
  const opening = scenario.transcript.find((line) => line.speaker === "customer") ?? scenario.transcript[0];
  return {
    verification: initialVerification(),
    conversation: opening ? [opening] : [],
    sentReplies: [],
    suggestion: null,
  };
}

export function applyFollowUp(
  state: OwnerWorkflowState,
  scenario: AftersalesCaseDefinition,
  followUpId: string,
  ownerReply: string,
): OwnerWorkflowState {
  if (state.verification.askedFollowUpIds.includes(followUpId)) return state;
  const spec = verificationSpecForScenario(scenario);
  const followUp = spec.followUps?.find((candidate) => candidate.id === followUpId);
  if (!followUp) return state;
  const ownerLine: CustomerServiceLine = { speaker: "owner", text: ownerReply.trim() || followUp.label };
  const responseLine: CustomerServiceLine = {
    speaker: followUp.target === "customer" ? "customer" : "system",
    text: followUp.response,
  };
  return {
    ...state,
    verification: askFollowUp(spec, state.verification, followUpId),
    conversation: [...state.conversation, ownerLine, responseLine],
    sentReplies: [...state.sentReplies, ownerLine.text],
    suggestion: null,
  };
}

export function copilotFactsFor(
  state: OwnerWorkflowState,
  scenario: AftersalesCaseDefinition,
): readonly CopilotFact[] {
  const conversationFacts: CopilotFact[] = state.conversation.map((line, index) => ({
    id: `${scenario.id}-fact-chat-${index + 1}`,
    source: line.speaker,
    text: line.text,
  }));
  const spec = verificationSpecForScenario(scenario);
  const artifactFacts: CopilotFact[] = availableArtifacts(spec, state.verification).flatMap((artifact) =>
    artifact.fields.map((field) => ({
      id: `${scenario.id}-fact-field-${field.id}`,
      source: FACT_SOURCE_BY_EVIDENCE[artifact.kind],
      text: `${artifact.source}｜${field.label}：${field.value}`,
    })),
  );
  return [...conversationFacts, ...artifactFacts];
}
