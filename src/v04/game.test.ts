import { describe, expect, it } from "vitest";
import { FULL_CONTRACT, INITIAL_COMPANY, TRIAL_CONTRACT } from "./contracts";
import {
  FULL_AUTHORITY,
  REVIEW_EXPERIENCE_OPTIONS,
  createGame,
  expansionReadiness,
  financialSummary,
  gameReducer,
  takeoverAvailability,
  type V04GameState,
} from "./game";
import { INITIAL_TRIAL_AUTHORITY, REQUIRED_TOOL_BY_ACTION } from "./notebook";
import { SERVICE_MANUAL } from "./manual";
import { FULL_ONE_CASES, FULL_TWO_CASES, TRIAL_CASES } from "./scenarios";
import { metricsForRuns } from "./simulation";
import type { AftersalesAction, CaseRun, ContractSettlement } from "./types";
import { initialVerification } from "./verification";

function teachBroadTrial(sessionId = "session-happy"): V04GameState {
  let game = createGame(sessionId);
  game = gameReducer(game, { type: "start" });
  game = gameReducer(game, { type: "save_experience", caseId: "t01", scope: "broad" });
  return gameReducer(game, { type: "save_experience", caseId: "t05", scope: "broad" });
}

function passTrial(sessionId = "session-passing"): V04GameState {
  let game = teachBroadTrial(sessionId);
  game = gameReducer(game, { type: "save_review_experience", caseId: "t07" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t04" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t03" });
  return gameReducer(game, { type: "submit_trial" });
}

function blankTrial(sessionId = "session-blank"): V04GameState {
  let game = createGame(sessionId);
  game = gameReducer(game, { type: "start" });
  game = gameReducer(game, { type: "skip_guided_teaching", caseId: "t01" });
  game = gameReducer(game, { type: "skip_guided_teaching", caseId: "t05" });
  return game;
}

function routeRun(
  caseId: string,
  action: AftersalesAction,
  overrides: Partial<CaseRun> = {},
): CaseRun {
  const scenario = [...TRIAL_CASES, ...FULL_ONE_CASES, ...FULL_TWO_CASES].find(
    ({ id }) => id === caseId,
  );
  const route = scenario?.routes.find((candidate) => candidate.action === action);
  if (!scenario || !route) throw new Error(`测试售后路线不存在：${caseId}/${action}`);
  const status = overrides.status ?? "completed";
  const authorizationUses = overrides.authorizationUses ?? (status === "owner_pending"
    ? []
    : route.steps.map((step) => Object.freeze({
      action: step.action,
      cost: step.cost,
      tool: REQUIRED_TOOL_BY_ACTION[step.action] ?? null,
      authorityCap: FULL_AUTHORITY.actionCaps[step.action] ?? step.cost,
      mode: "autonomous" as const,
    })));
  return Object.freeze({
    scenarioId: scenario.id,
    status,
    action: route.action,
    dispositionSpend: route.cost,
    onTime: route.onTime,
    satisfied: route.satisfied,
    repeatCase: route.repeatCase,
    majorIncident: route.majorIncident,
    restoresUse: route.restoresUse,
    recalledPageId: null,
    authorizationUses: Object.freeze(authorizationUses),
    rationale: "测试中的具名人工处置。",
    summary: route.summary,
    ...overrides,
  });
}

const PASSED_TRIAL_SETTLEMENT: ContractSettlement = Object.freeze({
  recognizedServiceFee: TRIAL_CONTRACT.serviceFee,
  qualityBonus: TRIAL_CONTRACT.qualityBonus,
  efficiencyBonus: TRIAL_CONTRACT.efficiencyBonus,
  penalties: 0,
  budgetOverage: 0,
  deliveryProfit: 1_050,
  passed: true,
  terminated: false,
  reasons: [],
});

function finalFixture(
  overrides: Partial<V04GameState> = {},
  settlement: Partial<ContractSettlement> = {},
): V04GameState {
  const efficientRuns = [...FULL_ONE_CASES, ...FULL_TWO_CASES].map((scenario) =>
    routeRun(scenario.id, scenario.efficientAction),
  );
  return {
    ...createGame("ending-fixture"),
    stage: "final",
    company: { cash: 3_000, loanBalance: 0 },
    trialSettlement: PASSED_TRIAL_SETTLEMENT,
    fullSettlement: {
      recognizedServiceFee: FULL_CONTRACT.serviceFee,
      qualityBonus: FULL_CONTRACT.qualityBonus,
      efficiencyBonus: FULL_CONTRACT.efficiencyBonus,
      penalties: 0,
      budgetOverage: 0,
      deliveryProfit: 2_500,
      passed: true,
      terminated: false,
      reasons: [],
      ...settlement,
    },
    fullOneRuns: efficientRuns.slice(0, 8),
    fullTwoRuns: efficientRuns.slice(8),
    expansionMode: "cash",
    ...overrides,
  };
}

