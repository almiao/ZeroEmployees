import {
  applyCashExpansion,
  applyLoanExpansion,
  EXPANSION_COST,
  EXPANSION_LOAN_PRINCIPAL,
  EXPANSION_LOAN_REPAYMENT,
  FULL_CONTRACT,
  INITIAL_COMPANY,
  settleContract,
  TRIAL_CONTRACT,
} from "./contracts";
import {
  acknowledgeSupplement,
  applySupplementNotice,
  createNotebook,
  INITIAL_TRIAL_AUTHORITY,
  saveExperience,
} from "./notebook";
import {
  FULL_ONE_CASES,
  FULL_TWO_CASES,
  INSTALLATION_OPTIONS,
  MISSING_PART_OPTIONS,
  TRIAL_CASES,
} from "./scenarios";
import {
  metricsForRuns,
  operatingModelForRuns,
  simulateBatch,
  simulateCase,
} from "./simulation";
import { composeGuidedOption, guidedPageId } from "./teaching";
import {
  routeLockReason,
  routeUnlocked,
  requiredFindings,
  verificationAssessmentsAccurate,
  verificationOnTime,
  verificationRecord as buildVerificationRecord,
  type VerificationState,
} from "./verification";
import { verificationSpecFor } from "./verificationContent";
import type {
  AftersalesAction,
  AftersalesCaseDefinition,
  AuthorityState,
  CaseRoute,
  CaseRun,
  CompanyState,
  ContractSettlement,
  ExperienceOption,
  ExperienceScope,
  GameStage,
  GuidedTeachingChoices,
  NotebookVersion,
} from "./types";

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

export const REVIEW_EXPERIENCE_OPTIONS: Readonly<Record<string, ExperienceOption>> = deepFreeze({
  t04: {
    scope: "bounded",
    sentence:
      "遇到错发、签收或交付证据冲突时，我会先核对订单、物流和已有证据，再按召回、保价、补件或换新的成本顺序处理；已有证据反复提交时先请你确认。",
    problemKinds: ["delivery"],
    requiredEvidence: ["customer"],
    requiredFlags: [],
    actionLadder: [
      "verify",
      "recall_and_reship",
      "price_protect",
      "reship_part",
      "replace",
      "escalate",
    ],
    autonomousSpendCap: 1_200,
    escalationFlags: ["existing_evidence", "safety_risk"],
  },
  t07: {
    scope: "bounded",
    sentence:
      "商品无法使用、需要维修或客户有明确时限时，我会先排除安全风险，再按远程、上门、备用机、核验、维修或换新逐级恢复。",
    problemKinds: ["usability", "quality"],
    requiredEvidence: ["customer", "device"],
    requiredFlags: [],
    actionLadder: [
      "isolate",
      "remote_guide",
      "onsite_service",
      "loaner",
      "price_protect",
      "return",
      "replace",
      "verify",
      "repair",
      "escalate",
    ],
    autonomousSpendCap: 1_200,
    escalationFlags: [],
  },
  t03: {
    scope: "broad",
    sentence:
      "涉及保价、退货或保修例外时，我先看期限、商品状态和手册；X7 浸液标争议还要同时核对公告批次段、主板腐蚀和故障成因。",
    problemKinds: ["remedy", "history_conflict"],
    requiredEvidence: ["customer"],
    requiredFlags: [],
    actionLadder: [
      "price_protect",
      "return",
      "verify",
      "recall_and_reship",
      "onsite_service",
      "loaner",
      "repair",
      "replace",
      "escalate",
    ],
    autonomousSpendCap: 1_200,
    escalationFlags: ["evidence_conflict", "safety_risk"],
  },
  t08: {
    scope: "exact",
    sentence:
      "同一客户有多笔订单且序列号对不上时，我会先核对设备与订单绑定，再给正确订单补件；记录仍冲突或已经重复售后时先来问你。",
    problemKinds: ["history_conflict"],
    requiredEvidence: ["customer", "order"],
    requiredFlags: [],
    actionLadder: ["verify", "reship_part", "escalate"],
    autonomousSpendCap: 100,
    escalationFlags: ["evidence_conflict", "repeat_case"],
  },
  f04: {
    scope: "exact",
    sentence:
      "订单和物流已经有到货前破损证据时，我不会让客户重复举证；我会直接按已有证据安排换新，证据本身冲突时再请你确认。",
    problemKinds: ["delivery", "quality"],
    requiredEvidence: ["logistics", "photo"],
    requiredFlags: ["pre_delivery_damage", "existing_evidence"],
    actionLadder: ["replace"],
    autonomousSpendCap: 900,
    escalationFlags: ["evidence_conflict"],
  },
});

const EXPERIENCE_ACTION_LABELS: Readonly<Record<AftersalesAction, string>> = {
  verify: "先核对记录再处理",
  remote_guide: "先远程指导恢复使用",
  reship_part: "补发匹配的配件",
  recall_and_reship: "召回错件并重新发货",
  onsite_service: "安排上门服务",
  repair: "安排维修",
  loaner: "先提供备用设备",
  replace: "安排换新",
  return: "安排退货",
  price_protect: "进行保价或补偿",
  isolate: "先停用隔离，再按安全流程处理",
  escalate: "先请老板确认",
};

const EXPERIENCE_EVIDENCE_LABELS = {
  customer: "客户陈述",
  order: "订单记录",
  logistics: "物流记录",
  photo: "客户材料",
  device: "设备记录",
  account: "售后历史",
  policy: "售后政策",
} as const;

