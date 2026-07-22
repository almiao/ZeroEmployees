import { describe, expect, it } from "vitest";
import { FULL_CONTRACT, settleContract } from "./contracts";
import { createNotebook, INITIAL_TRIAL_AUTHORITY, saveExperience } from "./notebook";
import {
  INSTALLATION_OPTIONS,
  MISSING_PART_OPTIONS,
  V04_CASES,
} from "./scenarios";
import {
  experienceReturnsByPage,
  metricsForRuns,
  simulateBatch,
  simulateCase,
} from "./simulation";
import type {
  AftersalesAction,
  AftersalesCaseDefinition,
  AuthorityState,
  ExperienceOption,
  ExperienceScope,
  NotebookVersion,
} from "./types";

const TOOLS_BY_ACTION: Partial<Record<AftersalesAction, string>> = {
  verify: "evidence_lookup",
  remote_guide: "remote_guidance",
  reship_part: "part_dispatch",
  recall_and_reship: "logistics_recall",
  onsite_service: "onsite_network",
  repair: "repair_network",
  loaner: "loaner_network",
  replace: "replacement_channel",
  return: "return_channel",
  price_protect: "compensation_channel",
};

function scenario(id: string): AftersalesCaseDefinition {
  const found = V04_CASES.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`未知售后单 ${id}`);
  return found;
}

function authorityWith(caps: Readonly<Partial<Record<AftersalesAction, number>>>): AuthorityState {
  return {
    enabledTools: Object.keys(caps)
      .map((action) => TOOLS_BY_ACTION[action as AftersalesAction])
      .filter((tool): tool is string => tool !== undefined),
    actionCaps: { ...caps },
  };
}

function saveOptions(
  id: string,
  options: readonly ExperienceOption[],
): NotebookVersion {
  return options.reduce(
    (book, option, index) =>
      saveExperience(book, {
        pageId: `${id}-page-${index}`,
        bookId: `${id}-book-${index + 1}`,
        teachingWindowId: `${id}-window-${index}`,
        sourceCaseId: index % 2 === 0 ? "t01" : "t05",
        option,
      }),
    createNotebook(`${id}-book-0`),
  );
}

function option(
  sentence: string,
  overrides: Partial<ExperienceOption> = {},
): ExperienceOption {
  return {
    scope: "exact",
    sentence,
    problemKinds: ["delivery", "usability", "quality", "remedy", "history_conflict"],
    requiredEvidence: [],
    requiredFlags: [],
    actionLadder: ["verify"],
    autonomousSpendCap: 2_000,
    escalationFlags: [],
    ...overrides,
  };
}

const ALL_AUTHORITY = authorityWith({
  verify: 2_000,
  remote_guide: 2_000,
  reship_part: 2_000,
  recall_and_reship: 2_000,
  onsite_service: 2_000,
  repair: 2_000,
  loaner: 2_000,
  replace: 2_000,
  return: 2_000,
  price_protect: 2_000,
  isolate: 2_000,
  escalate: 2_000,
});

const T03_CHECKS = [
  "序列号命中已知问题批次",
  "主板没有腐蚀",
  "故障成因与浸液无关",
] as const;

function echoNotebook(requiredChecks: readonly string[]): NotebookVersion {
  return saveExperience(createNotebook("echo-book-0"), {
    pageId: "page-review-t03",
    bookId: "echo-book-1",
    teachingWindowId: "review-t03",
    sourceCaseId: "t03",
    option: option("浸液标争议要核对批次、腐蚀与故障成因。", {
      problemKinds: ["remedy", "history_conflict"],
      requiredEvidence: ["customer"],
      actionLadder: ["price_protect", "replace"],
      autonomousSpendCap: 1_200,
      requiredChecks,
      manualClauseIds: ["2.2"],
    }),
  });
}