describe("V0.4 contract game", () => {
  it("derives whole-game profit without treating expansion principal as revenue", () => {
    const cashPath = finalFixture();
    expect(financialSummary(cashPath)).toEqual({
      trialDeliveryProfit: 1_050,
      fullDeliveryProfit: 2_500,
      expansionInvestment: 600,
      borrowingInterest: 0,
      wholeGameProfit: 2_950,
    });

    const loanPath = finalFixture({
      expansionMode: "loan",
      company: { cash: 3_600, loanBalance: 0 },
    });
    expect(financialSummary(loanPath)).toEqual({
      trialDeliveryProfit: 1_050,
      fullDeliveryProfit: 2_500,
      expansionInvestment: 600,
      borrowingInterest: 150,
      wholeGameProfit: 2_800,
    });
  });

  it("creates the exact immutable opening state and only starts into teaching", () => {
    const game = createGame("session-1");

    expect(game).toMatchObject({
      version: 4,
      sessionId: "session-1",
      stage: "welcome",
      company: INITIAL_COMPANY,
      trialRuns: [],
      fullOneRuns: [],
      fullTwoRuns: [],
      trialSettlement: null,
      fullSettlement: null,
      remediationBaseline: null,
      trialBudgetRemaining: 700,
      fullBudgetRemaining: 5_000,
      openedCaseId: null,
      auditedCaseIds: [],
      skippedTeachingCaseIds: [],
      frozenActions: [],
      expansionMode: null,
      ending: null,
    });
    expect(Object.isFrozen(game)).toBe(true);
    expect(Object.isFrozen(game.trialRuns)).toBe(true);
    expect(gameReducer(game, { type: "start" }).stage).toBe("teaching");
    expect(() => gameReducer(game, { type: "submit_trial" })).toThrow(
      "当前阶段不能提交试运营",
    );
  });

  it("records skipped teaching outside the notebook without changing its identity", () => {
    let game = gameReducer(createGame("session-skip-identity"), { type: "start" });
    const openingNotebook = game.notebook;
    const openingNotebookJson = JSON.stringify(openingNotebook);

    game = gameReducer(game, { type: "skip_guided_teaching", caseId: "t01" });

    expect(game.stage).toBe("teaching");
    expect(game.notebook).toBe(openingNotebook);
    expect(JSON.stringify(game.notebook)).toBe(openingNotebookJson);
    expect(game.notebook.usedTeachingWindows).toEqual([]);
    expect(game.skippedTeachingCaseIds).toEqual(["t01"]);
    expect(Object.isFrozen(game.skippedTeachingCaseIds)).toBe(true);
    expect(() => gameReducer(game, { type: "skip_guided_teaching", caseId: "t01" }))
      .toThrow("教学案例 t01 已经处理");
    expect(() =>
      gameReducer(game, { type: "save_experience", caseId: "t01", scope: "bounded" }),
    ).toThrow("教学案例 t01 已经处理");

    game = gameReducer(game, { type: "skip_guided_teaching", caseId: "t05" });
    expect(game.stage).toBe("trial_review");
    expect(game.notebook).toBe(openingNotebook);
    expect(game.skippedTeachingCaseIds).toEqual(["t01", "t05"]);
    expect(game.trialRuns.filter(({ status }) => status === "completed").map(({ scenarioId }) => scenarioId))
      .toEqual(["t01", "t05"]);
    expect(game.trialRuns.filter(({ status }) => status === "owner_pending")).toHaveLength(6);
  });

  it("lets the owner commit a deep-case disposition without completing a verification form", () => {
    const teaching = gameReducer(createGame("natural-deep-case"), { type: "start" });
    const handled = gameReducer(teaching, {
      type: "approve_guided_action",
      caseId: "t01",
      action: "reship_part",
      ownerReply: "我会补发缺少的充电器，并同步发送物流进度。",
      verificationState: initialVerification(),
    });

    expect(handled.trialRuns.find(({ scenarioId }) => scenarioId === "t01")).toMatchObject({
      action: "reship_part",
      satisfied: true,
      qualityAuditPassed: false,
      verificationRecord: [],
    });
  });

  it("passes the trial through fully manual service but cannot scale the owner-dependent process", () => {
    let game = blankTrial("manual-small-business");
    for (const scenario of TRIAL_CASES) {
      const run = game.trialRuns.find(({ scenarioId }) => scenarioId === scenario.id);
      if (run?.status === "owner_pending") {
        game = gameReducer(game, {
          type: "take_over",
          caseId: scenario.id,
          action: scenario.efficientAction,
        });
      }
    }

    game = gameReducer(game, { type: "submit_trial" });

    expect(game.stage).toBe("trial_settlement");
    expect(game.trialSettlement?.passed).toBe(true);
    expect(expansionReadiness(game)).toMatchObject({
      ready: false,
      autonomousCount: 0,
      ownerDependencyCount: 8,
      projectedOwnerDependencyCount: 16,
    });
    expect(() => gameReducer(game, { type: "expand_with_cash" })).toThrow(
      "当前运营方式仍然过度依赖老板",
    );
    expect(gameReducer(game, { type: "stay_small" }).ending).toBe("small_stable");
  });

  it("records the guided decision as owner work while Euler observes", () => {
    let game = gameReducer(createGame("guided-decision"), { type: "start" });
    game = gameReducer(game, {
      type: "approve_guided_action",
      caseId: "t01",
      action: "reship_part",
    });
    game = gameReducer(game, { type: "skip_guided_teaching", caseId: "t01" });

    game = gameReducer(game, {
      type: "approve_guided_action",
      caseId: "t05",
      action: "replace",
    });

    const run = game.trialRuns.find(({ scenarioId }) => scenarioId === "t05");
    expect(run?.rationale).toBe("老板直接接待客户并亲自执行“整机换新”；欧拉只在旁听。");
    expect(run?.summary).toMatch(/旧账号自动恢复绑定/);
    expect(run?.authorizationUses.every(({ mode }) => mode === "owner")).toBe(true);
    expect(game.trialBudgetRemaining).toBe(235);
  });

  it.each([
    ["保存", { type: "save_experience", caseId: "t05", scope: "bounded" } as const],
    ["跳过", { type: "skip_guided_teaching", caseId: "t05" } as const],
  ])("requires the first guided order before players can %s the second", (_label, action) => {
    const teaching = gameReducer(createGame("ordered-guidance"), { type: "start" });

    expect(() => gameReducer(teaching, action)).toThrow(
      "请先处理第一笔引导售后，再继续下一笔",
    );
  });

  it("plays a profitable preferred-provider path without hidden fallback", () => {
    let game = passTrial("session-real-path");
    const trialMetrics = metricsForRuns(game.trialRuns);

    expect(game.stage).toBe("trial_settlement");
    expect(game.trialSettlement?.passed).toBe(true);
    expect(trialMetrics).toEqual({
      onTimeCount: 6,
      satisfiedCount: 6,
      repeatCaseCount: 1,
      majorIncidentCount: 0,
      dispositionSpend: 365,
    });
    expect(game.trialRuns.find(({ scenarioId }) => scenarioId === "t07")?.status).toBe(
      "owner_pending",
    );
    const cashBeforeExpansion = game.company.cash;

    game = gameReducer(game, { type: "expand_with_cash" });
    expect(game.stage).toBe("full_one_review");
    expect(game.company.cash).toBe(cashBeforeExpansion - 600);
    expect(game.authority).toEqual(FULL_AUTHORITY);
    expect(game.notebook.pagesById["page-review-t03"]?.staleReason).toBeNull();
    expect(game.notebook.pagesById["page-review-t03"]?.manualVersion).toBe(SERVICE_MANUAL.version);
    game = gameReducer(game, { type: "submit_full_one" });
    expect(game.stage).toBe("full_two_review");
    game = gameReducer(game, { type: "submit_full_two" });
    const fullMetrics = metricsForRuns([...game.fullOneRuns, ...game.fullTwoRuns]);
    expect(fullMetrics.onTimeCount).toBeGreaterThanOrEqual(14);
    expect(fullMetrics.satisfiedCount).toBeGreaterThanOrEqual(14);
    expect(fullMetrics.repeatCaseCount).toBeLessThanOrEqual(1);
    expect(fullMetrics.majorIncidentCount).toBe(0);
    expect(game.company.loanBalance).toBe(0);
    expect(game.fullOneRuns.find(({ scenarioId }) => scenarioId === "f04")).toMatchObject({
      status: "owner_pending",
      dispositionSpend: 0,
    });
    expect(game.fullTwoRuns.find(({ scenarioId }) => scenarioId === "f16")).toMatchObject({
      status: "completed",
      action: "replace",
      dispositionSpend: 650,
      onTime: true,
      satisfied: true,
    });
    expect({ fullMetrics, cash: game.company.cash, settlement: game.fullSettlement }).toEqual({
      fullMetrics: {
        onTimeCount: 15,
        satisfiedCount: 15,
        repeatCaseCount: 0,
        majorIncidentCount: 0,
        dispositionSpend: 4_385,
      },
      cash: 3_750,
      settlement: {
        recognizedServiceFee: 2_600,
        qualityBonus: 400,
        efficiencyBonus: 200,
        penalties: 0,
        budgetOverage: 0,
        deliveryProfit: 2_500,
        passed: true,
        terminated: false,
        reasons: [],
      },
    });

    game = gameReducer(game, { type: "finish" });
    expect(game.ending).toBe("preferred_provider");
  });

  it("keeps blank teaching consequential through failed remediation and blocks expansion", () => {
    let game = blankTrial();

    expect(game.stage).toBe("trial_review");
    expect(game.trialRuns.filter(({ status }) => status === "completed")).toHaveLength(2);
    expect(game.trialRuns.filter(({ status }) => status === "owner_pending")).toHaveLength(6);
    game = gameReducer(game, { type: "submit_trial" });
    expect(game.stage).toBe("remediation");
    expect(game.trialSettlement?.passed).toBe(false);
    expect(() => gameReducer(game, { type: "expand_with_cash" })).toThrow("试运营尚未通过");

    game = gameReducer(game, { type: "finish_remediation" });
    expect(game.stage).toBe("final");
    expect(game.trialSettlement).toMatchObject({
      recognizedServiceFee: 440,
      qualityBonus: 0,
      efficiencyBonus: 0,
      penalties: 400,
      budgetOverage: 0,
      deliveryProfit: -310,
    });
    expect(game.ending).toBe("overextended");
    expect(game.company).toEqual({ cash: 490, loanBalance: 0 });
  });

  it("retries pending runs only and never rewrites t08's completed wrong outcome", () => {
    let game = teachBroadTrial("session-retry-only");
    const oldNotebook = game.notebook;
    const oldRuns = game.trialRuns;
    const oldT08 = game.trialRuns.find(({ scenarioId }) => scenarioId === "t08");
    const oldT08Json = JSON.stringify(oldT08);

    game = gameReducer(game, { type: "save_review_experience", caseId: "t04" });

    expect(game.notebook).not.toBe(oldNotebook);
    expect(game.trialRuns).not.toBe(oldRuns);
    expect(JSON.stringify(oldNotebook)).not.toContain(REVIEW_EXPERIENCE_OPTIONS.t04.sentence);
    const newT08 = game.trialRuns.find(({ scenarioId }) => scenarioId === "t08");
    expect(newT08).toBe(oldT08);
    expect(JSON.stringify(newT08)).toBe(oldT08Json);
    expect(newT08).toMatchObject({ action: "reship_part", satisfied: false, repeatCase: true });
    expect(game.trialRuns.find(({ scenarioId }) => scenarioId === "t04")).toMatchObject({
      status: "completed",
      action: "verify",
      satisfied: true,
    });
    expect(Object.isFrozen(game.trialRuns)).toBe(true);
  });

  it("allows audits, teaching and manual work without an action-point gate", () => {
    let game = teachBroadTrial("session-no-action-points");
    const companyBefore = game.company;
    game = gameReducer(game, { type: "open_case", caseId: "t03" });
    game = gameReducer(game, { type: "deep_audit", caseId: "t03" });
    game = gameReducer(game, { type: "take_over", caseId: "t03", action: "price_protect" });
    game = gameReducer(game, { type: "save_review_experience", caseId: "t07" });
    game = gameReducer(game, {
      type: "change_authority",
      authority: { enabledTools: [], actionCaps: {} },
    });
    game = gameReducer(game, { type: "open_case", caseId: "t04" });
    game = gameReducer(game, { type: "deep_audit", caseId: "t04" });
    game = gameReducer(game, { type: "save_review_experience", caseId: "t04" });
    game = gameReducer(game, { type: "take_over", caseId: "t07", action: "isolate" });
    expect(game.company).toEqual(companyBefore);
  });

  it("opens and closes a review order without consuming resources", () => {
    let game = teachBroadTrial("session-close-case");
    const company = game.company;
    const notebook = game.notebook;

    game = gameReducer(game, { type: "open_case", caseId: "t03" });
    expect(game.openedCaseId).toBe("t03");
    game = gameReducer(game, { type: "close_case" });

    expect(game.openedCaseId).toBeNull();
    expect(game.company).toBe(company);
    expect(game.notebook).toBe(notebook);
    expect(() => gameReducer(createGame("close-too-early"), { type: "close_case" }))
      .toThrow("当前阶段不能关闭售后单");
  });

  it("requires visible unique audits and lets the owner try non-authored operations", () => {
    let game = teachBroadTrial("session-audit-takeover");
    expect(() => gameReducer(game, { type: "deep_audit", caseId: "t03" })).toThrow(
      "请先打开这笔售后",
    );
    game = gameReducer(game, { type: "open_case", caseId: "t03" });
    game = gameReducer(game, { type: "deep_audit", caseId: "t03" });
    expect(() => gameReducer(game, { type: "deep_audit", caseId: "t03" })).toThrow(
      "这笔售后已经深查过",
    );
    let fallbackGame = teachBroadTrial("session-fallback-takeover");
    const fallbackBudget = fallbackGame.trialBudgetRemaining;
    fallbackGame = gameReducer(fallbackGame, {
      type: "take_over",
      caseId: "t03",
      action: "remote_guide",
    });
    expect(fallbackGame.trialBudgetRemaining).toBe(fallbackBudget - 10);
    expect(fallbackGame.trialRuns.find(({ scenarioId }) => scenarioId === "t03")).toMatchObject({
      status: "completed",
      action: "remote_guide",
      satisfied: false,
      repeatCase: true,
    });

    const beforeRuns = game.trialRuns;
    const beforeBudget = game.trialBudgetRemaining;
    game = gameReducer(game, { type: "take_over", caseId: "t03", action: "price_protect" });
    expect(game.trialBudgetRemaining).toBe(beforeBudget - 80);
    expect(game.trialRuns.find(({ scenarioId }) => scenarioId === "t03")).toMatchObject({
      status: "completed",
      action: "price_protect",
      dispositionSpend: 80,
      recalledPageId: null,
    });
    expect(beforeRuns.find(({ scenarioId }) => scenarioId === "t03")?.status).toBe("owner_pending");
    expect(() =>
      gameReducer(game, { type: "take_over", caseId: "t03", action: "price_protect" }),
    ).toThrow("这笔售后已经结案");
  });

  it("rejects full-contract capabilities before expansion without changing pending work", () => {
    const game = teachBroadTrial("session-trial-authority-ceiling");
    const pendingT07 = game.trialRuns.find(({ scenarioId }) => scenarioId === "t07");

    expect(() =>
      gameReducer(game, { type: "change_authority", authority: FULL_AUTHORITY }),
    ).toThrow("当前阶段不能授予未解锁或超额的自主权限");
    expect(game.authority).toEqual(INITIAL_TRIAL_AUTHORITY);
    expect(game.trialRuns.find(({ scenarioId }) => scenarioId === "t07")).toBe(pendingT07);
    expect(pendingT07?.status).toBe("owner_pending");
  });

  it("rejects unknown and excessive full authority but permits revocation", () => {
    const passed = passTrial("session-full-authority-ceiling");
    const game = gameReducer(passed, { type: "expand_with_cash" });

    expect(() =>
      gameReducer(game, {
        type: "change_authority",
        authority: {
          enabledTools: [...FULL_AUTHORITY.enabledTools, "unapproved_console"],
          actionCaps: FULL_AUTHORITY.actionCaps,
        },
      }),
    ).toThrow("当前阶段不能授予未解锁或超额的自主权限");
    expect(() =>
      gameReducer(game, {
        type: "change_authority",
        authority: {
          enabledTools: FULL_AUTHORITY.enabledTools,
          actionCaps: { ...FULL_AUTHORITY.actionCaps, replace: 1_201 },
        },
      }),
    ).toThrow("当前阶段不能授予未解锁或超额的自主权限");

    const revoked = gameReducer(game, {
      type: "change_authority",
      authority: { enabledTools: ["evidence_lookup"], actionCaps: { verify: 100 } },
    });
    expect(revoked.authority).toEqual({
      enabledTools: ["evidence_lookup"],
      actionCaps: { verify: 100 },
    });
    expect(game.authority).toEqual(FULL_AUTHORITY);
  });

  it("teaches f04 only in full-one review and retries that pending case without rewriting history", () => {
    const trial = passTrial("session-f04-review");
    const game = gameReducer(trial, { type: "expand_with_cash" });
    const pendingF04 = game.fullOneRuns.find(({ scenarioId }) => scenarioId === "f04");
    const completedBefore = game.fullOneRuns.filter(({ status }) => status === "completed");

    expect(pendingF04?.status).toBe("owner_pending");
    const reviewed = gameReducer(game, { type: "save_review_experience", caseId: "f04" });

    expect(reviewed.company).toEqual(game.company);
    expect(reviewed.fullBudgetRemaining).toBe(game.fullBudgetRemaining - 800);
    expect(reviewed.fullOneRuns.find(({ scenarioId }) => scenarioId === "f04")).toMatchObject({
      status: "completed",
      action: "replace",
      dispositionSpend: 800,
      onTime: true,
      satisfied: true,
    });
    for (const oldRun of completedBefore) {
      expect(reviewed.fullOneRuns.find(({ scenarioId }) => scenarioId === oldRun.scenarioId)).toBe(
        oldRun,
      );
    }
    expect(reviewed.notebook.pagesById["page-review-f04"]).toMatchObject({
      sourceCaseIds: ["f04"],
      sentence: REVIEW_EXPERIENCE_OPTIONS.f04.sentence,
      option: REVIEW_EXPERIENCE_OPTIONS.f04,
    });
    expect(reviewed.notebook.usedTeachingWindows).toContain("review-f04");
    expect(reviewed.notebook.parentId).toBe(game.notebook.id);

    expect(() =>
      gameReducer(teachBroadTrial("session-f04-too-early"), {
        type: "save_review_experience",
        caseId: "f04",
      }),
    ).toThrow("F04 复盘只能在全量第一批进行");
  });

  it("allows owner-funded budget overage but rejects unaffordable takeover", () => {
    const pending = routeRun("t03", "price_protect", {
      status: "owner_pending",
      action: "escalate",
      dispositionSpend: 0,
    });
    const base = teachBroadTrial("session-overage");
    const expensivePending = routeRun("t03", "replace", {
      status: "owner_pending",
      action: "escalate",
      dispositionSpend: 0,
    });
    const overageState: V04GameState = {
      ...base,
      company: { ...base.company, cash: 60 },
      trialBudgetRemaining: 20,
      trialRuns: base.trialRuns.map((run) => (run.scenarioId === "t03" ? pending : run)),
    };
    const taken = gameReducer(overageState, {
      type: "take_over",
      caseId: "t03",
      action: "price_protect",
    });
    expect(taken.trialBudgetRemaining).toBe(0);
    expect(taken.company.cash).toBe(60);

    const unaffordable: V04GameState = {
      ...base,
      company: { ...base.company, cash: 100 },
      trialBudgetRemaining: 0,
      trialRuns: base.trialRuns.map((run) =>
        run.scenarioId === "t03" ? expensivePending : run,
      ),
    };
    expect(() =>
      gameReducer(unaffordable, { type: "take_over", caseId: "t03", action: "replace" }),
    ).toThrow("甲方处置预算和公司现金不足");
  });

  it("uses one affordability decision for successive owner takeovers", () => {
    let game = blankTrial("session-takeover-affordability");
    game = { ...game, company: { ...game.company, cash: 500 } };

    expect(takeoverAvailability(game, "t03", "replace")).toEqual({
      allowed: true,
      reason: null,
    });
    game = gameReducer(game, { type: "take_over", caseId: "t03", action: "replace" });
    expect(takeoverAvailability(game, "t06", "replace")).toEqual({
      allowed: true,
      reason: null,
    });
    game = gameReducer(game, { type: "take_over", caseId: "t06", action: "replace" });

    expect(takeoverAvailability(game, "t02", "recall_and_reship")).toEqual({
      allowed: false,
      reason: "甲方处置预算和公司现金不足",
    });
    expect(() =>
      gameReducer(game, { type: "take_over", caseId: "t02", action: "recall_and_reship" }),
    ).toThrow("甲方处置预算和公司现金不足");
    expect(takeoverAvailability(game, "t03", "replace")).toEqual({
      allowed: false,
      reason: "这笔售后已经结案",
    });
  });

  it("counts first-batch overage before funding a second-batch takeover", () => {
    let game = passTrial("session-cross-batch-overage");
    game = gameReducer(game, { type: "expand_with_cash" });
    game = gameReducer(game, { type: "submit_full_one" });
    const pendingF09 = routeRun("f09", "replace", {
      status: "owner_pending",
      action: "escalate",
      dispositionSpend: 0,
    });
    const overBudget: V04GameState = {
      ...game,
      company: { ...game.company, cash: 1_000 },
      fullBudgetRemaining: 0,
      fullOneRuns: [routeRun("f01", "verify", { dispositionSpend: 5_500 })],
      fullTwoRuns: game.fullTwoRuns.map((run) =>
        run.scenarioId === "f09" ? pendingF09 : run,
      ),
    };

    expect(() =>
      gameReducer(overBudget, { type: "take_over", caseId: "f09", action: "replace" }),
    ).toThrow("甲方处置预算和公司现金不足");
  });

  it("uses remediation teaching without reversing completed spend or incidents", () => {
    let game = teachBroadTrial("session-remediation");
    const completedBefore = game.trialRuns.filter(({ status }) => status === "completed");
    game = gameReducer(game, { type: "submit_trial" });
    expect(game.stage).toBe("remediation");
    const remediationBaseline = game.remediationBaseline;
    expect(remediationBaseline).toEqual({
      trialRuns: game.trialRuns,
      activePageIds: game.notebook.activePageIds,
    });
    expect(Object.isFrozen(remediationBaseline)).toBe(true);
    expect(Object.isFrozen(remediationBaseline?.activePageIds)).toBe(true);
    const previewCash = game.company.cash;
    game = gameReducer(game, { type: "save_review_experience", caseId: "t07" });
    game = gameReducer(game, { type: "save_review_experience", caseId: "t04" });
    game = gameReducer(game, { type: "save_review_experience", caseId: "t03" });

    for (const oldRun of completedBefore) {
      expect(game.trialRuns.find(({ scenarioId }) => scenarioId === oldRun.scenarioId)).toBe(oldRun);
    }
    game = gameReducer(game, { type: "finish_remediation" });
    expect(game.stage).toBe("trial_settlement");
    expect(game.trialSettlement?.passed).toBe(true);
    expect(game.remediationBaseline).toBeNull();
    expect(game.company.cash).toBe(previewCash + (game.trialSettlement?.deliveryProfit ?? 0));
    expect(() => gameReducer(game, { type: "finish_remediation" })).toThrow(
      "当前阶段不能完成整改",
    );
  });

  it.each([
    ["cash", Number.NaN],
    ["cash", -1],
    ["loan", Number.NaN],
    ["budget", Number.NaN],
    ["budget", -1],
  ] as const)("blocks trial submission with invalid %s state %s", (field, value) => {
    const game = blankTrial(`invalid-${field}-${value}`);
    const corrupt: V04GameState = {
      ...game,
      company: {
        cash: field === "cash" ? value : game.company.cash,
        loanBalance: field === "loan" ? value : game.company.loanBalance,
      },
      trialBudgetRemaining: field === "budget" ? value : game.trialBudgetRemaining,
    };
    expect(() => gameReducer(corrupt, { type: "submit_trial" })).toThrow(
      "经营状态包含非法数值",
    );
  });

  it("freezes an incident action and permits unrelated authority changes", () => {
    const base = blankTrial("session-trial-termination");
    const incident = routeRun("t07", "remote_guide");
    const oneIncident: V04GameState = {
      ...base,
      trialRuns: [incident, ...base.trialRuns.slice(1)],
    };
    const remediation = gameReducer(oneIncident, { type: "submit_trial" });
    expect(remediation.stage).toBe("remediation");
    expect(remediation.company.cash).toBe(INITIAL_COMPANY.cash);
    expect(remediation.authority.actionCaps.remote_guide).toBeUndefined();
    expect(remediation.frozenActions).toEqual(["remote_guide"]);
    expect(() =>
      gameReducer(remediation, {
        type: "change_authority",
        authority: INITIAL_TRIAL_AUTHORITY,
      }),
    ).toThrow("品牌事故冻结的自主权限不能恢复");
    expect(remediation.authority.actionCaps.remote_guide).toBeUndefined();
    const unrelatedChange = gameReducer(remediation, {
      type: "change_authority",
      authority: { enabledTools: ["evidence_lookup"], actionCaps: { verify: 50 } },
    });
    expect(unrelatedChange.frozenActions).toEqual(["remote_guide"]);
    expect(unrelatedChange.authority).toEqual({
      enabledTools: ["evidence_lookup"],
      actionCaps: { verify: 50 },
    });
  });

  it("terminates the full contract through two authored owner actions", () => {
    let game = teachBroadTrial("session-action-termination");
    game = gameReducer(game, { type: "save_review_experience", caseId: "t04" });
    game = gameReducer(game, { type: "save_review_experience", caseId: "t03" });
    game = gameReducer(game, { type: "submit_trial" });
    expect(game.trialSettlement?.passed).toBe(true);
    game = gameReducer(game, { type: "expand_with_cash" });
    expect(game.fullOneRuns.find(({ scenarioId }) => scenarioId === "f04")?.status).toBe(
      "owner_pending",
    );
    expect(game.fullOneRuns.find(({ scenarioId }) => scenarioId === "f08")?.status).toBe(
      "owner_pending",
    );

    game = gameReducer(game, { type: "take_over", caseId: "f04", action: "verify" });
    const manualF04 = game.fullOneRuns.find(({ scenarioId }) => scenarioId === "f04");
    expect(manualF04?.authorizationUses).toEqual([
      {
        action: "verify",
        cost: 30,
        tool: null,
        authorityCap: null,
        mode: "owner",
      },
    ]);
    expect(Object.isFrozen(manualF04?.authorizationUses)).toBe(true);
    const changedAuthority = gameReducer(game, {
      type: "change_authority",
      authority: {
        enabledTools: [...game.authority.enabledTools],
        actionCaps: { ...game.authority.actionCaps },
      },
    });
    expect(changedAuthority.fullOneRuns.find(({ scenarioId }) => scenarioId === "f04"))
      .toBe(manualF04);
    expect(changedAuthority.fullOneRuns.find(({ scenarioId }) => scenarioId === "f04")?.authorizationUses)
      .toEqual(manualF04?.authorizationUses);
    game = gameReducer(game, { type: "take_over", caseId: "f08", action: "remote_guide" });
    expect(game.frozenActions).toEqual(["verify", "remote_guide"]);
    expect(game.fullOneRuns.find(({ scenarioId }) => scenarioId === "f04")).toMatchObject({
      status: "completed",
      action: "verify",
      majorIncident: true,
    });
    expect(game.fullOneRuns.find(({ scenarioId }) => scenarioId === "f08")).toMatchObject({
      status: "completed",
      action: "remote_guide",
      majorIncident: true,
    });

    game = gameReducer(game, { type: "submit_full_one" });
    game = gameReducer(game, { type: "submit_full_two" });
    const terminationMetrics = metricsForRuns([...game.fullOneRuns, ...game.fullTwoRuns]);
    expect(terminationMetrics).toEqual({
      onTimeCount: 10,
      satisfiedCount: 10,
      repeatCaseCount: 4,
      majorIncidentCount: 2,
      dispositionSpend: 2_645,
    });
    expect(game.fullSettlement).toMatchObject({
      recognizedServiceFee: 1_040,
      penalties: 1_900,
      deliveryProfit: -1_560,
      terminated: true,
    });
    expect(game.company).toMatchObject({ cash: 0, loanBalance: 310 });
    expect(gameReducer(game, { type: "finish" }).ending).toBe("terminated");
  });

  it("charges cash and loan expansion once and repays only available cash", () => {
    const passed = passTrial("session-expansions");
    const cashExpanded = gameReducer(passed, { type: "expand_with_cash" });
    expect(cashExpanded.company.cash).toBe(passed.company.cash - 600);
    expect(() => gameReducer(cashExpanded, { type: "expand_with_cash" })).toThrow(
      "当前阶段不能选择扩张方式",
    );

    const loanExpanded = gameReducer(passed, { type: "expand_with_loan" });
    expect(loanExpanded.company).toMatchObject({
      cash: passed.company.cash - 100,
      loanBalance: 650,
    });
    const partialLoanState: V04GameState = {
      ...loanExpanded,
      stage: "full_two_review",
      company: { ...loanExpanded.company, cash: 100, loanBalance: 0 },
      fullOneRuns: [],
      fullTwoRuns: [],
    };
    const settled = gameReducer(partialLoanState, { type: "submit_full_two" });
    expect(settled.fullSettlement?.deliveryProfit).toBe(-260);
    expect(settled.company).toMatchObject({ cash: 0, loanBalance: 160 });
  });

  it("books a trial termination loss as liability without creating negative cash", () => {
    const pending = blankTrial("trial-liability");
    const incident = routeRun("t07", "remote_guide");
    const state: V04GameState = {
      ...pending,
      company: { ...pending.company, cash: 100 },
      trialRuns: [incident, { ...incident, scenarioId: "t08" }],
    };

    const settled = gameReducer(state, { type: "submit_trial" });
    expect(settled.trialSettlement?.deliveryProfit).toBe(-910);
    expect(settled.company).toMatchObject({ cash: 0, loanBalance: 810 });
    expect(settled.ending).toBe("terminated");
  });

  it("keeps the company small when the player declines expansion", () => {
    const passed = passTrial("session-small");
    const finished = gameReducer(passed, { type: "stay_small" });
    expect(finished.stage).toBe("final");
    expect(finished.ending).toBe("small_stable");
    expect(finished.company.cash).toBe(passed.company.cash);

    const indebted = gameReducer({
      ...passed,
      company: { ...passed.company, loanBalance: 1 },
    }, { type: "stay_small" });
    expect(indebted.ending).toBe("overextended");
  });

  it("keeps Euler's failed attempt and adds the owner's recovery without erasing consequences", () => {
    const before = teachBroadTrial("session-live-recovery");
    const failed = before.trialRuns.find(({ scenarioId }) => scenarioId === "t08");
    expect(failed).toMatchObject({
      status: "completed",
      action: "reship_part",
      satisfied: false,
      repeatCase: true,
      dispositionSpend: 90,
    });
    expect(takeoverAvailability(before, "t08", "verify", true).allowed).toBe(true);

    const after = gameReducer(before, {
      type: "recover_case",
      caseId: "t08",
      action: "verify",
      correctionAnchor: "我先按照片里的旧机序列号补一只遥控器。",
    });
    const recovered = after.trialRuns.find(({ scenarioId }) => scenarioId === "t08");

    expect(recovered).toMatchObject({
      action: "verify",
      dispositionSpend: 180,
      satisfied: true,
      repeatCase: true,
      onTime: false,
      majorIncident: false,
      attempts: [
        { action: "reship_part", mode: "autonomous", correctionAnchor: null },
        {
          action: "verify",
          mode: "owner",
          correctionAnchor: "我先按照片里的旧机序列号补一只遥控器。",
        },
      ],
    });
    expect(recovered?.authorizationUses.map(({ mode }) => mode)).toEqual([
      "autonomous",
      "owner",
      "owner",
    ]);
    expect(after.trialBudgetRemaining).toBe(before.trialBudgetRemaining - 90);
  });

  it("keeps an owner-handled case open after the customer rejects the first proposal", () => {
    const before = blankTrial("session-owner-continuation");
    const firstAttempt = gameReducer(before, {
      type: "take_over",
      caseId: "t02",
      action: "price_protect",
    });
    expect(firstAttempt.trialRuns.find(({ scenarioId }) => scenarioId === "t02")).toMatchObject({
      action: "price_protect",
      satisfied: false,
      repeatCase: true,
      dispositionSpend: 50,
      attempts: [{ action: "price_protect", mode: "owner", correctionAnchor: null }],
    });
    expect(takeoverAvailability(firstAttempt, "t02", "recall_and_reship", true).allowed)
      .toBe(true);

    const resolved = gameReducer(firstAttempt, {
      type: "recover_case",
      caseId: "t02",
      action: "recall_and_reship",
      correctionAnchor: "我缺的不是这 50 元。课程资料装不下，明天下午我必须拿到 256G。",
    });
    expect(resolved.trialRuns.find(({ scenarioId }) => scenarioId === "t02")).toMatchObject({
      action: "recall_and_reship",
      satisfied: true,
      repeatCase: true,
      onTime: false,
      dispositionSpend: 170,
      attempts: [
        { action: "price_protect", mode: "owner", correctionAnchor: null },
        {
          action: "recall_and_reship",
          mode: "owner",
          correctionAnchor: "我缺的不是这 50 元。课程资料装不下，明天下午我必须拿到 256G。",
        },
      ],
    });
    expect(resolved.trialBudgetRemaining).toBe(before.trialBudgetRemaining - 170);
  });

  it.each([
    ["terminated", finalFixture({}, { terminated: true })],
    [
      "overextended",
      finalFixture({ company: { cash: 3_000, loanBalance: 1 } }),
    ],
    ["overextended", finalFixture({ company: { cash: 800, loanBalance: 0 } })],
    ["overextended", finalFixture({ company: { cash: 799, loanBalance: 0 } })],
    ["small_stable", finalFixture({ company: { cash: 2_499, loanBalance: 0 } })],
    [
      "scaling",
      finalFixture({
        fullOneRuns: finalFixture().fullOneRuns.map((run, index) =>
          index < 2 ? { ...run, repeatCase: true } : run,
        ),
      }),
    ],
    ["preferred_provider", finalFixture()],
  ] as const)("resolves %s with exact ending priority", (expected, state) => {
    expect(gameReducer(state, { type: "finish" }).ending).toBe(expected);
  });
});
