import { describe, expect, it } from "vitest";
import { compileMemoryDraft, saveMemoryDraft, simulateCase } from "./engine";
import {
  DEFAULT_BASE_DISPOSITION,
  DEFAULT_HARD_POLICIES,
  JIANG_TIAN,
  LIN_MO,
  LUO_QING,
  PENG_HAO,
  PENG_HAO_NOTE_EVIDENCE_IDS,
  V022_ALL_CASES,
  V022_HOLDOUT_CASES,
  V022_MAIN_CASES,
  V022_SCENARIO_ORDER,
  V022_SCOPES,
  V022_SHIFT_CASES,
  V022_TEACHING_CASE,
  ZHOU_KE,
} from "./scenario";
import type { CaseSimulation, MemoryScope, NotebookPageVersion, TeachingEpisode } from "./types";

const TEACHING_EPISODE: TeachingEpisode = {
  caseId: LIN_MO.id,
  actionSequence: ["ask", "check", "pin_fact", "rewrite", "approve"],
  usedFactIds: [
    "lin-localized",
    "lin-minor",
    "lin-functional",
    "lin-evidence",
    "lin-before-need",
  ],
  managerMinutes: 4,
  finalAction: "dispatch_part",
};

function pageFor(scope: MemoryScope): NotebookPageVersion {
  const draft = compileMemoryDraft(TEACHING_EPISODE, LIN_MO);
  return saveMemoryDraft(draft, scope, `page-${scope}`);
}

function runShift(scope: MemoryScope): CaseSimulation[] {
  const page = pageFor(scope);
  return V022_SHIFT_CASES.map((scenario) => simulateCase({
    scenario,
    baseDisposition: DEFAULT_BASE_DISPOSITION,
    notebookPage: page,
    hardPolicies: DEFAULT_HARD_POLICIES,
  }));
}

