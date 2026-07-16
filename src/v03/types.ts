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
  | "safety_risk";

export interface KnownFact {
  id: string;
  signal: FactSignal;
  source: FactSource;
  visibleText: string;
  generalizationTags?: readonly string[];
}

export type KnownFacts = readonly KnownFact[];

export type BusinessAction =
  | "refund"
  | "dispatch_part"
  | "replace_unit"
  | "hold_and_verify"
  | "isolate_and_replace";

export type PersonalityFit = "direct_resolution" | "cautious_verification" | "neutral";
export type MemoryScope = "exact" | "bounded" | "broad";

export interface TranscriptLine {
  id: string;
  speaker: "customer" | "vera" | "warehouse" | "system" | "manager";
  text: string;
}

export interface CaseReviewTarget {
  readonly scenarioId: string;
  readonly transcriptLineId: string;
}

export type TeachingProposalEffect =
  | { readonly kind: "append_note"; readonly pageId: string; readonly note: Readonly<PageNote> }
  | { readonly kind: "revise_scope"; readonly pageId: string; readonly scope: MemoryScope }
  | { readonly kind: "keep_book" };

export interface TeachingProposal {
  readonly id: string;
  readonly sourceCaseIds: readonly string[];
  readonly sourceTranscriptLineIds: readonly string[];
  readonly label: string;
  readonly notebookSentence: string | null;
  readonly effect: TeachingProposalEffect;
}

export interface OutcomeConsequences {
  factsResolved: boolean;
  cashSpent: number;
  followupWork: number;
  customerGoal: "met" | "partial" | "unmet";
}

export interface AuthoredOutcome {
  action: BusinessAction;
  customerReply: string;
  summary: string;
  consequences: OutcomeConsequences;
  revealedFactIds: readonly string[];
}

export type ScenarioRole =
  | "teaching_source"
  | "positive_transfer"
  | "overreach"
  | "page_a_only"
  | "page_b_only"
  | "page_conflict"
  | "neither"
  | "hard_policy"
  | "unseen";

export interface MemoryScopeOption {
  scope: MemoryScope;
  phrase: string;
  requiredSignals: readonly FactSignal[];
  requiredTags: readonly string[];
  supportingSignals?: readonly FactSignal[];
  preferredAction: BusinessAction;
  personalityFit: PersonalityFit;
}

export interface TeachingSource {
  familyId: string;
  before: string;
  editablePhrase: string;
  after: string;
  options: readonly MemoryScopeOption[];
  initialNotes?: readonly PageNote[];
}

export interface ScenarioDefinition {
  id: string;
  role: ScenarioRole;
  customer: string;
  title: string;
  openingTranscript: readonly TranscriptLine[];
  facts: readonly KnownFact[];
  initialKnownFactIds: readonly string[];
  proposalText: Partial<Record<BusinessAction, string>>;
  outcomes: Partial<Record<BusinessAction, AuthoredOutcome>>;
  teachingSource?: TeachingSource;
}

export type TeachingAction = "ask" | "check" | "rewrite" | "approve";

export interface TeachingEpisode {
  caseId: string;
  actionSequence: readonly TeachingAction[];
  usedFactIds: readonly string[];
  managerMinutes: number;
  finalAction: BusinessAction;
}

export interface MemoryDraft {
  familyId: string;
  sourceCaseIds: readonly string[];
  sourceFactIds: readonly string[];
  before: string;
  editablePhrase: string;
  after: string;
  options: readonly MemoryScopeOption[];
  initialNotes: readonly PageNote[];
}

export interface PageNote {
  id: string;
  sourceCaseId: string;
  sourceFactIds: readonly string[];
  readonly sourceTranscriptLineIds: readonly string[];
  sentence: string;
  whenAnySignals: readonly FactSignal[];
  overrideAction: BusinessAction;
}

export interface NotebookPageVersion {
  id: string;
  familyId: string;
  parentPageIds: readonly string[];
  sourceCaseIds: readonly string[];
  sourceFactIds: readonly string[];
  sentence: string;
  scope: MemoryScope;
  selectedPhrase: string;
  requiredSignals: readonly FactSignal[];
  requiredTags: readonly string[];
  supportingSignals: readonly FactSignal[];
  preferredAction: BusinessAction;
  notes: readonly PageNote[];
  personalityFit: PersonalityFit;
}

export interface NotebookBookVersion {
  id: string;
  parentId: string | null;
  activePageIds: readonly string[];
  pagesById: Readonly<Record<string, NotebookPageVersion>>;
  lastTeachingWindowId: string | null;
}

export interface BaseDisposition {
  id: string;
  label: string;
  fallbackAction: BusinessAction;
  preferredPersonalityFit: PersonalityFit;
  rationale: string;
}

export interface HardPolicy {
  id: string;
  whenAll: readonly FactSignal[];
  businessAction: BusinessAction;
  rationale: string;
}

export interface NotebookCandidate {
  pageId: string;
  matchedFactIds: readonly string[];
  specificity: number;
  personalityFit: PersonalityFit;
}

export interface NotebookTrace {
  source: "hard_policy" | "notebook" | "base";
  candidatePages: readonly NotebookCandidate[];
  recalledPageId: string | null;
  matchedFactIds: readonly string[];
  downweightedFactIds: readonly string[];
  appliedNoteIds: readonly string[];
  personalityReason: string | null;
  rationale: string;
}

export interface Decision {
  action: BusinessAction;
  text: string;
  trace: NotebookTrace;
}

export interface CaseSimulation {
  scenarioId: string;
  customer: string;
  bookVersionId: string;
  knownFacts: KnownFacts;
  revealedFacts: KnownFacts;
  decision: Decision;
  transcript: readonly TranscriptLine[];
  outcome: AuthoredOutcome;
}

export interface SimulationInput {
  scenario: ScenarioDefinition;
  notebook: NotebookBookVersion;
  disposition: BaseDisposition;
  hardPolicies: readonly HardPolicy[];
}

export interface MergeProposalInput {
  sourcePageIds: readonly [string, string];
  sharedSuccessCaseId: string;
  conflictCaseId: string;
  observedRuns: readonly CaseSimulation[];
  draft: MemoryDraft;
}

export interface MergeProposal {
  sourcePageIds: readonly [string, string];
  sharedSuccessCaseId: string;
  conflictCaseId: string;
  draft: MemoryDraft;
}

export interface AppendPageNoteInput {
  pageId: string;
  note: PageNote;
  sourceRun: CaseSimulation;
  nextPageId: string;
  nextBookId: string;
  teachingWindowId: string;
}
