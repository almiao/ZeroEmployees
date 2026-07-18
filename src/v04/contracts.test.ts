import { describe, expect, it } from "vitest";
import { FULL_CONTRACT, INITIAL_COMPANY, TRIAL_CONTRACT } from "./contracts";

describe("V0.4 contract constants", () => {
  it("keeps client disposition budgets separate from company cash", () => {
    expect(INITIAL_COMPANY).toEqual({ cash: 800, ownerEnergy: 8, loanBalance: 0 });
    expect(TRIAL_CONTRACT).toMatchObject({
      caseCount: 8,
      dispositionBudget: 700,
      serviceFee: 1100,
      operatingCost: 350,
      onTimeTarget: 6,
      satisfactionTarget: 6,
      efficiencyLine: 600,
    });
    expect(FULL_CONTRACT).toMatchObject({
      caseCount: 16,
      dispositionBudget: 5000,
      serviceFee: 2600,
      operatingCost: 700,
      onTimeTarget: 14,
      satisfactionTarget: 14,
      efficiencyLine: 4500,
    });
  });
});