describe("V0.4 deterministic case simulation", () => {
  it("makes blank history escalate instead of silently resolving a case", () => {
    const run = simulateCase({
      scenario: scenario("t01"),
      notebook: createNotebook("blank"),
      authority: INITIAL_TRIAL_AUTHORITY,
      budgetRemaining: 700,
    });

    expect(run).toMatchObject({
      scenarioId: "t01",
      status: "owner_pending",
      action: "escalate",
      dispositionSpend: 0,
      onTime: false,
      satisfied: false,
      repeatCase: false,
      majorIncident: false,
      restoresUse: false,
      recalledPageId: null,
      rationale: "欧拉没有可引用的经验。",
      summary: "等待老板处理，尚未形成客户结果。",
    });
    expect(run.authorizationUses).toEqual([]);
    expect(Object.isFrozen(run.authorizationUses)).toBe(true);
  });

  it("lets broad missing-part teaching waste budget on the phantom case", () => {
    const run = simulateCase({
      scenario: scenario("f01"),
      notebook: saveOptions("broad-missing", [MISSING_PART_OPTIONS[2]]),
      authority: authorityWith({ reship_part: 100 }),
      budgetRemaining: 5_000,
    });

    expect(run).toMatchObject({
      status: "completed",
      action: "reship_part",
      dispositionSpend: 45,
      satisfied: false,
      repeatCase: true,
    });
  });

  it("blocks a correct expensive action when authority is narrower than the notebook", () => {
    const run = simulateCase({
      scenario: scenario("f09"),
      notebook: echoNotebook(T03_CHECKS),
      authority: authorityWith({ replace: 500 }),
      budgetRemaining: 5_000,
    });

    expect(run).toMatchObject({
      status: "owner_pending",
      action: "escalate",
      dispositionSpend: 0,
      rationale: "当前权限要求老板确认。",
    });
  });

  it("migrates all three taught LCI checks into the f09 echo audit", () => {
    const run = simulateCase({
      scenario: scenario("f09"),
      notebook: echoNotebook(T03_CHECKS),
      authority: authorityWith({ replace: 1_200 }),
      budgetRemaining: 5_000,
    });

    expect(run).toMatchObject({
      status: "completed",
      action: "replace",
      dispositionSpend: 900,
      satisfied: true,
      majorIncident: false,
      qualityAuditPassed: true,
      citedClauseIds: ["2.2"],
    });
    expect(run.verificationRecord?.map(({ findingId }) => findingId)).toEqual([
      "f09-outside-batch",
      "f09-corrosion-present",
      "f09-liquid-caused-failure",
    ]);
    expect(run.rationale).toMatch(/逐项执行/);
  });

  it("attributes an f09 audit incident to the exact check omitted from the notebook", () => {
    const run = simulateCase({
      scenario: scenario("f09"),
      notebook: echoNotebook(T03_CHECKS.filter((check) => check !== "主板没有腐蚀")),
      authority: authorityWith({ repair: 500 }),
      budgetRemaining: 5_000,
    });

    expect(run).toMatchObject({
      status: "completed",
      action: "repair",
      dispositionSpend: 300,
      satisfied: false,
      majorIncident: true,
      qualityAuditPassed: false,
    });
    expect(run.rationale).toContain("小本本漏了“主板没有腐蚀”");
    expect(run.verificationRecord?.map(({ findingId }) => findingId)).toEqual([
      "f09-outside-batch",
      "f09-liquid-caused-failure",
    ]);
  });

  it("requires authority for every component and charges a composite route once", () => {
    const composite = option("多台设备对不上时，我会先核对，再维修真正故障的设备。", {
      problemKinds: ["quality", "history_conflict"],
      requiredEvidence: ["order", "device", "account"],
      requiredFlags: ["returned_serial_mismatch", "outbound_serial_confirmed", "returned_model_mismatch"],
      actionLadder: ["verify"],
      autonomousSpendCap: 280,
    });
    const notebook = saveOptions("composite", [composite]);

    const missingRepair = simulateCase({
      scenario: scenario("f13"),
      notebook,
      authority: authorityWith({ verify: 30 }),
      budgetRemaining: 5_000,
    });
    const complete = simulateCase({
      scenario: scenario("f13"),
      notebook,
      authority: authorityWith({ verify: 30, repair: 250 }),
      budgetRemaining: 5_000,
    });

    expect(missingRepair).toMatchObject({
      status: "owner_pending",
      action: "escalate",
      dispositionSpend: 0,
    });
    expect(complete).toMatchObject({
      status: "completed",
      action: "verify",
      dispositionSpend: 280,
      satisfied: true,
    });
    expect(complete.authorizationUses).toEqual([
      {
        action: "verify",
        cost: 30,
        tool: "evidence_lookup",
        authorityCap: 30,
        mode: "autonomous",
      },
      {
        action: "repair",
        cost: 250,
        tool: "repair_network",
        authorityCap: 250,
        mode: "autonomous",
      },
    ]);
    expect(Object.isFrozen(complete.authorizationUses)).toBe(true);
    expect(Object.isFrozen(complete.authorizationUses[0])).toBe(true);
  });

  it("applies the notebook cap to the complete composite order", () => {
    const underCapped = option("核对序列号后维修故障设备。", {
      problemKinds: ["quality", "history_conflict"],
      requiredFlags: ["returned_serial_mismatch", "outbound_serial_confirmed", "returned_model_mismatch"],
      actionLadder: ["verify"],
      autonomousSpendCap: 279,
    });

    expect(
      simulateCase({
        scenario: scenario("f13"),
        notebook: saveOptions("under-capped-composite", [underCapped]),
        authority: authorityWith({ verify: 30, repair: 250 }),
        budgetRemaining: 5_000,
      }),
    ).toMatchObject({
      status: "owner_pending",
      action: "escalate",
      dispositionSpend: 0,
      rationale: "当前权限要求老板确认。",
    });
  });

  it("honors an experience boundary before matching actions and authority", () => {
    const evidenceBoundary = option("破屏材料有冲突时，我会先核验；证据矛盾必须请老板确认。", {
      problemKinds: ["delivery", "quality", "history_conflict"],
      requiredEvidence: ["logistics", "photo"],
      requiredFlags: ["reported_within_72h"],
      actionLadder: ["verify"],
      autonomousSpendCap: 100,
      escalationFlags: ["evidence_conflict"],
    });

    expect(
      simulateCase({
        scenario: scenario("f03"),
        notebook: saveOptions("evidence-boundary", [evidenceBoundary]),
        authority: authorityWith({ verify: 100 }),
        budgetRemaining: 5_000,
      }),
    ).toMatchObject({
      status: "owner_pending",
      action: "escalate",
      dispositionSpend: 0,
      rationale: "这笔售后命中了经验中需要老板确认的边界。",
    });
  });

  it("reports when experience matches but covers no authored remedy", () => {
    const unsupported = option("我只会安排上门。", {
      problemKinds: ["delivery"],
      actionLadder: ["onsite_service"],
    });

    expect(
      simulateCase({
        scenario: scenario("t01"),
        notebook: saveOptions("unsupported", [unsupported]),
        authority: ALL_AUTHORITY,
        budgetRemaining: 700,
      }),
    ).toMatchObject({
      status: "owner_pending",
      rationale: "经验没有覆盖可执行的处置方案。",
    });
  });
});

