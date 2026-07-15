export type SafetyContainment = "contained" | "not_contained" | "not_applicable";

export type CustomerGoal = "met_now" | "met_later" | "partially_met" | "unmet";

/**
 * These are factual guardrails, not an overall correctness score. A plan can
 * satisfy every guardrail and still make an expensive or slow tradeoff.
 */
export interface HardConstraints {
  factsResolved: boolean;
  safetyContained: SafetyContainment;
  policyViolation: boolean;
}

/**
 * `managerMinutes` is the attention needed when a manager handles this plan
 * directly. `resolvePlanDecision` replaces or augments it for delegation and
 * correction respectively.
 */
export interface PlanTradeoffs {
  cashSpent: number;
  customerGoal: CustomerGoal;
  waitingTurns: number;
  managerMinutes: number;
  followupWork: number;
}

export interface PlanProjection {
  id: string;
  label: string;
  summary: string;
  hardConstraints: HardConstraints;
  tradeoffs: PlanTradeoffs;
}

export interface EffortRules {
  /** Minutes spent checking that Vera can own the case. */
  delegationReviewMinutes: number;
  /** Extra minutes needed to stop Vera and communicate a changed plan. */
  correctionOverheadMinutes: number;
}

export type PlanChoice =
  | { kind: "delegate" }
  | { kind: "correct"; plan: PlanProjection };

export interface PlanDecisionInput {
  veraProposal: PlanProjection;
  choice: PlanChoice;
  effort: EffortRules;
}

export interface PlanDecisionResult {
  mode: PlanChoice["kind"];
  veraProposal: PlanProjection;
  /** The counterfactual if Vera's proposal had been delegated. */
  veraCounterfactual: PlanProjection;
  executedPlan: PlanProjection;
  correctionMinutes: number;
  delegationMinutesSaved: number;
}

export interface NumericChange {
  baseline: number;
  executed: number;
  /** Executed minus baseline. Negative cash means the correction spent less. */
  delta: number;
}

export interface ValueChange<T> {
  baseline: T;
  executed: T;
  changed: boolean;
}

export interface RelativePlanReceipt {
  baselinePlanId: string;
  executedPlanId: string;
  mode: PlanChoice["kind"];
  hardConstraints: {
    factsResolved: ValueChange<boolean>;
    safetyContained: ValueChange<SafetyContainment>;
    policyViolation: ValueChange<boolean>;
  };
  tradeoffs: {
    cashSpent: NumericChange;
    customerGoal: ValueChange<CustomerGoal>;
    waitingTurns: NumericChange;
    managerMinutes: NumericChange;
    followupWork: NumericChange;
  };
  correctionMinutes: number;
  delegationMinutesSaved: number;
}

export interface StrategyDraft<T = unknown> {
  id: string;
  label: string;
  payload: T;
}

export interface DraftReviewRound<T = unknown> {
  drafts: readonly [StrategyDraft<T>, StrategyDraft<T>, StrategyDraft<T>];
  reviewedDraftId: string | null;
}

export type DraftReviewResult<T = unknown> =
  | {
      accepted: true;
      reviewedDraft: StrategyDraft<T>;
      round: DraftReviewRound<T>;
    }
  | {
      accepted: false;
      reason: "unknown_draft" | "review_already_used";
      round: DraftReviewRound<T>;
    };

export type VersionChoice = "keep" | "refine" | "rollback";

export interface VersionReviewState {
  previousVersionId: string;
  currentVersionId: string;
}

export interface VersionDecision {
  choice: VersionChoice;
  activeVersionId: string;
  requiresNewDraft: boolean;
  refinementBaseVersionId: string | null;
  rolledBackFromVersionId: string | null;
}
