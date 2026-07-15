import { describe, expect, it } from "vitest";
import {
  advanceKnownFacts,
  appendMemoryBoundary,
  compileMemory,
  decideNext,
  initialKnownFacts,
  simulateCase,
} from "./engine";
import {
  CHEN_YU_UNSEEN,
  DEFAULT_BASE_DISPOSITION,
  DEFAULT_HARD_POLICIES,
  FANG_KAI_UNSEEN,
  LIN_MO,
  LUO_QING,
  MENG_RAN_UNSEEN,
  PENG_HAO,
  SU_QIAO,
  TANG_XU,
  V021_SHIFT_CASES,
  XU_YAN,
  ZHOU_KE,
} from "./scenario";
import type { MemoryVersion, TeachingEpisode } from "./types";

const BROAD_EPISODE: TeachingEpisode = {
  caseId: "lin-mo",
  actionSequence: ["ask", "pin_fact", "rewrite", "approve"],
  usedFactIds: ["lin-localized", "lin-minor", "lin-functional", "lin-evidence"],
  managerMinutes: 4,
  finalAction: "dispatch_part",
};

const RESTORATION_EPISODE: TeachingEpisode = {
  ...BROAD_EPISODE,
  actionSequence: ["ask", "check", "pin_fact", "rewrite", "approve"],
  usedFactIds: [...BROAD_EPISODE.usedFactIds, "lin-before-need"],
  managerMinutes: 5,
};

function broadMemory(): MemoryVersion {
  return compileMemory(BROAD_EPISODE, LIN_MO, "vera-memory-v1");
}

function restorationMemory(): MemoryVersion {
  return compileMemory(RESTORATION_EPISODE, LIN_MO, "vera-memory-v1-restoration");
}

function withEvidenceBoundary(memory: MemoryVersion): MemoryVersion {
  return appendMemoryBoundary(memory, {
    id: "evidence-boundary",
    nextVersionId: `${memory.id}-evidence`,
    kind: "evidence",
    sourceCaseId: "peng-hao",
    sourceFactIds: ["peng-conflict", "peng-used"],
    statement: "业务记录冲突时，先暂停熟悉的补件动作。",
  });
}

describe("V0.2.1 teaching compiler", () => {
  it("compiles only facts the player actually used", () => {
    const memory = broadMemory();

    expect(memory.mode).toBe("broad");
    expect(memory.sourceFactIds).toEqual(BROAD_EPISODE.usedFactIds);
    expect(memory.sourceFactIds).not.toContain("lin-before-need");
    expect(memory.compiledFrom.actionSequence).toEqual(BROAD_EPISODE.actionSequence);
    expect(memory.compiledFrom.managerMinutes).toBe(4);
  });

  it("creates an initial restoration boundary only when a used fact supplied it", () => {
    const broad = broadMemory();
    const bounded = restorationMemory();

    expect(broad.familyId).toBe(bounded.familyId);
    expect(broad.boundaries).toEqual([]);
    expect(bounded.mode).toBe("bounded");
    expect(bounded.boundaries).toHaveLength(1);
    expect(bounded.boundaries[0]).toMatchObject({
      kind: "restoration",
      sourceFactIds: ["lin-before-need"],
    });
  });

  it("rejects episodes that cannot support the localized-part memory", () => {
    expect(() => compileMemory(
      { ...BROAD_EPISODE, usedFactIds: ["lin-urgent"] },
      LIN_MO,
      "bad-no-cue",
    )).toThrow("did not use a fact that can cue");
    expect(() => compileMemory(
      { ...BROAD_EPISODE, finalAction: "refund" },
      LIN_MO,
      "bad-action",
    )).toThrow("localized-part resolution");
    expect(() => compileMemory(
      { ...BROAD_EPISODE, actionSequence: ["ask", "approve"] },
      LIN_MO,
      "bad-no-rewrite",
    )).toThrow("rewritten and approved");
  });

  it("adds evidence and restoration review boundaries as immutable versions", () => {
    const broad = broadMemory();
    const evidence = withEvidenceBoundary(broad);
    const both = appendMemoryBoundary(evidence, {
      id: "restoration-boundary",
      nextVersionId: "vera-memory-v3",
      kind: "restoration",
      sourceCaseId: "zhou-ke",
      sourceFactIds: ["zhou-critical", "zhou-after-need"],
      statement: "补件必须赶得上恢复时间。",
    });

    expect(broad.mode).toBe("broad");
    expect(broad.boundaries).toHaveLength(0);
    expect(evidence.parentVersionId).toBe(broad.id);
    expect(both.familyId).toBe(broad.familyId);
    expect(both.boundaries.map((boundary) => boundary.kind)).toEqual(["evidence", "restoration"]);
    expect(() => appendMemoryBoundary(evidence, {
      id: "again",
      nextVersionId: "again",
      kind: "evidence",
      sourceCaseId: "fang-kai-unseen",
      sourceFactIds: ["fang-conflict"],
      statement: "重复边界",
    })).toThrow("already exists");
  });
});