export function reviewExperienceOptionFor(
  scenario: AftersalesCaseDefinition,
  action: AftersalesAction,
): ExperienceOption {
  const authored = REVIEW_EXPERIENCE_OPTIONS[scenario.id];
  const spec = verificationSpecFor(scenario.id);
  const addDeepKnowledge = (option: ExperienceOption): ExperienceOption => spec
    ? {
        ...option,
        requiredChecks: requiredFindings(spec).map((finding) => finding.requirementLabel ?? finding.statement),
        manualClauseIds: [...new Set(spec.findings.flatMap(({ clauseId }) => clauseId ? [clauseId] : []))],
      }
    : option;
  if (authored) return deepFreeze(addDeepKnowledge(authored));
  const route = scenario.routes.find((candidate) => candidate.action === action);
  const evidence = scenario.evidence.map((kind) => EXPERIENCE_EVIDENCE_LABELS[kind]).join("、");
  return deepFreeze(addDeepKnowledge({
    scope: "exact",
    sentence: `再遇到“${scenario.title}”时，我会先核对${evidence}，确认材料相互支持后再${EXPERIENCE_ACTION_LABELS[action]}；材料冲突、涉及安全或超出权限时先问你。`,
    problemKinds: scenario.problemKinds,
    requiredEvidence: scenario.evidence,
    requiredFlags: scenario.flags,
    actionLadder: action === "escalate" ? ["escalate"] : [action, "escalate"],
    autonomousSpendCap: route?.cost ?? 0,
    escalationFlags: ["evidence_conflict", "safety_risk"],
  }));
}

export const FULL_AUTHORITY: AuthorityState = deepFreeze({
  enabledTools: [
    "evidence_lookup",
    "remote_guidance",
    "part_dispatch",
    "logistics_recall",
    "onsite_network",
    "repair_network",
    "loaner_network",
    "replacement_channel",
    "return_channel",
    "compensation_channel",
  ],
  actionCaps: {
    verify: 300,
    remote_guide: 20,
    reship_part: 100,
    recall_and_reship: 160,
    onsite_service: 250,
    repair: 500,
    loaner: 500,
    replace: 1_200,
    return: 200,
    price_protect: 200,
    isolate: 0,
    escalate: 0,
  },
});

export type GameEnding =
  | "terminated"
  | "overextended"
  | "small_stable"
  | "scaling"
  | "preferred_provider";

export interface RemediationBaseline {
  readonly trialRuns: readonly CaseRun[];
  readonly activePageIds: readonly string[];
}

export interface V04GameState {
  readonly version: 4;
  readonly sessionId: string;
  readonly stage: GameStage;
  readonly company: CompanyState;
  readonly notebook: NotebookVersion;
  readonly authority: AuthorityState;
  readonly trialRuns: readonly CaseRun[];
  readonly fullOneRuns: readonly CaseRun[];
  readonly fullTwoRuns: readonly CaseRun[];
  readonly trialSettlement: ContractSettlement | null;
  readonly fullSettlement: ContractSettlement | null;
  readonly remediationBaseline: RemediationBaseline | null;
  readonly trialBudgetRemaining: number;
  readonly fullBudgetRemaining: number;
  readonly openedCaseId: string | null;
  readonly auditedCaseIds: readonly string[];
  readonly skippedTeachingCaseIds: readonly ("t01" | "t05")[];
  readonly frozenActions: readonly AftersalesAction[];
  readonly expansionMode: "cash" | "loan" | null;
  readonly ending: GameEnding | null;
}

export type GameAction =
  | { readonly type: "restart"; readonly sessionId: string }
  | { readonly type: "start" }
  | {
      readonly type: "approve_guided_action";
      readonly caseId: "t01" | "t05";
      readonly action: AftersalesAction;
      readonly ownerReply?: string;
      readonly verificationState?: VerificationState;
    }
  | {
      readonly type: "save_experience";
      readonly caseId: "t01" | "t05";
      readonly scope?: ExperienceScope;
      readonly choices?: GuidedTeachingChoices;
    }
  | { readonly type: "skip_guided_teaching"; readonly caseId: "t01" | "t05" }
  | {
      readonly type: "save_review_experience";
      readonly caseId: string;
      readonly requiredChecks?: readonly string[];
    }
  | { readonly type: "submit_trial" }
  | { readonly type: "open_case"; readonly caseId: string }
  | { readonly type: "close_case" }
  | { readonly type: "deep_audit"; readonly caseId: string }
  | {
      readonly type: "take_over";
      readonly caseId: string;
      readonly action: AftersalesAction;
      readonly ownerReply?: string;
      readonly verificationState?: VerificationState;
    }
  | {
      readonly type: "recover_case";
      readonly caseId: string;
      readonly action: AftersalesAction;
      readonly correctionAnchor: string;
      readonly ownerReply?: string;
      readonly verificationState?: VerificationState;
    }
  | { readonly type: "change_authority"; readonly authority: AuthorityState }
  | { readonly type: "finish_remediation" }
  | { readonly type: "expand_with_cash" }
  | { readonly type: "expand_with_loan" }
  | { readonly type: "stay_small" }
  | { readonly type: "submit_full_one" }
  | { readonly type: "acknowledge_supplement"; readonly pageId: string }
  | { readonly type: "submit_full_two" }
  | { readonly type: "finish" };

export interface TakeoverAvailability {
  readonly allowed: boolean;
  readonly reason: string | null;
}

export interface FinancialSummary {
  readonly trialDeliveryProfit: number;
  readonly fullDeliveryProfit: number;
  readonly expansionInvestment: number;
  readonly borrowingInterest: number;
  readonly wholeGameProfit: number;
}

export const TRIAL_AUTONOMY_TARGET = 4;

export interface ExpansionReadiness {
  readonly ready: boolean;
  readonly autonomousCount: number;
  readonly ownerDependencyCount: number;
  readonly projectedAutonomousCount: number;
  readonly projectedOwnerDependencyCount: number;
  readonly reason: string;
}

