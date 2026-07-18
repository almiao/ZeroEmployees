import { canExecute, REQUIRED_TOOL_BY_ACTION } from "./notebook";
import type {
  AftersalesAction,
  AftersalesCaseDefinition,
  AuthorizationUse,
  AuthorityState,
  CaseRoute,
  CaseRun,
  ContractMetrics,
  ExperiencePage,
  NotebookVersion,
  SimulationInput,
} from "./types";

const EMPTY_AUTHORIZATION_USES: readonly AuthorizationUse[] = Object.freeze([]);

function freezeAuthorizationUses(
  uses: readonly AuthorizationUse[],
): readonly AuthorizationUse[] {
  return Object.freeze(uses.map((use) => Object.freeze({ ...use })));
}

const SCOPE_RANK = { exact: 3, bounded: 2, broad: 1 } as const;

interface BatchSimulationInput {
  readonly scenarios: readonly AftersalesCaseDefinition[];
  readonly notebook: NotebookVersion;
  readonly authority: AuthorityState;
  readonly budgetRemaining: number;
}

export interface BatchSimulationResult {
  readonly runs: readonly CaseRun[];
  readonly budgetRemaining: number;
}

function assertValidBudget(budgetRemaining: number): void {
  if (!Number.isFinite(budgetRemaining) || budgetRemaining < 0) {
    throw new Error("甲方处置预算必须是非负有限数值");
  }
}

function selectExperience(
  book: NotebookVersion,
  scenario: AftersalesCaseDefinition,
): ExperiencePage | null {
  let selected: ExperiencePage | null = null;

  for (const id of book.activePageIds) {
    const page = book.pagesById[id];
    if (!page) continue;
    const matches =
      page.option.problemKinds.some((kind) => scenario.problemKinds.includes(kind)) &&
      page.option.requiredEvidence.every((kind) => scenario.evidence.includes(kind)) &&
      page.option.requiredFlags.every((flag) => scenario.flags.includes(flag));
    if (!matches) continue;

    if (!selected || SCOPE_RANK[page.option.scope] > SCOPE_RANK[selected.option.scope]) {
      selected = page;
    }
  }

  return selected;
}

function selectRoute(
  scenario: AftersalesCaseDefinition,
  ladder: readonly AftersalesAction[],
): CaseRoute | null {
  for (const action of ladder) {
    const route = scenario.routes.find((candidate) => candidate.action === action);
    if (route) return route;
  }
  return null;
}

function pendingRun(scenario: AftersalesCaseDefinition, rationale: string): CaseRun {
  return Object.freeze({
    scenarioId: scenario.id,
    status: "owner_pending",
    action: "escalate",
    dispositionSpend: 0,
    onTime: false,
    satisfied: false,
    repeatCase: false,
    majorIncident: false,
    restoresUse: false,
    recalledPageId: null,
    rationale,
    summary: "等待老板处理，尚未形成客户结果。",
    authorizationUses: EMPTY_AUTHORIZATION_USES,
  });
}

export function simulateCase(input: SimulationInput): CaseRun {
  assertValidBudget(input.budgetRemaining);

  const page = selectExperience(input.notebook, input.scenario);
  if (!page) return pendingRun(input.scenario, "欧拉没有可引用的经验。");

  if (page.option.escalationFlags.some((flag) => input.scenario.flags.includes(flag))) {
    return pendingRun(input.scenario, "这笔售后命中了经验中需要老板确认的边界。");
  }

  const route = selectRoute(input.scenario, page.option.actionLadder);
  if (!route) return pendingRun(input.scenario, "经验没有覆盖可执行的处置方案。");

  const routeFitsExperience =
    Number.isFinite(route.cost) &&
    route.cost >= 0 &&
    route.cost <= page.option.autonomousSpendCap;
  const authorized =
    routeFitsExperience &&
    route.steps.length > 0 &&
    route.steps.every((step) => canExecute(step.action, step.cost, page.option, input.authority));
  if (!authorized) return pendingRun(input.scenario, "当前权限要求老板确认。");

  const hasBudget = route.cost <= input.budgetRemaining;
  if (!hasBudget) return pendingRun(input.scenario, "甲方处置预算不足。");

  return Object.freeze({
    scenarioId: input.scenario.id,
    status: "completed",
    action: route.action,
    dispositionSpend: route.cost,
    onTime: route.onTime,
    satisfied: route.satisfied,
    repeatCase: route.repeatCase,
    majorIncident: route.majorIncident,
    restoresUse: route.restoresUse,
    recalledPageId: page.id,
    rationale: `欧拉引用“${page.sentence}”并在权限内执行。`,
    summary: route.summary,
    authorizationUses: freezeAuthorizationUses(route.steps.map((step) => ({
      action: step.action,
      cost: step.cost,
      tool: REQUIRED_TOOL_BY_ACTION[step.action] ?? null,
      authorityCap: input.authority.actionCaps[step.action] ?? null,
      mode: "autonomous" as const,
    }))),
  });
}

export function simulateBatch(input: BatchSimulationInput): BatchSimulationResult {
  assertValidBudget(input.budgetRemaining);

  let budgetRemaining = input.budgetRemaining;
  const runs: CaseRun[] = [];

  for (const scenario of input.scenarios) {
    const run = simulateCase({
      scenario,
      notebook: input.notebook,
      authority: input.authority,
      budgetRemaining,
    });
    runs.push(run);
    if (run.status === "completed") {
      budgetRemaining = Math.max(0, budgetRemaining - run.dispositionSpend);
    }
  }

  return Object.freeze({
    runs: Object.freeze(runs),
    budgetRemaining,
  });
}

export function metricsForRuns(runs: readonly CaseRun[]): ContractMetrics {
  const completed = runs.filter((run) => run.status === "completed");
  return Object.freeze({
    onTimeCount: completed.filter((run) => run.onTime).length,
    satisfiedCount: completed.filter((run) => run.satisfied).length,
    repeatCaseCount: completed.filter((run) => run.repeatCase).length,
    majorIncidentCount: completed.filter((run) => run.majorIncident).length,
    dispositionSpend: completed.reduce((sum, run) => sum + run.dispositionSpend, 0),
  });
}
