import type {
  DraftReviewResult,
  DraftReviewRound,
  NumericChange,
  PlanDecisionInput,
  PlanDecisionResult,
  PlanProjection,
  RelativePlanReceipt,
  StrategyDraft,
  ValueChange,
  VersionChoice,
  VersionDecision,
  VersionReviewState,
} from "./types";

export type HardConstraintIssue =
  | "facts_unresolved"
  | "safety_not_contained"
  | "policy_violated";

function requireNonNegative(value: number, field: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${field} must be a finite, non-negative number`);
  }
}

function requireNonEmpty(value: string, field: string): void {
  if (value.trim().length === 0) throw new Error(`${field} must not be empty`);
}

function validatePlan(plan: PlanProjection): void {
  requireNonEmpty(plan.id, "plan.id");
  requireNonNegative(plan.tradeoffs.cashSpent, "tradeoffs.cashSpent");
  requireNonNegative(plan.tradeoffs.waitingTurns, "tradeoffs.waitingTurns");
  requireNonNegative(plan.tradeoffs.managerMinutes, "tradeoffs.managerMinutes");
  requireNonNegative(plan.tradeoffs.followupWork, "tradeoffs.followupWork");
}

function withManagerMinutes(plan: PlanProjection, managerMinutes: number): PlanProjection {
  return {
    ...plan,
    hardConstraints: { ...plan.hardConstraints },
    tradeoffs: { ...plan.tradeoffs, managerMinutes },
  };
}

/**
 * Resolves who handled a plan without ever collapsing its consequences into a
 * global correct/incorrect value.
 */
export function resolvePlanDecision(input: PlanDecisionInput): PlanDecisionResult {
  const { veraProposal, choice, effort } = input;
  validatePlan(veraProposal);
  requireNonNegative(effort.delegationReviewMinutes, "effort.delegationReviewMinutes");
  requireNonNegative(effort.correctionOverheadMinutes, "effort.correctionOverheadMinutes");

  const veraCounterfactual = withManagerMinutes(veraProposal, effort.delegationReviewMinutes);

  if (choice.kind === "delegate") {
    return {
      mode: "delegate",
      veraProposal,
      veraCounterfactual,
      executedPlan: withManagerMinutes(veraProposal, effort.delegationReviewMinutes),
      correctionMinutes: 0,
      delegationMinutesSaved:
        veraProposal.tradeoffs.managerMinutes - effort.delegationReviewMinutes,
    };
  }

  validatePlan(choice.plan);
  return {
    mode: "correct",
    veraProposal,
    veraCounterfactual,
    executedPlan: withManagerMinutes(
      choice.plan,
      choice.plan.tradeoffs.managerMinutes + effort.correctionOverheadMinutes,
    ),
    correctionMinutes: effort.correctionOverheadMinutes,
    delegationMinutesSaved: 0,
  };
}

function numericChange(baseline: number, executed: number): NumericChange {
  return { baseline, executed, delta: executed - baseline };
}

function valueChange<T>(baseline: T, executed: T): ValueChange<T> {
  return { baseline, executed, changed: baseline !== executed };
}

/**
 * Builds the structured, side-by-side receipt shown after the first rescue and
 * later interventions. Deltas are always executed minus Vera's counterfactual.
 */
export function buildRelativePlanReceipt(result: PlanDecisionResult): RelativePlanReceipt {
  const baseline = result.veraCounterfactual;
  const executed = result.executedPlan;

  return {
    baselinePlanId: baseline.id,
    executedPlanId: executed.id,
    mode: result.mode,
    hardConstraints: {
      factsResolved: valueChange(
        baseline.hardConstraints.factsResolved,
        executed.hardConstraints.factsResolved,
      ),
      safetyContained: valueChange(
        baseline.hardConstraints.safetyContained,
        executed.hardConstraints.safetyContained,
      ),
      policyViolation: valueChange(
        baseline.hardConstraints.policyViolation,
        executed.hardConstraints.policyViolation,
      ),
    },
    tradeoffs: {
      cashSpent: numericChange(
        baseline.tradeoffs.cashSpent,
        executed.tradeoffs.cashSpent,
      ),
      customerGoal: valueChange(
        baseline.tradeoffs.customerGoal,
        executed.tradeoffs.customerGoal,
      ),
      waitingTurns: numericChange(
        baseline.tradeoffs.waitingTurns,
        executed.tradeoffs.waitingTurns,
      ),
      managerMinutes: numericChange(
        baseline.tradeoffs.managerMinutes,
        executed.tradeoffs.managerMinutes,
      ),
      followupWork: numericChange(
        baseline.tradeoffs.followupWork,
        executed.tradeoffs.followupWork,
      ),
    },
    correctionMinutes: result.correctionMinutes,
    delegationMinutesSaved: result.delegationMinutesSaved,
  };
}

/** Returns concrete guardrail breaches; callers decide how to present them. */
export function listHardConstraintIssues(plan: PlanProjection): readonly HardConstraintIssue[] {
  const issues: HardConstraintIssue[] = [];
  if (!plan.hardConstraints.factsResolved) issues.push("facts_unresolved");
  if (plan.hardConstraints.safetyContained === "not_contained") {
    issues.push("safety_not_contained");
  }
  if (plan.hardConstraints.policyViolation) issues.push("policy_violated");
  return issues;
}

/** Creates the three-draft review round. Runtime checks keep authored data honest. */
export function createDraftReviewRound<T>(
  drafts: readonly StrategyDraft<T>[],
): DraftReviewRound<T> {
  if (drafts.length !== 3) throw new Error("a review round requires exactly three drafts");

  const ids = drafts.map((draft) => draft.id);
  ids.forEach((id) => requireNonEmpty(id, "draft.id"));
  if (new Set(ids).size !== 3) throw new Error("draft ids must be unique");

  const [first, second, third] = drafts;
  return {
    drafts: [
      { ...first },
      { ...second },
      { ...third },
    ],
    reviewedDraftId: null,
  };
}

/**
 * Allows one review in a three-draft round. Rejected attempts return the same
 * state instead of consuming or silently moving the review.
 */
export function reviewDraft<T>(
  round: DraftReviewRound<T>,
  draftId: string,
): DraftReviewResult<T> {
  const draft = round.drafts.find((candidate) => candidate.id === draftId);
  if (!draft) return { accepted: false, reason: "unknown_draft", round };
  if (round.reviewedDraftId !== null) {
    return { accepted: false, reason: "review_already_used", round };
  }

  const nextRound: DraftReviewRound<T> = {
    drafts: round.drafts,
    reviewedDraftId: draft.id,
  };
  return { accepted: true, reviewedDraft: draft, round: nextRound };
}

/** Applies the explicit keep/refine/rollback decision after a trial. */
export function decideVersion(
  state: VersionReviewState,
  choice: VersionChoice,
): VersionDecision {
  requireNonEmpty(state.previousVersionId, "previousVersionId");
  requireNonEmpty(state.currentVersionId, "currentVersionId");
  if (state.previousVersionId === state.currentVersionId) {
    throw new Error("previous and current versions must be different");
  }

  if (choice === "rollback") {
    return {
      choice,
      activeVersionId: state.previousVersionId,
      requiresNewDraft: false,
      refinementBaseVersionId: null,
      rolledBackFromVersionId: state.currentVersionId,
    };
  }

  if (choice === "refine") {
    return {
      choice,
      activeVersionId: state.currentVersionId,
      requiresNewDraft: true,
      refinementBaseVersionId: state.currentVersionId,
      rolledBackFromVersionId: null,
    };
  }

  return {
    choice,
    activeVersionId: state.currentVersionId,
    requiresNewDraft: false,
    refinementBaseVersionId: null,
    rolledBackFromVersionId: null,
  };
}