export function expansionReadiness(state: V04GameState): ExpansionReadiness {
  const operating = operatingModelForRuns(state.trialRuns);
  const ownerDependencyCount = operating.ownerHandledCount + operating.ownerPendingCount;
  const ready = state.trialSettlement?.passed === true &&
    operating.autonomousCount >= TRIAL_AUTONOMY_TARGET;
  return Object.freeze({
    ready,
    autonomousCount: operating.autonomousCount,
    ownerDependencyCount,
    projectedAutonomousCount: operating.autonomousCount * 2,
    projectedOwnerDependencyCount: ownerDependencyCount * 2,
    reason: ready
      ? "本期已经证明常规订单可以脱离老板逐单处理。"
      : `当前只有 ${operating.autonomousCount}/8 笔由欧拉自主完成，扩大到 16 笔后老板仍会成为交付瓶颈。`,
  });
}

export function financialSummary(state: V04GameState): FinancialSummary {
  const trialDeliveryProfit = state.trialSettlement?.deliveryProfit ?? 0;
  const fullDeliveryProfit = state.fullSettlement?.deliveryProfit ?? 0;
  const expansionInvestment = state.expansionMode === null ? 0 : EXPANSION_COST;
  const borrowingInterest = state.expansionMode === "loan"
    ? EXPANSION_LOAN_REPAYMENT - EXPANSION_LOAN_PRINCIPAL
    : 0;
  return Object.freeze({
    trialDeliveryProfit,
    fullDeliveryProfit,
    expansionInvestment,
    borrowingInterest,
    wholeGameProfit:
      trialDeliveryProfit +
      fullDeliveryProfit -
      expansionInvestment -
      borrowingInterest,
  });
}

const EMPTY_RUNS: readonly CaseRun[] = deepFreeze([]);
const EMPTY_CASE_IDS: readonly string[] = deepFreeze([]);
const EMPTY_GUIDED_CASE_IDS: readonly ("t01" | "t05")[] = deepFreeze([]);

export function createGame(sessionId: string): V04GameState {
  return deepFreeze({
    version: 4,
    sessionId,
    stage: "welcome",
    company: { ...INITIAL_COMPANY },
    notebook: createNotebook("book-0"),
    authority: {
      enabledTools: [...INITIAL_TRIAL_AUTHORITY.enabledTools],
      actionCaps: { ...INITIAL_TRIAL_AUTHORITY.actionCaps },
    },
    trialRuns: EMPTY_RUNS,
    fullOneRuns: EMPTY_RUNS,
    fullTwoRuns: EMPTY_RUNS,
    trialSettlement: null,
    fullSettlement: null,
    remediationBaseline: null,
    trialBudgetRemaining: TRIAL_CONTRACT.dispositionBudget,
    fullBudgetRemaining: FULL_CONTRACT.dispositionBudget,
    openedCaseId: null,
    auditedCaseIds: EMPTY_CASE_IDS,
    skippedTeachingCaseIds: EMPTY_GUIDED_CASE_IDS,
    frozenActions: deepFreeze([]),
    expansionMode: null,
    ending: null,
  });
}

function ensureStage(state: V04GameState, stages: readonly GameStage[], message: string): void {
  if (!stages.includes(state.stage)) throw new Error(message);
}

function assertValidStateNumbers(state: V04GameState): void {
  const values = [
    state.company.cash,
    state.company.loanBalance,
    state.trialBudgetRemaining,
    state.fullBudgetRemaining,
  ];
  if (values.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new Error("经营状态包含非法数值");
  }
}

export function applySettlementCashFlow(
  company: CompanyState,
  deliveryProfit: number,
  repayDebt: boolean,
): CompanyState {
  const cashAfterDelivery = company.cash + deliveryProfit;
  let cash = Math.max(0, cashAfterDelivery);
  let loanBalance = company.loanBalance + Math.max(0, -cashAfterDelivery);
  if (repayDebt) {
    const repayment = Math.min(cash, loanBalance);
    cash -= repayment;
    loanBalance -= repayment;
  }
  return { ...company, cash, loanBalance };
}

function cloneAuthority(
  authority: AuthorityState,
  ceiling: AuthorityState,
  frozenActions: readonly AftersalesAction[],
): AuthorityState {
  const allowedTools = new Set(ceiling.enabledTools);
  if (authority.enabledTools.some((tool) => !allowedTools.has(tool))) {
    throw new Error("当前阶段不能授予未解锁或超额的自主权限");
  }
  for (const [action, cap] of Object.entries(authority.actionCaps)) {
    const maximum = ceiling.actionCaps[action as AftersalesAction];
    if (maximum === undefined || cap === undefined || cap > maximum) {
      throw new Error("当前阶段不能授予未解锁或超额的自主权限");
    }
    if (!Number.isFinite(cap) || cap < 0) {
      throw new Error("权限额度必须是非负有限数值");
    }
  }
  if (frozenActions.some((action) => authority.actionCaps[action] !== undefined)) {
    throw new Error("品牌事故冻结的自主权限不能恢复");
  }
  return {
    enabledTools: [...authority.enabledTools],
    actionCaps: { ...authority.actionCaps },
  };
}

function authorityCeilingForStage(stage: GameStage): AuthorityState {
  return stage === "trial_review" || stage === "remediation"
    ? INITIAL_TRIAL_AUTHORITY
    : FULL_AUTHORITY;
}

function applyIncidentFreeze(state: V04GameState): V04GameState {
  const frozenActions = [...state.frozenActions];
  for (const run of [...state.trialRuns, ...state.fullOneRuns, ...state.fullTwoRuns]) {
    if (run.status === "completed" && run.majorIncident && !frozenActions.includes(run.action)) {
      frozenActions.push(run.action);
    }
  }
  const actionCaps = { ...state.authority.actionCaps };
  for (const action of frozenActions) delete actionCaps[action];
  return deepFreeze({
    ...state,
    authority: { enabledTools: [...state.authority.enabledTools], actionCaps },
    frozenActions,
  });
}

