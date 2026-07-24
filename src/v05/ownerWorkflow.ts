import { initialVerification, type VerificationState } from "../shared/aftersales/verification";
import type {
  CaseConversationLine,
  CaseConversationAttachment,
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
  const openingAttachments = caseSpec.evidence
    .filter((evidence) => evidence.disclosure.channel === "customer" && evidence.disclosure.turn === 0)
    .map(customerAttachment);
  return {
    verification: initialVerification(),
    conversation: [{
      speaker: "customer",
      text: caseSpec.opening.customerSays,
      ...(openingAttachments.length ? { attachments: openingAttachments } : {}),
    }],
    sentReplies: [],
    suggestion: null,
  };
}

function customerAttachment(evidence: CaseSpec["evidence"][number]): CaseConversationAttachment {
  return {
    kind: evidence.kind === "photo" ? "image"
      : evidence.kind === "device" ? "device"
        : evidence.kind === "order" ? "order"
          : evidence.kind === "logistics" ? "logistics"
            : "document",
    label: `${evidence.id} ${evidence.source}`,
    detail: evidence.content,
    evidenceId: evidence.id,
    image: evidence.image,
  };
}

/** 返回 CaseSpec 指定在下一次客户回复中主动披露的全部资料。 */
export function customerAttachmentsForNextTurn(
  state: OwnerWorkflowState,
  caseSpec: CaseSpec,
): readonly CaseConversationAttachment[] {
  const usedEvidenceIds = new Set(state.conversation.flatMap((line) =>
    line.attachments?.flatMap(({ evidenceId }) => evidenceId ? [evidenceId] : []) ?? []));
  const nextTurn = state.conversation.filter(({ speaker }) => speaker === "customer").length;
  return caseSpec.evidence
    .filter((evidence) => evidence.disclosure.channel === "customer"
      && evidence.disclosure.turn === nextTurn
      && !usedEvidenceIds.has(evidence.id))
    .map(customerAttachment);
}

export function copilotFactsFor(
  state: OwnerWorkflowState,
  caseSpec: CaseSpec,
): readonly CopilotFact[] {
  const disclosedCustomerEvidenceIds = new Set(state.conversation.flatMap((line) =>
    line.attachments?.flatMap(({ evidenceId }) => evidenceId ? [evidenceId] : []) ?? []));
  const conversationFacts: CopilotFact[] = state.conversation.map((line, index) => ({
    id: `${caseSpec.id}-CHAT-${index + 1}`,
    source: line.speaker,
    text: line.text,
  }));
  const artifactFacts: CopilotFact[] = caseSpec.evidence
    .filter((item) => item.disclosure.channel === "workbench" || disclosedCustomerEvidenceIds.has(item.id))
    .map((item) => ({
      id: item.id,
      source: FACT_SOURCE_BY_EVIDENCE[item.kind ?? "order"],
      text: `${item.source}｜${item.content}`,
    }));
  return [...conversationFacts, ...artifactFacts];
}
