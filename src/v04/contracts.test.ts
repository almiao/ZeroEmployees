import { describe, expect, it } from "vitest";
import {
  applyCashExpansion,
  applyLoanExpansion,
  CLIENT_NAME,
  EXPANSION_COST,
  EXPANSION_LOAN_PRINCIPAL,
  EXPANSION_LOAN_REPAYMENT,
  FULL_CONTRACT,
  INITIAL_COMPANY,
  settleContract,
  TRIAL_CONTRACT,
  TRIAL_CONTRACT_NUMBER,
} from "./contracts";

describe("V0.4 contract constants", () => {
  it("keeps client disposition budgets separate from company cash", () => {
    expect(INITIAL_COMPANY).toEqual({ cash: 800, loanBalance: 0 });
    expect(CLIENT_NAME).toBe("澜川科技");
    expect(TRIAL_CONTRACT_NUMBER).toBe("LC-AF-T-001");
    expect(TRIAL_CONTRACT).toEqual({
      id: "lanchuan-trial",
      phase: "trial",
      caseCount: 8,
      dispositionBudget: 700,
      serviceFee: 1100,
      operatingCost: 350,
      onTimeTarget: 6,
      satisfactionTarget: 6,
      maxRepeatCases: 8,
      efficiencyLine: 600,
      qualityBonus: 150,
      efficiencyBonus: 150,
      metricPenalty: 200,
      incidentPenalty: 300,
    });
    expect(FULL_CONTRACT).toEqual({
      id: "lanchuan-full",
      phase: "full",
      caseCount: 16,
      dispositionBudget: 5000,
      serviceFee: 2600,
      operatingCost: 700,
      onTimeTarget: 14,
      satisfactionTarget: 14,
      maxRepeatCases: 2,
      efficiencyLine: 4500,
      qualityBonus: 400,
      efficiencyBonus: 200,
      metricPenalty: 300,
      incidentPenalty: 500,
    });
  });

  it("locks expansion costs and loan terms", () => {
    expect({ EXPANSION_COST, EXPANSION_LOAN_PRINCIPAL, EXPANSION_LOAN_REPAYMENT }).toEqual({
      EXPANSION_COST: 600,
      EXPANSION_LOAN_PRINCIPAL: 500,
      EXPANSION_LOAN_REPAYMENT: 650,
    });
  });
});

describe("V0.4 contract settlement", () => {
  it.each([
    {
      label: "blank 0/8",
      satisfiedCount: 0,
      recognizedServiceFee: 440,
      deliveryProfit: -310,
      retentionReason: "满意客户仅 0/8，低于最低验收线 4/8，甲方仅确认 40% 合同服务费",
    },
    {
      label: "below-line 3/8",
      satisfiedCount: 3,
      recognizedServiceFee: 440,
      deliveryProfit: -310,
      retentionReason: "满意客户仅 3/8，低于最低验收线 4/8，甲方仅确认 40% 合同服务费",
    },
    {
      label: "at-line 4/8",
      satisfiedCount: 4,
      recognizedServiceFee: 1_100,
      deliveryProfit: 350,
      retentionReason: null,
    },
  ])("retains service fees at the minimum acceptance boundary: $label", ({
    satisfiedCount,
    recognizedServiceFee,
    deliveryProfit,
    retentionReason,
  }) => {
    const settlement = settleContract(TRIAL_CONTRACT, {
      onTimeCount: satisfiedCount,
      satisfiedCount,
      repeatCaseCount: 0,
      majorIncidentCount: 0,
      dispositionSpend: 0,
    });

    expect(settlement).toMatchObject({
      recognizedServiceFee,
      qualityBonus: 0,
      efficiencyBonus: 0,
      penalties: 400,
      budgetOverage: 0,
      deliveryProfit,
      passed: false,
      terminated: false,
    });
    if (retentionReason === null) {
      expect(settlement.reasons).not.toEqual(expect.arrayContaining([
        expect.stringContaining("40% 合同服务费"),
      ]));
    } else {
      expect(settlement.reasons).toContain(retentionReason);
    }
  });

  it("settles an efficient trial without treating disposition spend as revenue", () => {
    expect(
      settleContract(TRIAL_CONTRACT, {
        onTimeCount: 8,
        satisfiedCount: 8,
        repeatCaseCount: 0,
        majorIncidentCount: 0,
        dispositionSpend: 585,
      }),
    ).toEqual({
      recognizedServiceFee: 1100,
      qualityBonus: 150,
      efficiencyBonus: 150,
      penalties: 0,
      budgetOverage: 0,
      deliveryProfit: 1050,
      passed: true,
      terminated: false,
      reasons: [],
    });
  });

  it("terminates and penalizes a failed full contract by each failed metric", () => {
    expect(
      settleContract(FULL_CONTRACT, {
        onTimeCount: 9,
        satisfiedCount: 9,
        repeatCaseCount: 4,
        majorIncidentCount: 2,
        dispositionSpend: 5600,
      }),
    ).toEqual({
      recognizedServiceFee: 1040,
      qualityBonus: 0,
      efficiencyBonus: 0,
      penalties: 1900,
      budgetOverage: 600,
      deliveryProfit: -2160,
      passed: false,
      terminated: true,
      reasons: [
        "按时结案未达标",
        "满意客户未达标",
        "二次售后超标",
        "发生 2 次品牌重大事故",
      ],
    });
  });

  it("terminates a full contract below ten satisfied customers without inventing other reasons", () => {
    expect(
      settleContract(FULL_CONTRACT, {
        onTimeCount: 14,
        satisfiedCount: 9,
        repeatCaseCount: 2,
        majorIncidentCount: 0,
        dispositionSpend: 4500,
      }),
    ).toEqual({
      recognizedServiceFee: 1040,
      qualityBonus: 0,
      efficiencyBonus: 0,
      penalties: 300,
      budgetOverage: 0,
      deliveryProfit: 40,
      passed: false,
      terminated: true,
      reasons: ["满意客户未达标"],
    });
  });
});

describe("V0.4 expansion accounting", () => {
  it("pays the expansion cost from company cash exactly once", () => {
    expect(applyCashExpansion({ cash: 1850, loanBalance: 0 })).toEqual({
      cash: 1250,
      loanBalance: 0,
    });
  });

  it("uses the expansion loan principal and records its repayment", () => {
    expect(applyLoanExpansion({ cash: 200, loanBalance: 0 })).toEqual({
      cash: 100,
      loanBalance: 650,
    });
  });

  it("rejects expansion when cash is insufficient", () => {
    expect(() => applyCashExpansion({ cash: 599, loanBalance: 0 })).toThrow(
      "公司现金不足以承接全量售后",
    );
  });

  it("rejects borrowing more than once in the same game", () => {
    expect(() => applyLoanExpansion({ cash: 200, loanBalance: 650 })).toThrow(
      "本局已经使用扩张借款",
    );
  });
});