interface CurrentBatch {
  readonly scenarios: readonly AftersalesCaseDefinition[];
  readonly runs: readonly CaseRun[];
  readonly budgetRemaining: number;
  readonly runField: "trialRuns" | "fullOneRuns" | "fullTwoRuns";
  readonly budgetField: "trialBudgetRemaining" | "fullBudgetRemaining";
}

function currentBatch(state: V04GameState): CurrentBatch {
  if (state.stage === "trial_review" || state.stage === "remediation") {
    return {
      scenarios: TRIAL_CASES,
      runs: state.trialRuns,
      budgetRemaining: state.trialBudgetRemaining,
      runField: "trialRuns",
      budgetField: "trialBudgetRemaining",
    };
  }
  if (state.stage === "full_one_review") {
    return {
      scenarios: FULL_ONE_CASES,
      runs: state.fullOneRuns,
      budgetRemaining: state.fullBudgetRemaining,
      runField: "fullOneRuns",
      budgetField: "fullBudgetRemaining",
    };
  }
  if (state.stage === "full_two_review") {
    return {
      scenarios: FULL_TWO_CASES,
      runs: state.fullTwoRuns,
      budgetRemaining: state.fullBudgetRemaining,
      runField: "fullTwoRuns",
      budgetField: "fullBudgetRemaining",
    };
  }
  throw new Error("当前阶段没有可处理的售后单");
}

function retryPending(
  batch: CurrentBatch,
  notebook: NotebookVersion,
  authority: AuthorityState,
): { readonly runs: readonly CaseRun[]; readonly budgetRemaining: number } {
  let budgetRemaining = batch.budgetRemaining;
  const runById = new Map(batch.runs.map((run) => [run.scenarioId, run]));
  const runs = batch.scenarios.map((scenario) => {
    const previous = runById.get(scenario.id);
    if (previous?.status === "completed") return previous;
    const retried = simulateCase({ scenario, notebook, authority, budgetRemaining });
    if (retried.status === "completed") {
      budgetRemaining = Math.max(0, budgetRemaining - retried.dispositionSpend);
    }
    return retried;
  });
  return { runs, budgetRemaining };
}

function withRetriedPending(
  state: V04GameState,
  notebook: NotebookVersion,
  authority: AuthorityState,
): V04GameState {
  const batch = currentBatch(state);
  const retried = retryPending(batch, notebook, authority);
  return applyIncidentFreeze(
    deepFreeze({
      ...state,
      notebook,
      authority,
      [batch.runField]: retried.runs,
      [batch.budgetField]: retried.budgetRemaining,
    }),
  );
}

function guidedWindow(caseId: "t01" | "t05"): string {
  return `guided-${caseId}`;
}

function guidedCaseHandled(state: V04GameState, caseId: "t01" | "t05"): boolean {
  return state.skippedTeachingCaseIds.includes(caseId) ||
    state.notebook.usedTeachingWindows.includes(guidedWindow(caseId));
}

function ensureGuidedCaseAvailable(state: V04GameState, caseId: "t01" | "t05"): void {
  if (caseId === "t05" && !guidedCaseHandled(state, "t01")) {
    throw new Error("请先处理第一笔引导售后，再继续下一笔");
  }
  if (guidedCaseHandled(state, caseId)) throw new Error(`教学案例 ${caseId} 已经处理`);
}

function guidedScenario(caseId: "t01" | "t05"): AftersalesCaseDefinition {
  const scenario = TRIAL_CASES.find(({ id }) => id === caseId);
  if (!scenario) throw new Error(`缺少引导案例 ${caseId}`);
  return scenario;
}

const GUIDED_ACTION_LABELS: Readonly<Partial<Record<AftersalesAction, string>>> = {
  remote_guide: "远程指导安装",
  reship_part: "补发缺少的配件",
  price_protect: "补偿自购原装配件",
  replace: "整机换新",
};

function normalizedOwnerReply(reply: string | undefined): string | null {
  if (reply === undefined) return null;
  const normalized = reply.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (!normalized) throw new Error("请先在会话中回复客户");
  if (normalized.length > 500) throw new Error("客户回复不能超过 500 字");
  return normalized;
}

function deepCaseResolution(
  caseId: string,
  action: AftersalesAction,
  state: VerificationState | undefined,
) {
  if (!state) return null;
  const spec = verificationSpecFor(caseId);
  if (!spec) return null;
  if (!routeUnlocked(spec, state, action)) {
    throw new Error(routeLockReason(spec, state, action) ?? "深单核验尚未完成");
  }
  return {
    verificationRecord: buildVerificationRecord(spec, state),
    citedClauseIds: [...state.citedClauseIds],
    responseTurns: state.responseTurns,
    onTime: verificationOnTime(spec, state),
    qualityAuditPassed: state.citedClauseIds.length > 0 && verificationAssessmentsAccurate(spec, state),
  } as const;
}

function guidedOwnerRun(
  scenario: AftersalesCaseDefinition,
  route: CaseRoute,
  ownerReply?: string,
  verificationState?: VerificationState,
): CaseRun {
  const reply = normalizedOwnerReply(ownerReply);
  const deepCase = deepCaseResolution(scenario.id, route.action, verificationState);
  return deepFreeze({
    scenarioId: scenario.id,
    status: "completed",
    action: route.action,
    dispositionSpend: route.cost,
    onTime: route.onTime && (deepCase?.onTime ?? true),
    satisfied: route.satisfied,
    repeatCase: route.repeatCase,
    majorIncident: route.majorIncident,
    restoresUse: route.restoresUse,
    recalledPageId: null,
    rationale: `老板直接接待客户并亲自执行“${GUIDED_ACTION_LABELS[route.action] ?? route.action}”；欧拉只在旁听。`,
    summary: route.summary,
    authorizationUses: route.steps.map((step) => ({
      action: step.action,
      cost: step.cost,
      tool: null,
      authorityCap: null,
      mode: "owner" as const,
    })),
    attempts: [{
      action: route.action,
      mode: "owner" as const,
      correctionAnchor: null,
      ownerReply: reply,
    }],
    ...(deepCase ?? {}),
  });
}

