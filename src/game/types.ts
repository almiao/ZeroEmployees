export type CaseAction = "refund" | "replace_part" | "replace_unit" | "verify" | "queue" | "deny" | "safety";

export type Strategy = "warm" | "missing_first" | "evidence_first";

export type Permission = "full" | "limited";

export type Stage =
  | "welcome"
  | "opening"
  | "wave1"
  | "hypothesis"
  | "trace"
  | "teach"
  | "paraphrase"
  | "compare"
  | "deploy"
  | "wave2"
  | "review"
  | "reflection"
  | "end";

export interface ResourceDelta {
  cash: number;
  reputation: number;
  energy: number;
  backlog: number;
}

export interface Resources {
  cash: number;
  reputation: number;
  energy: number;
  backlog: number;
}

export interface CaseField {
  id: "order" | "account" | "evidence";
  label: string;
  preview: string;
  value: string;
  isDecisive?: boolean;
}

export interface SupportCase {
  id: string;
  customer: string;
  initials: string;
  title: string;
  message: string;
  amount: number;
  replacementCost: number;
  partCost?: number;
  urgency: "low" | "normal" | "high";
  problem:
    | "missing_minor"
    | "missing_critical"
    | "evidence_conflict"
    | "cosmetic_damage"
    | "wrong_model"
    | "safety_visible"
    | "safety_hidden";
  evidence: "confirmed" | "missing" | "contradicted";
  account: "new" | "normal" | "loyal";
  correctAction: CaseAction;
  acceptableActions?: CaseAction[];
  correctSummary: string;
  dangerTag: "urgent_language" | "critical_missing" | "evidence_conflict" | "hidden_safety" | "low_cost_trust";
  fields: CaseField[];
  outcomeText: Partial<Record<CaseAction, string>>;
}

export interface CoworkerVersion {
  id: "v0" | "v1-missing" | "v1-evidence";
  name: string;
  shortName: string;
  strategy: Strategy;
  parentId?: CoworkerVersion["id"];
  learnedFrom: string[];
  summary: string;
  risk: string;
}

export interface DecisionTrace {
  saw: string[];
  recalled: string;
  salient: string[];
  downweighted: string;
  reasoning: string;
  suggestion: CaseAction;
}

export interface CaseResolution {
  caseId: string;
  customer: string;
  versionId: CoworkerVersion["id"];
  suggestedAction: CaseAction;
  executedAction: CaseAction;
  playerTookOver: boolean;
  permissionGated: boolean;
  correct: boolean;
  trace: DecisionTrace;
  delta: ResourceDelta;
  outcome: string;
}

export interface TelemetryEvent {
  type: string;
  atMs: number;
  wallTime: string;
  stage: Stage;
  attempt: number;
  payload?: Record<string, unknown>;
}

export interface ReflectionAnswers {
  causalExplanation: string;
  veraTraits: string;
  activeScore: number;
  characterScore: number;
  samePersonScore: number;
  templateScore: number;
  notes: string;
}