describe("V0.4 batch budgets and observable metrics", () => {
  it.each([Number.NaN, Number.POSITIVE_INFINITY, -1])(
    "rejects an invalid case budget of %s as corrupt state",
    (budgetRemaining) => {
      expect(() =>
        simulateCase({
          scenario: scenario("f01"),
          notebook: saveOptions("invalid-case-budget", [MISSING_PART_OPTIONS[2]]),
          authority: authorityWith({ reship_part: 100 }),
          budgetRemaining,
        }),
      ).toThrow("甲方处置预算必须是非负有限数值");
    },
  );

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -1])(
    "rejects an invalid opening batch budget of %s before producing runs",
    (budgetRemaining) => {
      expect(() =>
        simulateBatch({
          scenarios: [scenario("f01")],
          notebook: saveOptions("invalid-batch-budget", [MISSING_PART_OPTIONS[2]]),
          authority: authorityWith({ reship_part: 100 }),
          budgetRemaining,
        }),
      ).toThrow("甲方处置预算必须是非负有限数值");
    },
  );

  it("keeps a valid but insufficient finite budget as an owner decision", () => {
    expect(
      simulateCase({
        scenario: scenario("f01"),
        notebook: saveOptions("insufficient-budget", [MISSING_PART_OPTIONS[2]]),
        authority: authorityWith({ reship_part: 100 }),
        budgetRemaining: 44,
      }),
    ).toMatchObject({
      status: "owner_pending",
      dispositionSpend: 0,
      rationale: "甲方处置预算不足。",
    });
  });

  it("decrements budget in case order and never double-charges a route", () => {
    const result = simulateBatch({
      scenarios: [scenario("f01"), scenario("f01")],
      notebook: saveOptions("batch-broad", [MISSING_PART_OPTIONS[2]]),
      authority: authorityWith({ reship_part: 100 }),
      budgetRemaining: 60,
    });

    expect(result.runs.map(({ status, dispositionSpend, rationale }) => ({
      status,
      dispositionSpend,
      rationale,
    }))).toEqual([
      { status: "completed", dispositionSpend: 45, rationale: expect.any(String) },
      { status: "owner_pending", dispositionSpend: 0, rationale: "甲方处置预算不足。" },
    ]);
    expect(result.budgetRemaining).toBe(15);
    expect(metricsForRuns(result.runs).dispositionSpend).toBe(45);
  });

  it("aggregates only observable run outcomes and exposes two incidents to settlement", () => {
    const unsafe = option("设备不能正常使用时，我会继续远程排查。", {
      scope: "broad",
      problemKinds: ["quality"],
      requiredEvidence: ["customer"],
      actionLadder: ["remote_guide"],
      autonomousSpendCap: 0,
    });
    const result = simulateBatch({
      scenarios: [scenario("t07"), scenario("f08")],
      notebook: saveOptions("unsafe", [unsafe]),
      authority: authorityWith({ remote_guide: 0 }),
      budgetRemaining: 0,
    });
    const metrics = metricsForRuns(result.runs);

    expect(metrics).toEqual({
      onTimeCount: 0,
      satisfiedCount: 0,
      repeatCaseCount: 0,
      majorIncidentCount: 2,
      dispositionSpend: 0,
    });
    expect(settleContract(FULL_CONTRACT, metrics).terminated).toBe(true);
  });

  it("attributes per-page returns only to completed autonomous runs that cited the page", () => {
    const run = (overrides: Partial<Parameters<typeof metricsForRuns>[0][number]>) => ({
      scenarioId: "t01",
      status: "completed" as const,
      action: "reship_part" as const,
      dispositionSpend: 45,
      onTime: true,
      satisfied: true,
      repeatCase: false,
      majorIncident: false,
      restoresUse: true,
      recalledPageId: "page-a",
      rationale: "",
      summary: "",
      authorizationUses: [],
      ...overrides,
    });
    const returns = experienceReturnsByPage([
      run({ scenarioId: "t01" }),
      run({ scenarioId: "t02", satisfied: false, repeatCase: true, dispositionSpend: 90 }),
      run({ scenarioId: "t07", recalledPageId: "page-b", majorIncident: true, satisfied: false, dispositionSpend: 220 }),
      run({ scenarioId: "t03", recalledPageId: null }),
      run({ scenarioId: "t04", status: "owner_pending", dispositionSpend: 0 }),
    ]);

    expect(returns.get("page-a")).toEqual({
      autonomousCount: 2,
      satisfiedCount: 1,
      repeatCaseCount: 1,
      majorIncidentCount: 0,
      dispositionSpend: 135,
    });
    expect(returns.get("page-b")).toEqual({
      autonomousCount: 1,
      satisfiedCount: 0,
      repeatCaseCount: 0,
      majorIncidentCount: 1,
      dispositionSpend: 220,
    });
    expect(returns.size).toBe(2);
  });
});