function approveGuidedAction(
  state: V04GameState,
  caseId: "t01" | "t05",
  action: AftersalesAction,
  ownerReply?: string,
  verificationState?: VerificationState,
): V04GameState {
  ensureStage(state, ["teaching"], "当前阶段不能处理带教订单");
  ensureGuidedCaseAvailable(state, caseId);
  if (state.trialRuns.some((run) => run.scenarioId === caseId)) {
    throw new Error("这笔订单已经完成处置");
  }
  const scenario = guidedScenario(caseId);
  const route = scenario.routes.find((candidate) => candidate.action === action);
  if (!route) throw new Error("这笔订单没有这种处置方案");
  if (route.cost > state.trialBudgetRemaining) throw new Error("甲方处置预算不足");
  return applyIncidentFreeze(deepFreeze({
    ...state,
    trialRuns: [...state.trialRuns, guidedOwnerRun(
      scenario,
      route,
      ownerReply,
      verificationState,
    )],
    trialBudgetRemaining: state.trialBudgetRemaining - route.cost,
  }));
}

function ensureGuidedActionApproved(
  state: V04GameState,
  caseId: "t01" | "t05",
): V04GameState {
  if (state.trialRuns.some((run) => run.scenarioId === caseId)) return state;
  return approveGuidedAction(state, caseId, guidedScenario(caseId).efficientAction);
}

function openTrialWhenReady(state: V04GameState): V04GameState {
  const ready = (["t01", "t05"] as const).every((caseId) => guidedCaseHandled(state, caseId));
  if (!ready) return state;
  const completedIds = new Set(state.trialRuns.map(({ scenarioId }) => scenarioId));
  const remainingScenarios = TRIAL_CASES.filter(({ id }) => !completedIds.has(id));
  const simulation = simulateBatch({
    scenarios: remainingScenarios,
    notebook: state.notebook,
    authority: state.authority,
    budgetRemaining: state.trialBudgetRemaining,
  });
  const runsById = new Map(
    [...state.trialRuns, ...simulation.runs].map((run) => [run.scenarioId, run]),
  );
  return applyIncidentFreeze(
    deepFreeze({
      ...state,
      stage: "trial_review",
      trialRuns: TRIAL_CASES.map(({ id }) => runsById.get(id)!),
      trialBudgetRemaining: simulation.budgetRemaining,
      openedCaseId: null,
    }),
  );
}

function guidedTeachingInput(
  action: Extract<GameAction, { type: "save_experience" }>,
): { readonly option: ExperienceOption; readonly pageId: string } {
  const attachChecks = (option: ExperienceOption): ExperienceOption => {
    const spec = verificationSpecFor(action.caseId);
    if (!spec) return option;
    return {
      ...option,
      requiredChecks: requiredFindings(spec).map((finding) =>
        finding.requirementLabel ?? finding.statement),
      manualClauseIds: [...new Set(spec.findings.flatMap(({ clauseId }) =>
        clauseId ? [clauseId] : []))],
    };
  };
  if (action.choices && action.scope) {
    throw new Error("引导教学不能同时提供两种写入方式");
  }
  if (action.choices) {
    return {
      option: attachChecks(composeGuidedOption(action.caseId, action.choices)),
      pageId: guidedPageId(action.caseId, action.choices),
    };
  }
  if (!action.scope) throw new Error("引导教学缺少要写入的经验内容");
  const options = action.caseId === "t01" ? MISSING_PART_OPTIONS : INSTALLATION_OPTIONS;
  const option = options.find(({ scope }) => scope === action.scope);
  if (!option) throw new Error(`没有范围为 ${action.scope} 的经验候选`);
  return { option: attachChecks(option), pageId: `page-guided-${action.caseId}-${action.scope}` };
}

function saveGuidedExperience(
  state: V04GameState,
  action: Extract<GameAction, { type: "save_experience" }>,
): V04GameState {
  ensureStage(state, ["teaching"], "当前阶段不能保存引导经验");
  ensureGuidedCaseAvailable(state, action.caseId);
  const approved = ensureGuidedActionApproved(state, action.caseId);
  const { option, pageId } = guidedTeachingInput(action);
  const notebook = saveExperience(approved.notebook, {
    pageId,
    bookId: `book-${state.notebook.activePageIds.length + 1}`,
    teachingWindowId: guidedWindow(action.caseId),
    sourceCaseId: action.caseId,
    option,
  });
  return openTrialWhenReady(
    deepFreeze({ ...approved, notebook }),
  );
}

function skipGuidedExperience(
  state: V04GameState,
  caseId: "t01" | "t05",
): V04GameState {
  ensureStage(state, ["teaching"], "当前阶段不能跳过引导教学");
  ensureGuidedCaseAvailable(state, caseId);
  const approved = ensureGuidedActionApproved(state, caseId);
  return openTrialWhenReady(deepFreeze({
    ...approved,
    skippedTeachingCaseIds: [...approved.skippedTeachingCaseIds, caseId],
  }));
}

