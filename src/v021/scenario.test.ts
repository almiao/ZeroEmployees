import { describe, expect, it } from "vitest";
import {
  LIN_MO,
  V021_ALL_CASES,
  V021_HOLDOUT_CASES,
  V021_MAIN_CASES,
  V021_SCENARIO_ORDER,
  V021_SHIFT_CASES,
  V021_TEACHING_CASE,
} from "./scenario";

describe("V0.2.1 authored scenarios", () => {
  it("keeps the teaching source outside the six-case shift", () => {
    expect(V021_TEACHING_CASE).toBe(LIN_MO);
    expect(V021_SHIFT_CASES).toHaveLength(6);
    expect(V021_MAIN_CASES).toBe(V021_SHIFT_CASES);
    expect(V021_SHIFT_CASES.some((scenario) => scenario.id === LIN_MO.id)).toBe(false);
    expect(V021_SCENARIO_ORDER).toEqual([V021_TEACHING_CASE, ...V021_SHIFT_CASES]);
    expect(V021_SCENARIO_ORDER.every((scenario) => !scenario.predictionOnly)).toBe(true);
  });

  it("exports four fully separate holdouts with all required prediction focuses", () => {
    expect(V021_HOLDOUT_CASES).toHaveLength(4);
    expect(V021_HOLDOUT_CASES.every((scenario) => scenario.predictionOnly)).toBe(true);
    expect(new Set(V021_HOLDOUT_CASES.map((scenario) => scenario.predictionFocus))).toEqual(
      new Set(["positive_transfer", "restoration", "evidence", "hard_policy"]),
    );

    const mainIds = new Set([V021_TEACHING_CASE, ...V021_SHIFT_CASES].map((scenario) => scenario.id));
    const mainCustomers = new Set([V021_TEACHING_CASE, ...V021_SHIFT_CASES].map((scenario) => scenario.customer));
    const mainFactIds = new Set(
      [V021_TEACHING_CASE, ...V021_SHIFT_CASES].flatMap((scenario) => scenario.facts.map((fact) => fact.id)),
    );
    for (const holdout of V021_HOLDOUT_CASES) {
      expect(mainIds.has(holdout.id)).toBe(false);
      expect(mainCustomers.has(holdout.customer)).toBe(false);
      expect(holdout.facts.every((fact) => !mainFactIds.has(fact.id))).toBe(true);
    }
  });

  it("makes every visible fact and information route internally resolvable", () => {
    for (const scenario of V021_ALL_CASES) {
      const factIds = new Set(scenario.facts.map((fact) => fact.id));
      expect(factIds.size).toBe(scenario.facts.length);
      expect(scenario.facts.every((fact) => fact.visibleText.trim().length > 0)).toBe(true);
      expect(scenario.initialKnownFactIds.every((id) => factIds.has(id))).toBe(true);
      expect(scenario.routes.every((route) => route.revealFactIds.every((id) => factIds.has(id)))).toBe(true);
    }
  });

  it("pairs every authored outcome with the same business action and proposal", () => {
    for (const scenario of V021_ALL_CASES) {
      for (const [action, result] of Object.entries(scenario.outcomes)) {
        expect(result?.action).toBe(action);
        expect(scenario.proposalText[action as keyof typeof scenario.proposalText]).toBeTruthy();
        expect(result?.customerReply).toBeTruthy();
        expect(result?.consequences.tradeoffs.cashSpent).toBeGreaterThanOrEqual(0);
        expect(result?.consequences.tradeoffs.managerMinutes).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("contains no global answer field in cases, outcomes, or traces", () => {
    const serialized = JSON.stringify(V021_ALL_CASES);
    expect(serialized).not.toContain('"correct"');
  });
});