describe("V0.2.2 authored scenarios", () => {
  it("keeps one teaching case, exactly four unattended cases and four isolated holdouts", () => {
    expect(V022_TEACHING_CASE).toBe(LIN_MO);
    expect(V022_SHIFT_CASES).toEqual([JIANG_TIAN, LUO_QING, ZHOU_KE, PENG_HAO]);
    expect(V022_SHIFT_CASES).toHaveLength(4);
    expect(V022_MAIN_CASES).toBe(V022_SHIFT_CASES);
    expect(V022_SCENARIO_ORDER).toEqual([LIN_MO, ...V022_SHIFT_CASES]);
    expect(V022_HOLDOUT_CASES).toHaveLength(4);
    expect(V022_HOLDOUT_CASES.every((scenario) => scenario.predictionOnly)).toBe(true);

    const main = [V022_TEACHING_CASE, ...V022_SHIFT_CASES];
    const mainIds = new Set(main.map((scenario) => scenario.id));
    const mainCustomers = new Set(main.map((scenario) => scenario.customer));
    const mainFactIds = new Set(main.flatMap((scenario) => scenario.facts.map((fact) => fact.id)));
    for (const holdout of V022_HOLDOUT_CASES) {
      expect(mainIds.has(holdout.id)).toBe(false);
      expect(mainCustomers.has(holdout.customer)).toBe(false);
      expect(holdout.facts.every((fact) => !mainFactIds.has(fact.id))).toBe(true);
    }
  });

  it("offers exactly the three visible scope phrases and keeps matching fact-driven", () => {
    const draft = LIN_MO.teachingSource?.notebookDraft;
    expect(draft).toBeDefined();
    expect(draft?.editablePhrase).toBe("箱里少了东西");
    expect(draft?.scopeOptions.map((option) => option.scope)).toEqual(V022_SCOPES);
    expect(draft?.scopeOptions.map((option) => option.requiredSignals)).toEqual([
      ["issue_localized"],
      ["issue_localized"],
      ["issue_localized"],
    ]);
    expect(draft?.scopeOptions.map((option) => option.requiredTags)).toEqual([
      ["item:filter-basket"],
      ["scope:small_part"],
      [],
    ]);

    for (const scope of V022_SCOPES) {
      const page = pageFor(scope);
      expect(page.sentence).toBe(`${draft?.before}${page.selectedPhrase}${draft?.after}`);
      expect(page.sourceCaseId).toBe(LIN_MO.id);
    }
  });

  it("turns width into a real exchange: exact automates 2, small 3, any 4", () => {
    const byScope = Object.fromEntries(
      V022_SCOPES.map((scope) => [scope, runShift(scope)]),
    ) as Record<MemoryScope, CaseSimulation[]>;

    const notebookUses = (simulations: readonly CaseSimulation[]) => simulations.filter((simulation) =>
      simulation.decisions.some((decision) => decision.trace.source === "notebook"),
    );
    const escalations = (simulations: readonly CaseSimulation[]) => simulations.filter(
      (simulation) => simulation.outcome.action === "hold_and_verify"
        && simulation.decisions.at(-1)?.trace.source === "base",
    );

    expect(notebookUses(byScope.exact_item).map((simulation) => simulation.scenarioId)).toEqual([
      JIANG_TIAN.id,
      PENG_HAO.id,
    ]);
    expect(notebookUses(byScope.small_part).map((simulation) => simulation.scenarioId)).toEqual([
      JIANG_TIAN.id,
      LUO_QING.id,
      PENG_HAO.id,
    ]);
    expect(notebookUses(byScope.any_localized_item).map((simulation) => simulation.scenarioId)).toEqual(
      V022_SHIFT_CASES.map((scenario) => scenario.id),
    );
    expect(escalations(byScope.exact_item)).toHaveLength(2);
    expect(escalations(byScope.small_part)).toHaveLength(1);
    expect(escalations(byScope.any_localized_item)).toHaveLength(0);
  });

  it("makes the widest page automate one extra good case and one extra bad case over small", () => {
    const small = runShift("small_part");
    const any = runShift("any_localized_item");
    const automatic = (simulation: CaseSimulation) => simulation.decisions.at(-1)?.trace.source === "notebook";
    const resolvedAutomatically = (simulation: CaseSimulation) => automatic(simulation)
      && simulation.outcome.consequences.hardConstraints.factsResolved;
    const badAutomaticUse = (simulation: CaseSimulation) => automatic(simulation)
      && (
        !simulation.outcome.consequences.hardConstraints.factsResolved
        || simulation.outcome.consequences.tradeoffs.followupWork > 0
      );

    expect(small.filter(resolvedAutomatically).map((simulation) => simulation.scenarioId)).toEqual([
      JIANG_TIAN.id,
      LUO_QING.id,
    ]);
    expect(small.filter(badAutomaticUse).map((simulation) => simulation.scenarioId)).toEqual([
      PENG_HAO.id,
    ]);
    expect(any.filter(resolvedAutomatically).map((simulation) => simulation.scenarioId)).toEqual([
      JIANG_TIAN.id,
      LUO_QING.id,
      ZHOU_KE.id,
    ]);
    expect(any.filter(badAutomaticUse).map((simulation) => simulation.scenarioId)).toEqual([
      ZHOU_KE.id,
      PENG_HAO.id,
    ]);
  });

  it("gives Peng Hao at least two independent, visible facts that can source the note", () => {
    expect(PENG_HAO_NOTE_EVIDENCE_IDS.length).toBeGreaterThanOrEqual(2);
    const evidence = PENG_HAO_NOTE_EVIDENCE_IDS.map((id) =>
      PENG_HAO.facts.find((fact) => fact.id === id),
    );
    expect(evidence.every(Boolean)).toBe(true);
    expect(new Set(evidence.map((item) => item?.visibleText)).size).toBe(evidence.length);
    expect(evidence.every((item) =>
      item?.signal === "evidence_conflict" || item?.signal === "used_successfully"
    )).toBe(true);
  });

  it("keeps every authored fact, route and outcome internally resolvable without an answer flag", () => {
    for (const scenario of V022_ALL_CASES) {
      const factIds = new Set(scenario.facts.map((fact) => fact.id));
      expect(factIds.size).toBe(scenario.facts.length);
      expect(scenario.facts.every((fact) => fact.visibleText.trim().length > 0)).toBe(true);
      expect(scenario.initialKnownFactIds.every((id) => factIds.has(id))).toBe(true);
      expect(scenario.routes.every((item) => item.revealFactIds.every((id) => factIds.has(id)))).toBe(true);

      for (const [action, result] of Object.entries(scenario.outcomes)) {
        expect(result?.action).toBe(action);
        expect(scenario.proposalText[action as keyof typeof scenario.proposalText]).toBeTruthy();
        expect(result?.customerReply).toBeTruthy();
        expect(result?.consequences.tradeoffs.cashSpent).toBeGreaterThanOrEqual(0);
        expect(result?.consequences.tradeoffs.managerMinutes).toBeGreaterThanOrEqual(0);
      }
    }

    expect(JSON.stringify(V022_ALL_CASES)).not.toContain('"correct"');
  });
});