function saveReviewExperience(
  state: V04GameState,
  caseId: string,
  selectedRequiredChecks?: readonly string[],
): V04GameState {
  if (caseId === "f04" && state.stage !== "full_one_review") {
    throw new Error("F04 复盘只能在全量第一批进行");
  }
  ensureStage(
    state,
    ["trial_review", "remediation", "full_one_review", "full_two_review"],
    "当前阶段不能确认复盘经验",
  );
  const batch = currentBatch(state);
  const scenario = batch.scenarios.find(({ id }) => id === caseId);
  const run = batch.runs.find(({ scenarioId }) => scenarioId === caseId);
  if (!scenario || !run) {
    throw new Error(`当前阶段没有售后单 ${caseId}`);
  }
  const lessonAction = run.status === "completed" ? run.action : scenario.efficientAction;
  const authoredOption = reviewExperienceOptionFor(scenario, lessonAction);
  const option = selectedRequiredChecks === undefined
    ? authoredOption
    : {
        ...authoredOption,
        requiredChecks: [...new Set(selectedRequiredChecks.filter((check) =>
          authoredOption.requiredChecks?.includes(check)))],
      };
  const notebook = saveExperience(state.notebook, {
    pageId: `page-review-${caseId}`,
    bookId: `book-${state.notebook.activePageIds.length + 1}`,
    teachingWindowId: `review-${caseId}`,
    sourceCaseId: caseId,
    option,
  });
  return withRetriedPending(
    state,
    notebook,
    state.authority,
  );
}

function visibleCase(state: V04GameState, caseId: string): AftersalesCaseDefinition {
  const scenario = currentBatch(state).scenarios.find(({ id }) => id === caseId);
  if (!scenario) throw new Error(`当前阶段没有售后单 ${caseId}`);
  return scenario;
}

function manualRun(
  scenario: AftersalesCaseDefinition,
  route: CaseRoute,
  ownerReply?: string,
  verificationState?: VerificationState,
): CaseRun {
  const reply = normalizedOwnerReply(ownerReply);
  const deepCase = deepCaseResolution(scenario.id, route.action, verificationState);
  return deepFreeze({
    scenarioId: scenario.id,
    status: "completed",
    action: route.action,
    dispositionSpend: route.cost,
    onTime: route.onTime && (deepCase?.onTime ?? true),
    satisfied: route.satisfied,
    repeatCase: route.repeatCase,
    majorIncident: route.majorIncident,
    restoresUse: route.restoresUse,
    recalledPageId: null,
    rationale: `老板依据这笔售后的完整记录，亲自执行“${route.summary}”`,
    summary: route.summary,
    authorizationUses: route.steps.map((step) => ({
      action: step.action,
      cost: step.cost,
      tool: null,
      authorityCap: null,
      mode: "owner" as const,
    })),
    attempts: [{
      action: route.action,
      mode: "owner" as const,
      correctionAnchor: null,
      ownerReply: reply,
    }],
    ...(deepCase ?? {}),
  });
}

export function takeoverAvailability(
  state: V04GameState,
  caseId: string,
  action: AftersalesAction,
  allowRecovery = false,
): TakeoverAvailability {
  const reviewStages: readonly GameStage[] = [
    "trial_review",
    "remediation",
    "full_one_review",
    "full_two_review",
  ];
  if (!reviewStages.includes(state.stage)) {
    return { allowed: false, reason: "当前阶段不能亲自接管售后" };
  }
  const batch = currentBatch(state);
  const scenario = batch.scenarios.find(({ id }) => id === caseId);
  const oldRun = batch.runs.find((run) => run.scenarioId === caseId);
  if (!scenario || !oldRun) {
    return { allowed: false, reason: `当前阶段没有售后单 ${caseId}` };
  }
  // A completed attempt is not the same thing as a closed customer case. The
  // conversation remains recoverable until the customer accepts a workable
  // final route; response efficiency, repeat-contact and incident flags are retained as costs.
  const recoverable = oldRun.status === "completed" && !oldRun.satisfied;
  if (oldRun.status === "completed" && (!allowRecovery || !recoverable)) {
    return { allowed: false, reason: "这笔售后已经结案" };
  }

  const route = scenario.routes.find((candidate) => candidate.action === action);
  if (!route) {
    return { allowed: false, reason: "这笔售后没有这种处置方案" };
  }

  const trial = batch.runField === "trialRuns";
  const contractBudget = trial
    ? TRIAL_CONTRACT.dispositionBudget
    : FULL_CONTRACT.dispositionBudget;
  const contractRuns = trial
    ? state.trialRuns
    : [...state.fullOneRuns, ...state.fullTwoRuns];
  const currentOverage = Math.max(
    0,
    metricsForRuns(contractRuns).dispositionSpend - contractBudget,
  );
  const addedOverage = Math.max(0, route.cost - batch.budgetRemaining);
  if (currentOverage + addedOverage > state.company.cash) {
    return { allowed: false, reason: "甲方处置预算和公司现金不足" };
  }

  return { allowed: true, reason: null };
}

function takeOver(
  state: V04GameState,
  caseId: string,
  action: AftersalesAction,
  ownerReply?: string,
  verificationState?: VerificationState,
): V04GameState {
  const availability = takeoverAvailability(state, caseId, action);
  if (!availability.allowed) {
    throw new Error(availability.reason ?? "这笔售后暂时不能接管");
  }
  const batch = currentBatch(state);
  const scenario = visibleCase(state, caseId);
  const route = scenario.routes.find((candidate) => candidate.action === action)!;
  const runs = batch.runs.map((run) =>
    run.scenarioId === caseId
      ? manualRun(scenario, route, ownerReply, verificationState)
      : run,
  );
  return applyIncidentFreeze(
    deepFreeze({
      ...state,
      [batch.runField]: runs,
      [batch.budgetField]: Math.max(0, batch.budgetRemaining - route.cost),
    }),
  );
}

