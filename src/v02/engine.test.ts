import { describe, expect, it } from "vitest";
import {
  buildRelativePlanReceipt,
  createDraftReviewRound,
  decideVersion,
  listHardConstraintIssues,
  resolvePlanDecision,
  reviewDraft,
} from "./engine";
import type { PlanProjection, StrategyDraft } from "./types";

const VERA_REFUND: PlanProjection = {
  id: "vera-refund",
  label: "整单退款",
  summary: "立即退款并安排逆向退货。",
  hardConstraints: {
    factsResolved: false,
    safetyContained: "not_applicable",
    policyViolation: false,
  },
  tradeoffs: {
    cashSpent: 629,
    customerGoal: "unmet",
    waitingTurns: 0,
    managerMinutes: 6,
    followupWork: 2,
  },
};

const PLAYER_RESCUE: PlanProjection = {
  id: "player-replace-filter",
  label: "补发滤篮并急送",
  summary: "补件并在午饭前送到。",
  hardConstraints: {
    factsResolved: true,
    safetyContained: "not_applicable",
    policyViolation: false,
  },
  tradeoffs: {
    cashSpent: 44,
    customerGoal: "met_now",
    waitingTurns: 1,
    managerMinutes: 2,
    followupWork: 0,
  },
};

const EFFORT = {
  delegationReviewMinutes: 1,
  correctionOverheadMinutes: 3,
} as const;

describe("v0.2 consequence engine", () => {
  it("builds the first rescue as a relative receipt instead of a score", () => {
    const decision = resolvePlanDecision({
      veraProposal: VERA_REFUND,
      choice: { kind: "correct", plan: PLAYER_RESCUE },
      effort: EFFORT,
    });
    const receipt = buildRelativePlanReceipt(decision);

    expect(receipt.tradeoffs.cashSpent).toEqual({
      baseline: 629,
      executed: 44,
      delta: -585,
    });
    expect(receipt.tradeoffs.customerGoal).toEqual({
      baseline: "unmet",
      executed: "met_now",
      changed: true,
    });
    expect(receipt.tradeoffs.managerMinutes).toEqual({
      baseline: 1,
      executed: 5,
      delta: 4,
    });
    expect(receipt.tradeoffs.followupWork.delta).toBe(-2);
    expect(receipt.hardConstraints.factsResolved).toEqual({
      baseline: false,
      executed: true,
      changed: true,
    });
    expect(receipt.correctionMinutes).toBe(3);
    expect(receipt).not.toHaveProperty("correct");
  });

  it("charges correction overhead without mutating the authored plan", () => {
    const decision = resolvePlanDecision({
      veraProposal: VERA_REFUND,
      choice: { kind: "correct", plan: PLAYER_RESCUE },
      effort: EFFORT,
    });

    expect(decision.executedPlan.tradeoffs.managerMinutes).toBe(5);
    expect(decision.correctionMinutes).toBe(3);
    expect(PLAYER_RESCUE.tradeoffs.managerMinutes).toBe(2);
    expect(VERA_REFUND.tradeoffs.managerMinutes).toBe(6);
  });

  it("makes delegation consume review time and expose the manager time saved", () => {
    const decision = resolvePlanDecision({
      veraProposal: VERA_REFUND,
      choice: { kind: "delegate" },
      effort: EFFORT,
    });
    const receipt = buildRelativePlanReceipt(decision);

    expect(decision.executedPlan.tradeoffs.managerMinutes).toBe(1);
    expect(decision.delegationMinutesSaved).toBe(5);
    expect(decision.correctionMinutes).toBe(0);
    expect(receipt.tradeoffs.managerMinutes.delta).toBe(0);
    expect(receipt.baselinePlanId).toBe(receipt.executedPlanId);
  });

  it("reports factual guardrail breaches independently of value tradeoffs", () => {
    const exposedSafety: PlanProjection = {
      ...PLAYER_RESCUE,
      id: "cheap-but-exposed",
      hardConstraints: {
        factsResolved: true,
        safetyContained: "not_contained",
        policyViolation: true,
      },
      tradeoffs: {
        ...PLAYER_RESCUE.tradeoffs,
        cashSpent: 0,
        customerGoal: "met_now",
      },
    };

    expect(listHardConstraintIssues(exposedSafety)).toEqual([
      "safety_not_contained",
      "policy_violated",
    ]);
    expect(listHardConstraintIssues(PLAYER_RESCUE)).toEqual([]);
  });

  it("rejects invalid negative consequence data", () => {
    const invalid = {
      ...VERA_REFUND,
      tradeoffs: { ...VERA_REFUND.tradeoffs, cashSpent: -1 },
    };

    expect(() =>
      resolvePlanDecision({
        veraProposal: invalid,
        choice: { kind: "delegate" },
        effort: EFFORT,
      }),
    ).toThrow("tradeoffs.cashSpent");
  });
});

describe("v0.2 draft review", () => {
  const drafts: readonly StrategyDraft<{ rule: string }>[] = [
    { id: "draft-a", label: "先补缺件", payload: { rule: "missing-first" } },
    { id: "draft-b", label: "先核证据", payload: { rule: "evidence-first" } },
    { id: "draft-c", label: "先守安全", payload: { rule: "safety-first" } },
  ];

  it("offers exactly three drafts and allows reviewing only one", () => {
    const round = createDraftReviewRound(drafts);
    const firstReview = reviewDraft(round, "draft-b");
    expect(firstReview.accepted).toBe(true);
    if (!firstReview.accepted) throw new Error("review should have been accepted");
    expect(firstReview.reviewedDraft.payload.rule).toBe("evidence-first");

    const secondReview = reviewDraft(firstReview.round, "draft-c");
    expect(secondReview).toEqual({
      accepted: false,
      reason: "review_already_used",
      round: firstReview.round,
    });
    expect(round.reviewedDraftId).toBeNull();
  });

  it("does not consume the review on an unknown draft", () => {
    const round = createDraftReviewRound(drafts);
    const unknown = reviewDraft(round, "not-a-draft");
    expect(unknown).toEqual({ accepted: false, reason: "unknown_draft", round });
    expect(reviewDraft(round, "draft-a").accepted).toBe(true);
  });

  it("rejects authored rounds that do not contain three unique drafts", () => {
    expect(() => createDraftReviewRound(drafts.slice(0, 2))).toThrow("exactly three");
    expect(() => createDraftReviewRound([drafts[0], drafts[0], drafts[2]])).toThrow(
      "must be unique",
    );
  });
});

describe("v0.2 version decisions", () => {
  const versions = { previousVersionId: "vera-v0", currentVersionId: "vera-v1" };

  it("keeps the current version without creating another draft", () => {
    expect(decideVersion(versions, "keep")).toEqual({
      choice: "keep",
      activeVersionId: "vera-v1",
      requiresNewDraft: false,
      refinementBaseVersionId: null,
      rolledBackFromVersionId: null,
    });
  });

  it("refines from the current version and requests one new draft", () => {
    expect(decideVersion(versions, "refine")).toEqual({
      choice: "refine",
      activeVersionId: "vera-v1",
      requiresNewDraft: true,
      refinementBaseVersionId: "vera-v1",
      rolledBackFromVersionId: null,
    });
  });

  it("rolls production back to the previous version", () => {
    expect(decideVersion(versions, "rollback")).toEqual({
      choice: "rollback",
      activeVersionId: "vera-v0",
      requiresNewDraft: false,
      refinementBaseVersionId: null,
      rolledBackFromVersionId: "vera-v1",
    });
  });
});