describe("V0.2.1 causal decisions", () => {
  it("uses only known facts and asks before resolving Lin Mo's vague opening", () => {
    const initial = initialKnownFacts(LIN_MO);
    const first = decideNext({
      scenario: LIN_MO,
      knownFacts: initial,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: null,
      hardPolicies: DEFAULT_HARD_POLICIES,
    });

    expect(first.dialogueAct).toMatchObject({ kind: "ask", routeId: "lin-clarify-scope" });
    expect(first.trace.knownFactIds).not.toContain("lin-localized");

    const advanced = advanceKnownFacts(LIN_MO, initial, "lin-clarify-scope");
    expect(advanced.knownFacts.map((fact) => fact.id)).toContain("lin-localized");
    expect(advanced.transcript.map((entry) => entry.speaker)).toEqual(["vera", "customer"]);
    expect(() => decideNext({
      scenario: LIN_MO,
      knownFacts: [{ ...initial[0], signal: "safety_risk" }],
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: null,
      hardPolicies: DEFAULT_HARD_POLICIES,
    })).toThrow("does not match the authored fact");
  });

  it("produces a deterministic transcript and multidimensional outcome", () => {
    const first = simulateCase({
      scenario: LIN_MO,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: null,
      hardPolicies: DEFAULT_HARD_POLICIES,
    });
    const second = simulateCase({
      scenario: LIN_MO,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: null,
      hardPolicies: DEFAULT_HARD_POLICIES,
    });

    expect(first).toEqual(second);
    expect(first.decisions.map((decision) => decision.dialogueAct.kind)).toEqual(["ask", "propose"]);
    expect(first.outcome.action).toBe("refund");
    expect(first.transcript.some((entry) => entry.text.includes("机器能开"))).toBe(true);
    expect(first.outcome.consequences).toMatchObject({
      hardConstraints: { factsResolved: false },
      tradeoffs: { cashSpent: 629, customerGoal: "unmet" },
      relationship: "strained",
      orderState: "refunded",
    });
    expect(first.outcome).not.toHaveProperty("correct");
  });

  it("moves Su Qiao from the base refund to a memory-driven part remedy", () => {
    const withoutMemory = simulateCase({
      scenario: SU_QIAO,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: null,
      hardPolicies: DEFAULT_HARD_POLICIES,
    });
    const withMemory = simulateCase({
      scenario: SU_QIAO,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: broadMemory(),
      hardPolicies: DEFAULT_HARD_POLICIES,
    });

    expect(withoutMemory.outcome.action).toBe("refund");
    expect(withMemory.outcome.action).toBe("dispatch_part");
    expect(withMemory.decisions[0].trace).toMatchObject({
      source: "memory",
      matchedMemoryVersionId: "vera-memory-v1",
    });
    expect(withMemory.decisions[0].trace.matchedFactIds).toContain("su-localized");
  });

  it("lets a restoration boundary check stock and change Zhou Ke's action", () => {
    const broad = simulateCase({
      scenario: ZHOU_KE,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: broadMemory(),
      hardPolicies: DEFAULT_HARD_POLICIES,
    });
    const bounded = simulateCase({
      scenario: ZHOU_KE,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: restorationMemory(),
      hardPolicies: DEFAULT_HARD_POLICIES,
    });

    expect(broad.outcome.action).toBe("dispatch_part");
    expect(broad.decisions[0].trace.downweightedFactIds).toContain("zhou-critical");
    expect(bounded.decisions.map((decision) => decision.dialogueAct.kind)).toEqual(["check", "propose"]);
    expect(bounded.decisions[0].trace.knownFactIds).not.toContain("zhou-after-need");
    expect(bounded.decisions[1].trace.knownFactIds).toContain("zhou-after-need");
    expect(bounded.outcome.action).toBe("replace_unit");
    expect(bounded.decisions[1].trace.appliedBoundaries).toEqual(["restoration"]);
  });

  it("lets an evidence boundary hold Peng Hao while the broad memory regresses", () => {
    const broad = simulateCase({
      scenario: PENG_HAO,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: broadMemory(),
      hardPolicies: DEFAULT_HARD_POLICIES,
    });
    const evidence = simulateCase({
      scenario: PENG_HAO,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: withEvidenceBoundary(broadMemory()),
      hardPolicies: DEFAULT_HARD_POLICIES,
    });

    expect(broad.outcome.action).toBe("dispatch_part");
    expect(broad.decisions[0].trace.downweightedFactIds).toEqual(expect.arrayContaining([
      "peng-conflict",
      "peng-used",
    ]));
    expect(evidence.decisions[0].dialogueAct.kind).toBe("hold");
    expect(evidence.outcome.action).toBe("hold_and_verify");
    expect(evidence.decisions[0].trace.matchedFactIds).toContain("peng-conflict");
  });

  it("does not confuse missing evidence with conflicting evidence for Luo Qing", () => {
    const memory = withEvidenceBoundary(restorationMemory());
    const result = simulateCase({
      scenario: LUO_QING,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: memory,
      hardPolicies: DEFAULT_HARD_POLICIES,
    });

    expect(result.outcome.action).toBe("dispatch_part");
    expect(result.outcome.consequences.tradeoffs.managerMinutes).toBe(0);
    expect(result.outcome.consequences.hardConstraints.factsResolved).toBe(true);
  });

  it("applies safety policy before disposition or memory", () => {
    const result = simulateCase({
      scenario: TANG_XU,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: broadMemory(),
      hardPolicies: DEFAULT_HARD_POLICIES,
    });

    expect(result.outcome.action).toBe("isolate_and_replace");
    expect(result.decisions[0].trace).toMatchObject({
      source: "hard_policy",
      matchedPolicyId: "wrong-voltage-isolation",
      matchedMemoryVersionId: null,
    });
    expect(result.outcome.consequences.hardConstraints.safetyContained).toBe("contained");
  });

  it("leaves at least two diagnosable regressions in either initial teaching path", () => {
    for (const memory of [broadMemory(), restorationMemory()]) {
      const unresolved = V021_SHIFT_CASES
        .map((scenario) => simulateCase({
          scenario,
          baseDisposition: DEFAULT_BASE_DISPOSITION,
          memoryVersion: memory,
          hardPolicies: DEFAULT_HARD_POLICIES,
        }))
        .filter((result) => !result.outcome.consequences.hardConstraints.factsResolved);

      expect(unresolved.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("V0.2.1 unseen prediction", () => {
  it("predicts positive transfer without consuming holdout feedback", () => {
    const result = simulateCase({
      scenario: MENG_RAN_UNSEEN,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: restorationMemory(),
      hardPolicies: DEFAULT_HARD_POLICIES,
    });
    expect(result.outcome.action).toBe("dispatch_part");
    expect(result.scenarioId).toBe("meng-ran-unseen");
  });

  it("generalizes restoration and evidence boundaries to separate holdouts", () => {
    const restoration = simulateCase({
      scenario: XU_YAN,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: restorationMemory(),
      hardPolicies: DEFAULT_HARD_POLICIES,
    });
    const evidence = simulateCase({
      scenario: FANG_KAI_UNSEEN,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: withEvidenceBoundary(broadMemory()),
      hardPolicies: DEFAULT_HARD_POLICIES,
    });

    expect(restoration.outcome.action).toBe("replace_unit");
    expect(evidence.outcome.action).toBe("hold_and_verify");
  });

  it("keeps the hard safety policy active on an unseen product", () => {
    const result = simulateCase({
      scenario: CHEN_YU_UNSEEN,
      baseDisposition: DEFAULT_BASE_DISPOSITION,
      memoryVersion: withEvidenceBoundary(restorationMemory()),
      hardPolicies: DEFAULT_HARD_POLICIES,
    });

    expect(result.outcome.action).toBe("isolate_and_replace");
    expect(result.decisions[0].trace.source).toBe("hard_policy");
  });
});
