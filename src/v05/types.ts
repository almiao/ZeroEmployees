import type { AftersalesAction, AftersalesCaseDefinition } from "../shared/aftersales/types";

export type ShiftTicketStatus =
  | "incoming"
  | "queued"
  | "owner_attention"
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
  readonly problemKind: "delivery" | "usability";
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
  readonly customerRole: string;
  readonly customerGoal: string;
  readonly teachablePage?: Omit<PlaybookPage, "id" | "sourceCaseId">;
}

export interface ShiftTicket {
  readonly scenario: AftersalesCaseDefinition;
  readonly profile: ShiftTicketProfile;
  readonly status: ShiftTicketStatus;
  readonly completedAt: number | null;
  readonly chosenAction: AftersalesAction | null;
  readonly handledBy: "owner" | "euler" | null;
  readonly outcome: string | null;
  readonly satisfied: boolean | null;
  readonly onTime: boolean | null;
  readonly repeatCase: boolean | null;
  readonly majorIncident: boolean | null;
  readonly dispositionSpend: number;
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