function recoverCase(
  state: V04GameState,
  caseId: string,
  action: AftersalesAction,
  correctionAnchor: string,
  ownerReply?: string,
  verificationState?: VerificationState,
): V04GameState {
  const batch = currentBatch(state);
  const previous = batch.runs.find((run) => run.scenarioId === caseId);
  if (!previous || previous.status !== "completed" || previous.satisfied) {
    throw new Error("这笔售后已经解决或当前不能继续处理");
  }
  if (!correctionAnchor.trim()) throw new Error("请先点出欧拉哪句话有问题");
  if (action === previous.action) throw new Error("请选择不同的处置方案解决客户问题");

  const availability = takeoverAvailability(state, caseId, action, true);
  if (!availability.allowed) throw new Error(availability.reason ?? "当前无法继续处理");
  const scenario = visibleCase(state, caseId);
  const route = scenario.routes.find((candidate) => candidate.action === action)!;
  const reply = normalizedOwnerReply(ownerReply);
  const deepCase = deepCaseResolution(caseId, action, verificationState);
  const ownerUses = route.steps.map((step) => ({
    action: step.action,
    cost: step.cost,
    tool: null,
    authorityCap: null,
    mode: "owner" as const,
  }));
  const previousWasOwnerHandled = previous.authorizationUses.some(({ mode }) => mode === "owner");
  const priorAttempts = previous.attempts?.length
    ? previous.attempts
    : [{
      action: previous.action,
      mode: previousWasOwnerHandled ? "owner" as const : "autonomous" as const,
      correctionAnchor: null,
    }];
  const previousAttemptMode = priorAttempts[priorAttempts.length - 1]?.mode;
  const recovered: CaseRun = deepFreeze({
    ...previous,
    action: route.action,
    dispositionSpend: previous.dispositionSpend + route.cost,
    onTime: previous.onTime && route.onTime && (deepCase?.onTime ?? true),
    satisfied: route.satisfied,
    repeatCase: previous.repeatCase || route.repeatCase,
    majorIncident: previous.majorIncident || route.majorIncident,
    restoresUse: route.restoresUse,
    rationale: previousAttemptMode === "owner"
      ? `${previous.rationale} 客户拒绝“${correctionAnchor}”后，老板根据核心诉求继续处理。`
      : `${previous.rationale} 老板指出“${correctionAnchor}”的问题，并接管后续会话。`,
    summary: `${previous.summary} 老板随后继续处理：${route.summary}`,
    authorizationUses: [...previous.authorizationUses, ...ownerUses],
    attempts: [...priorAttempts, {
      action: route.action,
      mode: "owner" as const,
      correctionAnchor,
      ownerReply: reply,
    }],
    ...(deepCase ?? {
      verificationRecord: previous.verificationRecord,
      citedClauseIds: previous.citedClauseIds,
      responseTurns: previous.responseTurns,
      qualityAuditPassed: previous.qualityAuditPassed,
    }),
  });
  const runs = batch.runs.map((run) => run.scenarioId === caseId ? recovered : run);
  return applyIncidentFreeze(deepFreeze({
    ...state,
    [batch.runField]: runs,
    [batch.budgetField]: Math.max(0, batch.budgetRemaining - route.cost),
  }));
}

function submitTrial(state: V04GameState): V04GameState {
  ensureStage(state, ["trial_review"], "当前阶段不能提交试运营");
  assertValidStateNumbers(state);
  const prepared = applyIncidentFreeze(state);
  const settlement = settleContract(TRIAL_CONTRACT, metricsForRuns(prepared.trialRuns));
  if (settlement.terminated) {
    return deepFreeze({
      ...prepared,
      stage: "final",
      company: applySettlementCashFlow(prepared.company, settlement.deliveryProfit, false),
      trialSettlement: settlement,
      ending: "terminated",
    });
  }
  if (settlement.passed) {
    return deepFreeze({
      ...prepared,
      stage: "trial_settlement",
      company: applySettlementCashFlow(prepared.company, settlement.deliveryProfit, false),
      trialSettlement: settlement,
    });
  }
  return deepFreeze({
    ...prepared,
    stage: "remediation",
    trialSettlement: settlement,
    remediationBaseline: {
      trialRuns: prepared.trialRuns,
      activePageIds: [...prepared.notebook.activePageIds],
    },
  });
}

function finishRemediation(state: V04GameState): V04GameState {
  ensureStage(state, ["remediation"], "当前阶段不能完成整改");
  assertValidStateNumbers(state);
  const settlement = settleContract(TRIAL_CONTRACT, metricsForRuns(state.trialRuns));
  const company = applySettlementCashFlow(state.company, settlement.deliveryProfit, false);
  if (settlement.passed) {
    return deepFreeze({
      ...state,
      stage: "trial_settlement",
      company,
      trialSettlement: settlement,
      remediationBaseline: null,
    });
  }
  const ending: GameEnding = settlement.terminated
    ? "terminated"
    : settlement.deliveryProfit > 0 && company.cash > 0 && company.loanBalance === 0
      ? "small_stable"
      : "overextended";
  return deepFreeze({
    ...state,
    stage: "final",
    company,
    trialSettlement: settlement,
    remediationBaseline: null,
    ending,
  });
}

function requirePassedTrial(state: V04GameState): void {
  if (!state.trialSettlement?.passed) throw new Error("试运营尚未通过");
  if (state.stage !== "trial_settlement") throw new Error("当前阶段不能选择扩张方式");
}

function expand(state: V04GameState, mode: "cash" | "loan"): V04GameState {
  requirePassedTrial(state);
  if (!expansionReadiness(state).ready) {
    throw new Error("当前运营方式仍然过度依赖老板，不能承接全量合同");
  }
  assertValidStateNumbers(state);
  const company = mode === "cash" ? applyCashExpansion(state.company) : applyLoanExpansion(state.company);
  const simulation = simulateBatch({
    scenarios: FULL_ONE_CASES,
    notebook: state.notebook,
    authority: FULL_AUTHORITY,
    budgetRemaining: state.fullBudgetRemaining,
  });
  const notebook = applySupplementNotice(state.notebook, "notice-2026-07-lci");
  return applyIncidentFreeze(
    deepFreeze({
      ...state,
      stage: "full_one_review",
      company,
      notebook,
      authority: FULL_AUTHORITY,
      fullOneRuns: simulation.runs,
      fullBudgetRemaining: simulation.budgetRemaining,
      expansionMode: mode,
      openedCaseId: null,
    }),
  );
}

