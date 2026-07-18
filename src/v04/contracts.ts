import type { CompanyState, ContractDefinition } from "./types";

export const INITIAL_COMPANY: CompanyState = { cash: 800, ownerEnergy: 8, loanBalance: 0 };
export const EXPANSION_COST = 600;
export const EXPANSION_LOAN_PRINCIPAL = 500;
export const EXPANSION_LOAN_REPAYMENT = 650;

export const TRIAL_CONTRACT: ContractDefinition = {
  id: "songlan-trial",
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
  id: "songlan-full",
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
