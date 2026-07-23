import type {
  CompanyState,
  ContractDefinition,
  ContractMetrics,
  ContractSettlement,
} from "./types";

export const INITIAL_COMPANY: CompanyState = { cash: 800, loanBalance: 0 };
export const CLIENT_NAME = "凌讯科技";
export const TRIAL_CONTRACT_NUMBER = "LC-AF-T-001";
export const EXPANSION_COST = 600;
export const EXPANSION_LOAN_PRINCIPAL = 500;
export const EXPANSION_LOAN_REPAYMENT = 650;

export const TRIAL_CONTRACT: ContractDefinition = {
  id: "AeroLink-trial",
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
};

export const FULL_CONTRACT: ContractDefinition = {
  id: "AeroLink-full",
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
};

export function settleContract(
  contract: ContractDefinition,
  metrics: ContractMetrics,
): ContractSettlement {
  const onTimePassed = metrics.onTimeCount >= contract.onTimeTarget;
  const satisfactionPassed = metrics.satisfiedCount >= contract.satisfactionTarget;
  const repeatPassed = metrics.repeatCaseCount <= contract.maxRepeatCases;
  const incidentPassed = metrics.majorIncidentCount === 0;
  const qualityPassed = onTimePassed && satisfactionPassed && repeatPassed && incidentPassed;
  const terminated =
    metrics.majorIncidentCount >= 2 ||
    (contract.phase === "full" && metrics.satisfiedCount < 10);
  const minimumAcceptance = Math.ceil(contract.caseCount / 2);
  const belowMinimumAcceptance = metrics.satisfiedCount < minimumAcceptance;

  const recognizedServiceFee = terminated || belowMinimumAcceptance
    ? Math.floor(contract.serviceFee * 0.4)
    : contract.serviceFee;
  const qualityBonus = qualityPassed ? contract.qualityBonus : 0;
  const efficiencyBonus =
    qualityPassed && metrics.dispositionSpend <= contract.efficiencyLine
      ? contract.efficiencyBonus
      : 0;
  const failedMetricCount = [onTimePassed, satisfactionPassed, repeatPassed].filter(
    (passed) => !passed,
  ).length;
  const penalties =
    failedMetricCount * contract.metricPenalty +
    metrics.majorIncidentCount * contract.incidentPenalty;
  const budgetOverage = Math.max(0, metrics.dispositionSpend - contract.dispositionBudget);
  const reasons: string[] = [];

  if (!onTimePassed) reasons.push("按时结案未达标");
  if (!satisfactionPassed) reasons.push("满意客户未达标");
  if (!repeatPassed) reasons.push("二次售后超标");
  if (!incidentPassed) reasons.push(`发生 ${metrics.majorIncidentCount} 次品牌重大事故`);
  if (belowMinimumAcceptance) {
    reasons.push(
      `满意客户仅 ${metrics.satisfiedCount}/${contract.caseCount}，低于最低验收线 ${minimumAcceptance}/${contract.caseCount}，甲方仅确认 40% 合同服务费`,
    );
  }

  return {
    recognizedServiceFee,
    qualityBonus,
    efficiencyBonus,
    penalties,
    budgetOverage,
    deliveryProfit:
      recognizedServiceFee +
      qualityBonus +
      efficiencyBonus -
      contract.operatingCost -
      penalties -
      budgetOverage,
    passed: qualityPassed && !terminated,
    terminated,
    reasons,
  };
}

export function applyCashExpansion(company: CompanyState): CompanyState {
  if (company.cash < EXPANSION_COST) {
    throw new Error("公司现金不足以承接全量售后");
  }

  return { ...company, cash: company.cash - EXPANSION_COST };
}

export function applyLoanExpansion(company: CompanyState): CompanyState {
  if (company.loanBalance > 0) {
    throw new Error("本局已经使用扩张借款");
  }

  return {
    ...company,
    cash: company.cash + EXPANSION_LOAN_PRINCIPAL - EXPANSION_COST,
    loanBalance: EXPANSION_LOAN_REPAYMENT,
  };
}
