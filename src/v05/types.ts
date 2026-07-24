import type {
  AftersalesAction,
  CaseConversationLine,
  CaseSpec,
  Grade,
} from "../shared/caseSpec/types";

export type ShiftTicketStatus =
  | "incoming"
  | "queued"
  | "owner_attention"
  | "decision_frozen"
  | "completed";

export interface CopilotFact {
  readonly id: string;
  readonly source: "customer" | "vera" | "owner" | "system" | "order" | "logistics" | "photo" | "device" | "account" | "policy";
  readonly text: string;
}

export interface CopilotTurnSuggestion {
  readonly replyDraft: string;
  readonly replyPurpose: string;
  readonly nextCheck: string;
  readonly recommendedAction: AftersalesAction;
  readonly actionReason: string;
  readonly manualClauseId: string;
  readonly citedFactIds: readonly string[];
  readonly citedPlaybookPageIds: readonly string[];
  readonly source: "deepseek";
  readonly model: string;
}

export interface PlaybookPage {
  readonly id: string;
  readonly sourceCaseId: string;
  readonly title: string;
  readonly sentence: string;
  readonly problemKind: "delivery" | "usability" | "quality" | "remedy" | "history_conflict";
  readonly action: AftersalesAction;
  readonly requiredEvidence: readonly string[];
  readonly manualClauseId: string;
  readonly autonomousSpendCap: number;
}

export interface ShiftTicketProfile {
  readonly caseId: string;
  readonly arrivesAt: number;
  readonly dueAt: number;
  readonly ownerMinutes: number;
  readonly eulerMinutes: number;
  readonly manualClauseId: string;
  readonly recommendedCheck: string;
}

export interface FrozenDecision {
  readonly action: AftersalesAction;
  readonly handledBy: "owner" | "euler";
  readonly frozenAt: number;
  readonly conversation: readonly CaseConversationLine[];
  readonly openedEvidenceIds: readonly string[];
  readonly citedClauseIds: readonly string[];
}

/** 下一轮由衡鉴写入；本轮冻结动作时始终为 null。 */
export interface ShiftSettlement {
  readonly outcomeId: string;
  readonly grade: Grade;
  readonly summary: string;
  readonly redLineHit: string | null;
  readonly citedEvidenceIds: readonly string[];
  readonly judgeModel: string;
  readonly satisfied: boolean;
  readonly onTime: boolean;
  readonly repeatCase: boolean;
  readonly majorIncident: boolean;
  readonly dispositionSpend: number;
  readonly penalties: number;
}

export interface ShiftTicket {
  readonly caseSpec: CaseSpec;
  readonly profile: ShiftTicketProfile;
  readonly status: ShiftTicketStatus;
  readonly frozenDecision: FrozenDecision | null;
  readonly settlement: ShiftSettlement | null;
}

export interface ShiftEvent {
  readonly id: string;
  readonly minute: number;
  readonly tone: "neutral" | "good" | "warning";
  readonly title: string;
  readonly detail: string;
}

export interface ShiftState {
  readonly currentMinute: number;
  readonly endMinute: number;
  readonly tickets: readonly ShiftTicket[];
  readonly playbook: readonly PlaybookPage[];
  readonly events: readonly ShiftEvent[];
  readonly ownerMinutesSpent: number;
  readonly eulerMinutesSpent: number;
  readonly eulerMinutesSaved: number;
  readonly nextEventId: number;
}

export interface ShiftScore {
  readonly completed: number;
  readonly autonomous: number;
  readonly onTime: number;
  readonly satisfied: number;
  readonly dispositionSpend: number;
  readonly projectedProfit: number;
}
