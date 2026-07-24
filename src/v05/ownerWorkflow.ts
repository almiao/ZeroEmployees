import { initialVerification, type VerificationState } from "../shared/aftersales/verification";
import type {
  CaseConversationLine,
  CaseSpec,
  EvidenceKind,
} from "../shared/caseSpec/types";
import type { CopilotFact, CopilotTurnSuggestion } from "./types";

export interface OwnerWorkflowState {
  readonly verification: VerificationState;
  readonly conversation: readonly CaseConversationLine[];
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

export function createOwnerWorkflow(caseSpec: CaseSpec): OwnerWorkflowState {
  return {
    verification: initialVerification(),
    conversation: [{ speaker: "customer", text: caseSpec.opening.customerSays }],
    sentReplies: [],
    suggestion: null,
  };
}

export function copilotFactsFor(
  state: OwnerWorkflowState,
  caseSpec: CaseSpec,
): readonly CopilotFact[] {
  const conversationFacts: CopilotFact[] = state.conversation.map((line, index) => ({
    id: `${caseSpec.id}-CHAT-${index + 1}`,
    source: line.speaker,
    text: line.text,
  }));
  const artifactFacts: CopilotFact[] = caseSpec.evidence.map((item) => ({
    id: item.id,
    source: FACT_SOURCE_BY_EVIDENCE[item.kind ?? "order"],
    text: `${item.source}｜${item.content}`,
  }));
  return [...conversationFacts, ...artifactFacts];
}
