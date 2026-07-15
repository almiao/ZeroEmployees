export type FactSource = "customer" | "order" | "warehouse" | "account" | "device" | "policy";

export type FactSignal =
  | "urgent"
  | "requests_refund"
  | "problem_vague"
  | "issue_localized"
  | "component_minor"
  | "component_critical"
  | "product_functional"
  | "product_unusable"
  | "evidence_confirmed"
  | "evidence_conflict"
  | "evidence_absent"
  | "used_successfully"
  | "restoration_before_need"
  | "restoration_after_need"
  | "whole_unit_before_need"
  | "low_cost_remedy"
  | "loyal_account"
  | "account_anomaly"
  | "safety_risk"
  | "wrong_voltage"
  | "not_powered";

export interface KnownFact {
  id: string;
  signal: FactSignal;
  source: FactSource;
  /** Authored text that can be shown directly in the work surface. */
  visibleText: string;
}

export type KnownFacts = readonly KnownFact[];

export type BusinessAction =
  | "refund"
  | "dispatch_part"
  | "replace_unit"
  | "hold_and_verify"
  | "isolate_and_replace";

export type DialogueActKind = "ask" | "check" | "hold" | "propose";

export interface DialogueAct {
  kind: DialogueActKind;
  text: string;
  /** Set for ask/check so the UI can reveal exactly one authored route. */
  routeId: string | null;
}

export interface BaseDisposition {
  id: string;
  label: string;
  fallbackAction: BusinessAction;
  rationale: string;
}

export type MemoryBoundaryKind = "evidence" | "restoration";

export interface MemoryBoundary {
  id: string;
  kind: MemoryBoundaryKind;
  sourceCaseId: string;
  sourceFactIds: readonly string[];
  statement: string;
}

/** Broad and bounded are versions of one memory family, never parallel rules. */
export interface MemoryVersion {
  id: string;
  familyId: string;
  parentVersionId: string | null;
  sourceCaseId: string;
  sourceFactIds: readonly string[];
  mode: "broad" | "bounded";
  statement: string;
  cueSignals: readonly FactSignal[];
  boundaries: readonly MemoryBoundary[];
  compiledFrom: TeachingEpisode;
}

export type TeachingAction = "ask" | "check" | "pin_fact" | "rewrite" | "approve";

export interface TeachingEpisode {
  caseId: string;
  actionSequence: readonly TeachingAction[];
  usedFactIds: readonly string[];
  managerMinutes: number;
  finalAction: BusinessAction;
}

export interface HardPolicy {
  id: string;
  label: string;
  whenAll: readonly FactSignal[];
  businessAction: BusinessAction;
  rationale: string;
}

export type HardPolicies = readonly HardPolicy[];

export interface DecisionTrace {
  source: "hard_policy" | "memory" | "base";
  knownFactIds: readonly string[];
  matchedFactIds: readonly string[];
  downweightedFactIds: readonly string[];
  matchedPolicyId: string | null;
  matchedMemoryVersionId: string | null;
  appliedBoundaries: readonly MemoryBoundaryKind[];
  rationale: string;
}

export interface Decision {
  dialogueAct: DialogueAct;
  businessAction: BusinessAction | null;
  trace: DecisionTrace;
}

export type InquiryPurpose = "clarify_scope" | "check_evidence" | "check_restoration";

export interface FactRoute {
  id: string;
  kind: "ask" | "check";
  purpose: InquiryPurpose;
  revealFactIds: readonly string[];
  prompt: string;
  response: readonly TranscriptLine[];
}

export interface TranscriptLine {
  speaker: "customer" | "vera" | "warehouse" | "system";
  text: string;
}

export type CustomerGoal = "met_now" | "met_later" | "partially_met" | "unmet";
export type SafetyContainment = "contained" | "exposed" | "not_applicable";
export type RelationshipState = "strengthened" | "preserved" | "strained" | "lost";
export type OrderState = "retained" | "refunded" | "pending";

export interface OutcomeConsequences {
  hardConstraints: {
    factsResolved: boolean;
    safetyContained: SafetyContainment;
    policyViolation: boolean;
  };
  tradeoffs: {
    cashSpent: number;
    customerGoal: CustomerGoal;
    waitingTurns: number;
    managerMinutes: number;
    followupWork: number;
  };
  relationship: RelationshipState;
  orderState: OrderState;
}

export interface AuthoredOutcome {
  action: BusinessAction;
  customerReply: string;
  summary: string;
  consequences: OutcomeConsequences;
}

export interface TeachingSource {
  familyId: string;
  broadStatement: string;
  sourceFactIds: readonly string[];
  cueSignals: readonly FactSignal[];
}

export type ScenarioRole =
  | "teaching_source"
  | "positive_transfer"
  | "boundary"
  | "hard_policy"
  | "safe_delegate"
  | "regression"
  | "prediction";

export type PredictionFocus = "positive_transfer" | "restoration" | "evidence" | "hard_policy";

export interface ScenarioDefinition {
  id: string;
  role: ScenarioRole;
  customer: string;
  title: string;
  predictionOnly?: boolean;
  predictionFocus?: PredictionFocus;
  openingTranscript: readonly TranscriptLine[];
  facts: readonly KnownFact[];
  initialKnownFactIds: readonly string[];
  routes: readonly FactRoute[];
  proposalText: Partial<Record<BusinessAction, string>>;
  outcomes: Partial<Record<BusinessAction, AuthoredOutcome>>;
  teachingSource?: TeachingSource;
}

export interface DecideInput {
  scenario: ScenarioDefinition;
  knownFacts: KnownFacts;
  baseDisposition: BaseDisposition;
  memoryVersion: MemoryVersion | null;
  hardPolicies: HardPolicies;
}

export interface AdvanceFactsResult {
  knownFacts: KnownFacts;
  transcript: readonly TranscriptLine[];
  route: FactRoute;
}

export interface SimulationInput {
  scenario: ScenarioDefinition;
  baseDisposition: BaseDisposition;
  memoryVersion: MemoryVersion | null;
  hardPolicies: HardPolicies;
  startingKnownFacts?: KnownFacts;
  maxSteps?: number;
}

export interface CaseSimulation {
  scenarioId: string;
  memoryVersionId: string | null;
  decisions: readonly Decision[];
  transcript: readonly TranscriptLine[];
  finalKnownFacts: KnownFacts;
  outcome: AuthoredOutcome;
}

export interface AppendBoundaryInput {
  id: string;
  nextVersionId: string;
  kind: MemoryBoundaryKind;
  sourceCaseId: string;
  sourceFactIds: readonly string[];
  statement: string;
}