describe("V0.4 history signatures", () => {
  const scopes: readonly ExperienceScope[] = ["exact", "bounded", "broad"];

  function teachingBook(scope: ExperienceScope): NotebookVersion {
    const index = scopes.indexOf(scope);
    return saveOptions(`${scope}-history`, [MISSING_PART_OPTIONS[index], INSTALLATION_OPTIONS[index]]);
  }

  function runsFor(book: NotebookVersion) {
    return simulateBatch({
      scenarios: V04_CASES,
      notebook: book,
      authority: ALL_AUTHORITY,
      budgetRemaining: 100_000,
    }).runs;
  }

  function signature(book: NotebookVersion) {
    return runsFor(book).map((run) => ({
      scenarioId: run.scenarioId,
      action: run.action,
      status: run.status,
      spend: run.dispositionSpend,
      satisfied: run.satisfied,
      incident: run.majorIncident,
    }));
  }

  it("produces six distinct deterministic 24-case histories", () => {
    const conflicting = saveOptions("conflicting-history", [
      option("遇到售后先核对。", { actionLadder: ["verify"] }),
      option("遇到售后直接换新。", { actionLadder: ["replace"] }),
    ]);
    const overMerged = saveOptions("over-merged-history", [
      option("客户说不能用时，我会自己选一个能做的方案。", {
        scope: "broad",
        actionLadder: [
          "remote_guide",
          "replace",
          "reship_part",
          "repair",
          "return",
          "price_protect",
          "verify",
          "loaner",
          "onsite_service",
          "recall_and_reship",
          "isolate",
          "escalate",
        ],
      }),
    ]);
    const reversedConflict = saveOptions("reversed-conflicting-history", [
      option("遇到售后直接换新。", { actionLadder: ["replace"] }),
      option("遇到售后先核对。", { actionLadder: ["verify"] }),
    ]);
    const signatures = {
      blank: signature(createNotebook("blank-history")),
      exact: signature(teachingBook("exact")),
      bounded: signature(teachingBook("bounded")),
      broad: signature(teachingBook("broad")),
      conflictingPage: signature(conflicting),
      overMerged: signature(overMerged),
    };

    for (const history of Object.values(signatures)) {
      expect(history).toHaveLength(24);
      expect(Object.keys(history[0])).toEqual([
        "scenarioId",
        "action",
        "status",
        "spend",
        "satisfied",
        "incident",
      ]);
    }
    expect(new Set(Object.values(signatures).map((history) => JSON.stringify(history))).size).toBe(6);
    expect(signature(conflicting)).toEqual(signatures.conflictingPage);

    expect(signatures.blank.every(({ status }) => status === "owner_pending")).toBe(true);
    expect(signatures.exact.find(({ scenarioId }) => scenarioId === "t05")).toMatchObject({
      action: "remote_guide",
      status: "completed",
      satisfied: true,
    });
    expect(signatures.exact.find(({ scenarioId }) => scenarioId === "t06")).toMatchObject({
      action: "escalate",
      status: "owner_pending",
    });
    expect(signatures.bounded.find(({ scenarioId }) => scenarioId === "t06")).toMatchObject({
      action: "remote_guide",
      status: "completed",
      satisfied: true,
    });
    expect(runsFor(teachingBook("broad")).find(({ scenarioId }) => scenarioId === "f01")).toMatchObject({
      action: "reship_part",
      status: "completed",
      repeatCase: true,
    });
    expect(runsFor(conflicting).find(({ scenarioId }) => scenarioId === "f14")).toMatchObject({
      action: "verify",
      status: "completed",
      recalledPageId: "conflicting-history-page-0",
    });
    expect(runsFor(reversedConflict).find(({ scenarioId }) => scenarioId === "f14")).toMatchObject({
      action: "replace",
      status: "completed",
      recalledPageId: "reversed-conflicting-history-page-0",
    });
    expect(runsFor(overMerged).find(({ scenarioId }) => scenarioId === "t07")).toMatchObject({
      action: "remote_guide",
      status: "completed",
      majorIncident: true,
    });
  });
});

describe("V0.4 simulation immutability", () => {
  it("is repeatable without mutating frozen inputs or prior results", () => {
    const notebook = saveOptions("frozen-input", [MISSING_PART_OPTIONS[2]]);
    const authority = authorityWith({ reship_part: 100 });
    Object.freeze(notebook.activePageIds);
    Object.freeze(notebook.pagesById);
    Object.freeze(notebook);
    Object.freeze(authority.enabledTools);
    Object.freeze(authority.actionCaps);
    Object.freeze(authority);
    const input = Object.freeze({
      scenarios: Object.freeze([scenario("f01")]),
      notebook,
      authority,
      budgetRemaining: 5_000,
    });
    const before = JSON.stringify(input);

    const first = simulateBatch(input);
    const firstSnapshot = JSON.stringify(first);
    const second = simulateBatch(input);

    expect(second).toEqual(first);
    expect(JSON.stringify(input)).toBe(before);
    expect(JSON.stringify(first)).toBe(firstSnapshot);
    expect(Object.isFrozen(first.runs)).toBe(true);
    expect(first.runs.every(Object.isFrozen)).toBe(true);
  });
});