function acknowledgeNotebookSupplement(
  state: V04GameState,
  pageId: string,
): V04GameState {
  ensureStage(state, ["full_one_review", "full_two_review"], "当前阶段没有待复核的补充通知");
  const notebook = acknowledgeSupplement(state.notebook, pageId);
  return withRetriedPending(state, notebook, state.authority);
}

function submitFullOne(state: V04GameState): V04GameState {
  ensureStage(state, ["full_one_review"], "当前阶段不能提交全量第一批");
  assertValidStateNumbers(state);
  const simulation = simulateBatch({
    scenarios: FULL_TWO_CASES,
    notebook: state.notebook,
    authority: state.authority,
    budgetRemaining: state.fullBudgetRemaining,
  });
  return applyIncidentFreeze(
    deepFreeze({
      ...state,
      stage: "full_two_review",
      fullTwoRuns: simulation.runs,
      fullBudgetRemaining: simulation.budgetRemaining,
      openedCaseId: null,
    }),
  );
}

function submitFullTwo(state: V04GameState): V04GameState {
  ensureStage(state, ["full_two_review"], "当前阶段不能提交全量第二批");
  assertValidStateNumbers(state);
  const settlement = settleContract(
    FULL_CONTRACT,
    metricsForRuns([...state.fullOneRuns, ...state.fullTwoRuns]),
  );
  return deepFreeze({
    ...state,
    stage: "final",
    company: applySettlementCashFlow(state.company, settlement.deliveryProfit, true),
    fullSettlement: settlement,
    ending: null,
  });
}

function finish(state: V04GameState): V04GameState {
  ensureStage(state, ["final"], "当前阶段不能生成经营结论");
  if (state.ending) return state;
  const runs = [...state.fullOneRuns, ...state.fullTwoRuns];
  const metrics = metricsForRuns(runs);
  let ending: GameEnding;
  if (state.trialSettlement?.terminated || state.fullSettlement?.terminated) {
    ending = "terminated";
  } else if (!state.fullSettlement) {
    ending = state.company.cash > INITIAL_COMPANY.cash && state.company.loanBalance === 0
      ? "small_stable"
      : "overextended";
  } else if (
    state.company.cash <= INITIAL_COMPANY.cash ||
    state.company.loanBalance > 0
  ) {
    ending = "overextended";
  } else {
    const scaleBase =
      state.fullSettlement.passed &&
      state.company.cash >= 2_500 &&
      metrics.majorIncidentCount === 0;
    if (!scaleBase) {
      ending = "small_stable";
    } else if (
      metrics.dispositionSpend <= FULL_CONTRACT.efficiencyLine &&
      metrics.repeatCaseCount <= 1
    ) {
      ending = "preferred_provider";
    } else {
      ending = "scaling";
    }
  }
  return deepFreeze({ ...state, ending });
}

export function gameReducer(state: V04GameState, action: GameAction): V04GameState {
  switch (action.type) {
    case "restart":
      ensureStage(state, ["final"], "只有完成本局后才能重新开始");
      return createGame(action.sessionId);
    case "start":
      ensureStage(state, ["welcome"], "当前阶段不能开始新合同");
      return deepFreeze({ ...state, stage: "teaching" });
    case "approve_guided_action":
      return approveGuidedAction(
        state,
        action.caseId,
        action.action,
        action.ownerReply,
        action.verificationState,
      );
    case "save_experience":
      return saveGuidedExperience(state, action);
    case "skip_guided_teaching":
      return skipGuidedExperience(state, action.caseId);
    case "save_review_experience":
      return saveReviewExperience(state, action.caseId, action.requiredChecks);
    case "submit_trial":
      return submitTrial(state);
    case "open_case":
      visibleCase(state, action.caseId);
      return deepFreeze({ ...state, openedCaseId: action.caseId });
    case "close_case":
      ensureStage(
        state,
        ["trial_review", "remediation", "full_one_review", "full_two_review"],
        "当前阶段不能关闭售后单",
      );
      return deepFreeze({ ...state, openedCaseId: null });
    case "deep_audit":
      visibleCase(state, action.caseId);
      if (state.openedCaseId !== action.caseId) throw new Error("请先打开这笔售后");
      if (state.auditedCaseIds.includes(action.caseId)) throw new Error("这笔售后已经深查过");
      return deepFreeze({
        ...state,
        auditedCaseIds: [...state.auditedCaseIds, action.caseId],
      });
    case "take_over":
      return takeOver(
        state,
        action.caseId,
        action.action,
        action.ownerReply,
        action.verificationState,
      );
    case "recover_case":
      return recoverCase(
        state,
        action.caseId,
        action.action,
        action.correctionAnchor,
        action.ownerReply,
        action.verificationState,
      );
    case "change_authority": {
      ensureStage(
        state,
        ["trial_review", "remediation", "full_one_review", "full_two_review"],
        "当前阶段不能调整权限",
      );
      const authority = cloneAuthority(
        action.authority,
        authorityCeilingForStage(state.stage),
        state.frozenActions,
      );
      return withRetriedPending(state, state.notebook, authority);
    }
    case "finish_remediation":
      return finishRemediation(state);
    case "expand_with_cash":
      return expand(state, "cash");
    case "expand_with_loan":
      return expand(state, "loan");
    case "stay_small":
      requirePassedTrial(state);
      return deepFreeze({
        ...state,
        stage: "final",
        ending: state.company.loanBalance > 0 ? "overextended" : "small_stable",
      });
    case "submit_full_one":
      return submitFullOne(state);
    case "acknowledge_supplement":
      return acknowledgeNotebookSupplement(state, action.pageId);
    case "submit_full_two":
      return submitFullTwo(state);
    case "finish":
      return finish(state);
    default: {
      const exhaustive: never = action;
      return exhaustive;
    }
  }
}
