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
  visibleText: string;
  /** Semantic tags support scope matching without consulting a scenario id. */
  generalizationTags?: readonly string[];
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
  routeId: string | null;
}

export interface BaseDisposition {
  id: string;
  label: string;
  fallbackAction: BusinessAction;
  rationale: string;
}

export type MemoryScope = "exact_item" | "small_part" | "any_localized_item";

export interface MemoryScopeOption {
  scope: MemoryScope;
  /** The replacement phrase shown inside Vera's sentence. */
  phrase: string;
  requiredSignals: readonly FactSignal[];
  requiredTags: readonly string[];
}

export interface NotebookSentenceDraft {
  before: string;
  editablePhrase: string;
  after: string;
  scopeOptions: readonly MemoryScopeOption[];
}

export type PageNoteKind = "evidence" | "restoration";

export interface PageNote {
  id: string;
  kind: PageNoteKind;
  sourceCaseId: string;
  sourceFactIds: readonly string[];
  sentence: string;
}

export type TeachingAction = "ask" | "check" | "pin_fact" | "rewrite" | "approve";

export interface TeachingEpisode {
  caseId: string;
  actionSequence: readonly TeachingAction[];
  usedFactIds: readonly string[];
  managerMinutes: number;
  finalAction: BusinessAction;
}

export interface MemoryDraft {
  familyId: string;
  sourceCaseId: string;
  sourceFactIds: readonly string[];
  before: string;
  editablePhrase: string;
  after: string;
  scopeOptions: readonly MemoryScopeOption[];
  initialNotes: readonly PageNote[];
  compiledFrom: TeachingEpisode;
}

export interface NotebookPageVersion {
  id: string;
  familyId: string;
  parentPageId: string | null;
  sourceCaseId: string;
  sourceFactIds: readonly string[];
  sentence: string;
  scope: MemoryScope;
  selectedPhrase: string;
  requiredSignals: readonly FactSignal[];
  requiredTags: readonly string[];
  preferredAction: BusinessAction;
  notes: readonly PageNote[];
  compiledFrom: TeachingEpisode;
}

export interface HardPolicy {
  id: string;
  label: string;
  whenAll: readonly FactSignal[];
  businessAction: BusinessAction;
  rationale: string;
}

export type HardPolicies = readonly HardPolicy[];

export interface NotebookTrace {
  source: "hard_policy" | "notebook" | "base";
  knownFactIds: readonly string[];
  matchedFactIds: readonly string[];
  downweightedFactIds: readonly string[];
  matchedPolicyId: string | null;
  recalledPageId: string | null;
  recalledScope: MemoryScope | null;
  appliedNoteIds: readonly string[];
  rationale: string;
}

export interface Decision {
  dialogueAct: DialogueAct;
  businessAction: BusinessAction | null;
  trace: NotebookTrace;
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
  notebookDraft?: NotebookSentenceDraft;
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
  notebookPage: NotebookPageVersion | null;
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
  notebookPage: NotebookPageVersion | null;
  hardPolicies: HardPolicies;
  startingKnownFacts?: KnownFacts;
  maxSteps?: number;
}

export interface CaseSimulation {
  scenarioId: string;
  notebookPageId: string | null;
  decisions: readonly Decision[];
  transcript: readonly TranscriptLine[];
  finalKnownFacts: KnownFacts;
  outcome: AuthoredOutcome;
}

export interface AppendPageNoteInput {
  id: string;
  nextVersionId?: string;
  kind: PageNoteKind;
  sourceCaseId: string;
  sourceFactIds: readonly string[];
  sentence: string;
}

export interface PageUseRecord {
  caseId: string;
  pageId: string;
  appliedNoteIds: readonly string[];
  action: BusinessAction;
  cashSpent: number;
  followupWork: number;
  factsResolved: boolean;
  cashSavedVsNoPage: number | null;
}

export interface PageUsageSummary {
  pageId: string;
  useCount: number;
  caseIds: readonly string[];
  totalCashSpent: number;
  totalFollowupWork: number;
  unresolvedCount: number;
  cashSavedVsNoPage: number | null;
  uses: readonly PageUseRecord[];
}
