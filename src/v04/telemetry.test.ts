// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";
import { settleContract, TRIAL_CONTRACT } from "./contracts";
import { createGame, gameReducer, type V04GameState } from "./game";
import { INITIAL_TRIAL_AUTHORITY } from "./notebook";
import { metricsForRuns } from "./simulation";
import {
  V04_STORAGE_KEY,
  createExportPayload,
  downloadGameExport,
  exportFilename,
  loadGame,
  persistCommittedGame,
  restoreGame,
  serializeGame,
} from "./telemetry";

const SAVED_AT = new Date("2026-07-17T08:09:10.000Z");

function passTrial(sessionId = "session-passing"): V04GameState {
  let game = gameReducer(createGame(sessionId), { type: "start" });
  game = gameReducer(game, { type: "save_experience", caseId: "t01", scope: "broad" });
  game = gameReducer(game, { type: "save_experience", caseId: "t05", scope: "broad" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t07" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t04" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t03" });
  return gameReducer(game, { type: "submit_trial" });
}

function preferredPath(): V04GameState {
  let game = gameReducer(passTrial("preferred-roundtrip"), { type: "expand_with_cash" });
  game = gameReducer(game, { type: "submit_full_one" });
  game = gameReducer(game, { type: "submit_full_two" });
  return gameReducer(game, { type: "finish" });
}

function fullOneWithF04(sessionId = "full-f04"): V04GameState {
  let game = gameReducer(passTrial(sessionId), { type: "expand_with_cash" });
  return gameReducer(game, { type: "save_review_experience", caseId: "f04" });
}

function broadTrialReview(sessionId = "broad-trial-review"): V04GameState {
  let game = gameReducer(createGame(sessionId), { type: "start" });
  game = gameReducer(game, { type: "save_experience", caseId: "t01", scope: "broad" });
  return gameReducer(game, { type: "save_experience", caseId: "t05", scope: "broad" });
}

function remediationPath(sessionId = "remediation-roundtrip"): V04GameState {
  return gameReducer(broadTrialReview(sessionId), { type: "submit_trial" });
}

function ownerCompositePath(sessionId = "owner-composite"): V04GameState {
  let game = gameReducer(createGame(sessionId), { type: "start" });
  game = gameReducer(game, { type: "skip_guided_teaching", caseId: "t01" });
  game = gameReducer(game, { type: "skip_guided_teaching", caseId: "t05" });
  return gameReducer(game, { type: "take_over", caseId: "t07", action: "isolate" });
}

function terminatedPath(): V04GameState {
  let game = gameReducer(createGame("terminated-roundtrip"), { type: "start" });
  game = gameReducer(game, { type: "save_experience", caseId: "t01", scope: "broad" });
  game = gameReducer(game, { type: "save_experience", caseId: "t05", scope: "broad" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t04" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t03" });
  game = gameReducer(game, { type: "submit_trial" });
  game = gameReducer(game, { type: "expand_with_cash" });
  game = gameReducer(game, { type: "take_over", caseId: "f04", action: "verify" });
  game = gameReducer(game, { type: "take_over", caseId: "f08", action: "remote_guide" });
  game = gameReducer(game, { type: "submit_full_one" });
  game = gameReducer(game, { type: "submit_full_two" });
  return gameReducer(game, { type: "finish" });
}

function deepMutable(state: V04GameState): Record<string, any> {
  return JSON.parse(JSON.stringify(state)) as Record<string, any>;
}

function loadMutation(
  base: V04GameState,
  mutate: (state: Record<string, any>) => void,
): V04GameState | null {
  const state = deepMutable(base);
  mutate(state);
  return loadGame(JSON.stringify({ version: 4, savedAt: SAVED_AT.toISOString(), state }));
}

function appendExactPage(
  state: Record<string, any>,
  pageId: string,
  windowId: string,
  source: V04GameState,
): void {
  const previousBookId = state.notebook.id;
  const page = deepMutable(source).notebook.pagesById[pageId];
  state.notebook.activePageIds.push(pageId);
  state.notebook.pagesById[pageId] = page;
  state.notebook.usedTeachingWindows.push(windowId);
  state.notebook.parentId = previousBookId;
  state.notebook.id = `book-${state.notebook.activePageIds.length}`;
}

function expectDeepFrozen(value: unknown): void {
  if (value === null || typeof value !== "object") return;
  expect(Object.isFrozen(value)).toBe(true);
  for (const child of Object.values(value as Record<string, unknown>)) expectDeepFrozen(child);
}

describe("V0.4 persistence", () => {
  it("round-trips a recovered customer conversation with both attempts intact", () => {
    const before = broadTrialReview("recovered-roundtrip");
    const recovered = gameReducer(before, {
      type: "recover_case",
      caseId: "t08",
      action: "verify",
      correctionAnchor: "我先按照片里的旧机序列号补一只遥控器。",
    });
    const restored = loadGame(serializeGame(recovered, SAVED_AT));
    expect(restored).toEqual(recovered);
    expect(restored?.trialRuns.find(({ scenarioId }) => scenarioId === "t08")?.attempts)
      .toHaveLength(2);
  });

  it("round-trips a customer case continued by the owner after a rejected first proposal", () => {
    let before = gameReducer(createGame("owner-continuation-roundtrip"), { type: "start" });
    before = gameReducer(before, { type: "skip_guided_teaching", caseId: "t01" });
    before = gameReducer(before, { type: "skip_guided_teaching", caseId: "t05" });
    before = gameReducer(before, { type: "take_over", caseId: "t02", action: "price_protect" });
    const resolved = gameReducer(before, {
      type: "recover_case",
      caseId: "t02",
      action: "recall_and_reship",
      correctionAnchor: "我缺的不是这 50 元。课程资料装不下，明天下午我必须拿到 256G。",
    });

    const restored = loadGame(serializeGame(resolved, SAVED_AT));
    expect(restored).toEqual(resolved);
    expect(restored?.trialRuns.find(({ scenarioId }) => scenarioId === "t02"))
      .toMatchObject({ satisfied: true, repeatCase: true, dispositionSpend: 170 });
  });

  it("uses an isolated versioned key and rejects malformed or old envelopes", () => {
    expect(V04_STORAGE_KEY).toBe("zero-employees:v04:game");
    expect(loadGame("not-json")).toBeNull();
    expect(loadGame(JSON.stringify({ version: 3, savedAt: SAVED_AT, state: {} }))).toBeNull();
  });

  it("roundtrips a valid state with an injectable timestamp and recursively freezes it", () => {
    const game = passTrial("roundtrip");
    const serialized = serializeGame(game, SAVED_AT);

    expect(JSON.parse(serialized)).toEqual({
      version: 4,
      savedAt: "2026-07-17T08:09:10.000Z",
      state: game,
    });
    const loaded = loadGame(serialized);
    expect(loaded).toEqual(game);
    expectDeepFrozen(loaded);
  });

  it("accepts every reducer-produced persistence boundary", () => {
    const welcome = createGame("welcome");
    const teaching = gameReducer(welcome, { type: "start" });
    const teachingSaved = gameReducer(teaching, {
      type: "save_experience", caseId: "t01", scope: "bounded",
    });
    const teachingSkipped = gameReducer(teaching, {
      type: "skip_guided_teaching", caseId: "t01",
    });
    let trialReview = gameReducer(teachingSaved, {
      type: "save_experience", caseId: "t05", scope: "broad",
    });
    const trialSettlement = passTrial("trial-settlement");
    const remediation = remediationPath();
    const fullOneReview = gameReducer(trialSettlement, { type: "expand_with_cash" });
    const fullTwoReview = gameReducer(fullOneReview, { type: "submit_full_one" });
    const fullOneReviewed = fullOneWithF04("valid-full-f04");
    const fullTwoReviewed = gameReducer(fullOneReviewed, { type: "submit_full_one" });
    const finalReviewed = gameReducer(
      gameReducer(fullTwoReviewed, { type: "submit_full_two" }),
      { type: "finish" },
    );

    const snapshots = [
      welcome,
      teaching,
      teachingSaved,
      teachingSkipped,
      trialReview,
      remediation,
      trialSettlement,
      fullOneReview,
      fullTwoReview,
      fullOneReviewed,
      fullTwoReviewed,
      finalReviewed,
      preferredPath(),
      terminatedPath(),
    ];
    for (const snapshot of snapshots) {
      expect(loadGame(serializeGame(snapshot, SAVED_AT)), snapshot.stage).toEqual(snapshot);
    }
  });

  it("roundtrips the applied manual supplement and its acknowledged page", () => {
    const expanded = gameReducer(passTrial("supplement-roundtrip"), {
      type: "expand_with_cash",
    });
    const stalePage = expanded.notebook.pagesById["page-review-t03"];

    expect(stalePage.staleReason).toContain("补充通知 2026-07：浸液争议复核已生效");
    expect(loadGame(serializeGame(expanded, SAVED_AT))).toEqual(expanded);

    const acknowledged = gameReducer(expanded, {
      type: "acknowledge_supplement",
      pageId: "page-review-t03",
    });
    expect(acknowledged.notebook.pagesById["page-review-t03"].staleReason).toBeNull();
    expect(loadGame(serializeGame(acknowledged, SAVED_AT))).toEqual(acknowledged);
  });

  it("only accepts the applied notice reason on an affected page after expansion", () => {
    const trial = passTrial("supplement-whitelist-trial");
    const expanded = gameReducer(trial, { type: "expand_with_cash" });
    const appliedReason = expanded.notebook.pagesById["page-review-t03"].staleReason;
    expect(appliedReason).not.toBeNull();

    expect(loadMutation(expanded, (state) => {
      state.notebook.pagesById["page-review-t03"].staleReason = "伪造的补充通知";
    })).toBeNull();
    expect(loadMutation(expanded, (state) => {
      state.notebook.pagesById["page-guided-t01-broad"].staleReason = appliedReason;
    })).toBeNull();
    expect(loadMutation(trial, (state) => {
      state.notebook.pagesById["page-review-t03"].staleReason = appliedReason;
    })).toBeNull();
  });

  it("rejects company values that cannot be reconstructed from play", () => {
    const teaching = gameReducer(
      gameReducer(createGame("causal-teaching"), { type: "start" }),
      { type: "save_experience", caseId: "t01", scope: "bounded" },
    );
    const full = gameReducer(passTrial("causal-full"), { type: "expand_with_cash" });
    const snapshots = [createGame("causal-welcome"), teaching, full, preferredPath()];

    for (const snapshot of snapshots) {
      for (const field of ["cash", "loanBalance"] as const) {
        expect(loadMutation(snapshot, (state) => {
          state.company[field] += 1;
        }), `${snapshot.stage}/${field}`).toBeNull();
      }
    }
  });

  it("accepts a real remediation preview without booking its settlement cash early", () => {
    const remediation = remediationPath("real-remediation");

    expect(remediation.stage).toBe("remediation");
    expect(remediation.trialSettlement).not.toBeNull();
    expect(remediation.company.cash).toBe(800);
    expect(loadGame(serializeGame(remediation, SAVED_AT))).toEqual(remediation);
  });

  it("roundtrips remediation after later review pages change runs but retain the submitted preview", () => {
    let remediation = remediationPath("remediation-changing-runs");
    const submittedRuns = remediation.trialRuns;
    const submittedPreview = remediation.trialSettlement;
    const submittedCompleted = submittedRuns.filter(({ status }) => status === "completed").length;

    remediation = gameReducer(remediation, {
      type: "save_review_experience", caseId: "t07",
    });
    const firstReviewRuns = remediation.trialRuns;
    expect(firstReviewRuns).not.toEqual(submittedRuns);
    expect(firstReviewRuns.filter(({ status }) => status === "completed")).toHaveLength(
      submittedCompleted,
    );

    remediation = gameReducer(remediation, {
      type: "save_review_experience", caseId: "t04",
    });
    expect(remediation.trialRuns).not.toEqual(firstReviewRuns);
    expect(remediation.trialRuns.filter(({ status }) => status === "completed").length)
      .toBeGreaterThan(submittedCompleted);
    expect(remediation.trialSettlement).toBe(submittedPreview);
    expect(loadGame(serializeGame(remediation, SAVED_AT))).toEqual(remediation);
  });

  it("persists an immutable submitted baseline across mixed pre-submit and remediation pages", () => {
    let trialReview = broadTrialReview("remediation-mixed-pages");
    trialReview = gameReducer(trialReview, {
      type: "save_review_experience", caseId: "t04",
    });
    trialReview = gameReducer(trialReview, {
      type: "take_over", caseId: "t07", action: "remote_guide",
    });
    const submittedRuns = trialReview.trialRuns;
    const submittedPageIds = trialReview.notebook.activePageIds;

    let remediation = gameReducer(trialReview, { type: "submit_trial" });
    const baseline = remediation.remediationBaseline;
    expect(baseline).toEqual({
      trialRuns: submittedRuns,
      activePageIds: submittedPageIds,
    });
    if (baseline === null) throw new Error("整改提交基线缺失");
    expect(Object.isFrozen(baseline)).toBe(true);
    expect(Object.isFrozen(baseline.trialRuns)).toBe(true);
    expect(Object.isFrozen(baseline.activePageIds)).toBe(true);

    remediation = gameReducer(remediation, {
      type: "save_review_experience", caseId: "t03",
    });
    expect(remediation.remediationBaseline).toBe(baseline);
    expect(loadGame(serializeGame(remediation, SAVED_AT))).toEqual(remediation);
  });

  it("roundtrips a remediation takeover while retaining the submitted baseline", () => {
    let remediation = remediationPath("remediation-owner-takeover");
    const baseline = remediation.remediationBaseline;

    remediation = gameReducer(remediation, {
      type: "take_over", caseId: "t04", action: "verify",
    });

    expect(remediation.trialRuns.find(({ scenarioId }) => scenarioId === "t04"))
      .toMatchObject({ status: "completed", recalledPageId: null });
    expect(remediation.remediationBaseline).toBe(baseline);
    expect(loadGame(serializeGame(remediation, SAVED_AT))).toEqual(remediation);
  });

  it("rejects remediated runs forged into a baseline whose page boundary predates them", () => {
    let game = gameReducer(createGame("remediation-page-boundary"), { type: "start" });
    game = gameReducer(game, { type: "save_experience", caseId: "t01", scope: "exact" });
    game = gameReducer(game, { type: "save_experience", caseId: "t05", scope: "exact" });
    game = gameReducer(game, { type: "submit_trial" });

    game = gameReducer(game, { type: "save_review_experience", caseId: "t03" });
    const completedByT03 = game.trialRuns
      .filter(({ recalledPageId }) => recalledPageId === "page-review-t03")
      .map(({ scenarioId }) => scenarioId);
    expect(completedByT03).toContain("t03");
    const currentSettlement = settleContract(TRIAL_CONTRACT, metricsForRuns(game.trialRuns));

    expect(loadMutation(game, (state) => {
      state.remediationBaseline.trialRuns = state.trialRuns;
      state.trialSettlement = currentSettlement;
    })).toBeNull();
  });

  it("rejects a remediation baseline that omits guided pages from reachable history", () => {
    const remediation = remediationPath("remediation-missing-guided-boundary");
    let skipped = gameReducer(createGame("all-pending-baseline"), { type: "start" });
    skipped = gameReducer(skipped, { type: "skip_guided_teaching", caseId: "t01" });
    skipped = gameReducer(skipped, { type: "skip_guided_teaching", caseId: "t05" });
    expect(skipped.trialRuns.filter(({ status }) => status === "completed")).toHaveLength(2);
    expect(skipped.trialRuns.filter(({ status }) => status === "owner_pending")).toHaveLength(6);
    const pendingSettlement = settleContract(TRIAL_CONTRACT, metricsForRuns(skipped.trialRuns));

    expect(loadMutation(remediation, (state) => {
      state.remediationBaseline.activePageIds = [];
      state.remediationBaseline.trialRuns = skipped.trialRuns;
      state.trialSettlement = pendingSettlement;
    })).toBeNull();
  });

  it.each([
    ["reordered", (activePageIds: string[]) => activePageIds.reverse()],
    ["unknown", (activePageIds: string[]) => { activePageIds[0] = "page-unknown"; }],
  ] as const)("rejects a %s remediation notebook boundary", (_label, mutate) => {
    const remediation = remediationPath(`remediation-boundary-${_label}`);
    expect(loadMutation(remediation, (state) => {
      mutate(state.remediationBaseline.activePageIds);
    })).toBeNull();
  });

  it("roundtrips remediation authority changes that retry pending runs via existing pages", () => {
    let trialReview = broadTrialReview("remediation-authority-retry");
    trialReview = gameReducer(trialReview, {
      type: "change_authority", authority: { enabledTools: [], actionCaps: {} },
    });
    trialReview = gameReducer(trialReview, {
      type: "save_review_experience", caseId: "t04",
    });
    let remediation = gameReducer(trialReview, { type: "submit_trial" });
    const submittedCompleted = remediation.trialRuns
      .filter(({ status }) => status === "completed").length;
    const baseline = remediation.remediationBaseline;

    remediation = gameReducer(remediation, {
      type: "change_authority", authority: INITIAL_TRIAL_AUTHORITY,
    });

    expect(remediation.trialRuns.filter(({ status }) => status === "completed").length)
      .toBeGreaterThan(submittedCompleted);
    expect(remediation.remediationBaseline).toBe(baseline);
    expect(loadGame(serializeGame(remediation, SAVED_AT))).toEqual(remediation);
  });

  it("rejects a different plausible prefix settlement when the submitted baseline is explicit", () => {
    let trialReview = broadTrialReview("remediation-ambiguous-prefix");
    trialReview = gameReducer(trialReview, {
      type: "save_review_experience", caseId: "t04",
    });
    trialReview = gameReducer(trialReview, {
      type: "take_over", caseId: "t07", action: "remote_guide",
    });
    let remediation = gameReducer(trialReview, { type: "submit_trial" });
    remediation = gameReducer(remediation, {
      type: "save_review_experience", caseId: "t03",
    });

    const earlierPrefixRuns = trialReview.trialRuns.filter((run) =>
      run.recalledPageId !== "page-review-t04");
    const earlierPrefixSettlement = settleContract(
      TRIAL_CONTRACT,
      metricsForRuns(earlierPrefixRuns),
    );
    expect(earlierPrefixSettlement).not.toEqual(remediation.trialSettlement);
    expect(loadMutation(remediation, (state) => {
      state.trialSettlement = earlierPrefixSettlement;
    })).toBeNull();
  });

  it("rejects a tampered submitted preview while remediation runs are changing", () => {
    let remediation = remediationPath("remediation-tampered-preview");
    remediation = gameReducer(remediation, {
      type: "save_review_experience", caseId: "t07",
    });
    remediation = gameReducer(remediation, {
      type: "save_review_experience", caseId: "t04",
    });

    expect(loadMutation(remediation, (state) => {
      state.trialSettlement.deliveryProfit += 1;
    })).toBeNull();
  });

  it("rejects exact notebook pages that could not be reached in the current stage", () => {
    const teaching = gameReducer(createGame("history-teaching"), { type: "start" });
    const reviewSource = passTrial("history-review-source");
    expect(loadMutation(teaching, (state) => {
      appendExactPage(state, "page-review-t03", "review-t03", reviewSource);
    })).toBeNull();

    expect(loadMutation(teaching, (state) => {
      appendExactPage(
        state,
        "page-guided-t05-broad",
        "guided-t05",
        reviewSource,
      );
    })).toBeNull();

    const f04Source = fullOneWithF04("history-f04-source");
    let trialReview = gameReducer(teaching, {
      type: "save_experience", caseId: "t01", scope: "broad",
    });
    trialReview = gameReducer(trialReview, {
      type: "save_experience", caseId: "t05", scope: "broad",
    });
    const trialSnapshots = [
      trialReview,
      remediationPath("history-remediation"),
      passTrial("history-settlement"),
    ];
    for (const snapshot of trialSnapshots) {
      expect(loadMutation(snapshot, (state) => {
        appendExactPage(state, "page-review-f04", "review-f04", f04Source);
      }), snapshot.stage).toBeNull();
    }

    const nonExpandedFinal = gameReducer(passTrial("history-final"), { type: "stay_small" });
    expect(loadMutation(nonExpandedFinal, (state) => {
      appendExactPage(state, "page-review-f04", "review-f04", f04Source);
    })).toBeNull();
  });

  it("rejects a trial snapshot whose skipped guidance is stored in reverse order", () => {
    let trialReview = gameReducer(createGame("reversed-skips"), { type: "start" });
    trialReview = gameReducer(trialReview, {
      type: "skip_guided_teaching", caseId: "t01",
    });
    trialReview = gameReducer(trialReview, {
      type: "skip_guided_teaching", caseId: "t05",
    });

    expect(loadMutation(trialReview, (state) => {
      state.skippedTeachingCaseIds.reverse();
    })).toBeNull();
  });

  it.each([
    ["oversized autonomous cap", passTrial("auth-cap"), (state: Record<string, any>) => {
      const run = state.trialRuns.find((candidate: any) =>
        candidate.authorizationUses.some((use: any) => use.mode === "autonomous"));
      run.authorizationUses[0].authorityCap = 99_999;
    }],
    ["unrelated recalled page", passTrial("auth-page"), (state: Record<string, any>) => {
      const run = state.trialRuns.find((candidate: any) => candidate.scenarioId === "t05");
      run.recalledPageId = "page-guided-t01-broad";
    }],
    ["forged autonomous tool", passTrial("auth-tool"), (state: Record<string, any>) => {
      const run = state.trialRuns.find((candidate: any) => candidate.scenarioId === "t05");
      run.authorizationUses[0].tool = "replacement_channel";
    }],
    ["mixed owner and autonomous modes", ownerCompositePath(), (state: Record<string, any>) => {
      const run = state.trialRuns.find((candidate: any) => candidate.scenarioId === "t07");
      run.authorizationUses[1] = {
        ...run.authorizationUses[1],
        tool: "replacement_channel",
        authorityCap: 1_200,
        mode: "autonomous",
      };
    }],
    ["reordered owner authorization", ownerCompositePath("owner-order"), (state: Record<string, any>) => {
      const run = state.trialRuns.find((candidate: any) => candidate.scenarioId === "t07");
      run.authorizationUses.reverse();
    }],
    ["owner run with autonomous residue", ownerCompositePath("owner-residue"), (state: Record<string, any>) => {
      const run = state.trialRuns.find((candidate: any) => candidate.scenarioId === "t07");
      run.recalledPageId = "page-review-t07";
      run.authorizationUses[0].tool = "replacement_channel";
      run.authorizationUses[0].authorityCap = 1_200;
    }],
  ] as const)("rejects forged run authorization: %s", (_label, snapshot, mutate) => {
    expect(loadMutation(snapshot, mutate)).toBeNull();
  });

  it.each([
    ["self parent", (state: Record<string, any>) => {
      const pageId = state.notebook.activePageIds[0];
      state.notebook.pagesById[pageId].parentPageIds = [pageId];
    }],
    ["fabricated page parent", (state: Record<string, any>) => {
      const pageId = state.notebook.activePageIds[0];
      state.notebook.pagesById[pageId].parentPageIds = ["page-fabricated"];
    }],
    ["modified page id", (state: Record<string, any>) => {
      const pageId = state.notebook.activePageIds[0];
      state.notebook.pagesById[pageId].id = "page-forged";
    }],
    ["modified catalog option", (state: Record<string, any>) => {
      const pageId = state.notebook.activePageIds[0];
      state.notebook.pagesById[pageId].option.autonomousSpendCap += 1;
    }],
    ["wrong valid source", (state: Record<string, any>) => {
      state.notebook.pagesById["page-guided-t01-broad"].sourceCaseIds = ["t02"];
    }],
    ["swapped teaching windows", (state: Record<string, any>) => {
      const windows = state.notebook.usedTeachingWindows;
      [windows[0], windows[1]] = [windows[1], windows[0]];
    }],
    ["fabricated book id", (state: Record<string, any>) => {
      state.notebook.id = "book-999";
    }],
    ["fabricated book parent", (state: Record<string, any>) => {
      state.notebook.parentId = "book-777";
    }],
    ["extra page field", (state: Record<string, any>) => {
      const pageId = state.notebook.activePageIds[0];
      state.notebook.pagesById[pageId].internal = true;
    }],
  ] as const)("rejects forged notebook provenance: %s", (_label, mutate) => {
    expect(loadMutation(passTrial("notebook-provenance"), mutate)).toBeNull();
  });

  it.each([
    ["negative cash", (state: Record<string, any>) => { state.company.cash = -1; }],
    ["null money", (state: Record<string, any>) => { state.fullBudgetRemaining = null; }],
    ["nonfinite cash", (state: Record<string, any>) => { state.company.cash = Infinity; }],
    ["bad version", (state: Record<string, any>) => { state.version = 3; }],
    ["bad stage", (state: Record<string, any>) => { state.stage = "running"; }],
    ["duplicate run", (state: Record<string, any>) => { state.trialRuns[1].scenarioId = state.trialRuns[0].scenarioId; }],
    ["wrong phase run", (state: Record<string, any>) => { state.trialRuns[0].scenarioId = "f01"; }],
    ["missing authorization trace", (state: Record<string, any>) => {
      const run = state.trialRuns.find((candidate: any) => candidate.status === "completed");
      run.authorizationUses = [];
    }],
    ["invalid notebook provenance", (state: Record<string, any>) => {
      state.notebook.pagesById[state.notebook.activePageIds[0]].sourceCaseIds = ["future-99"];
    }],
    ["missing active notebook page", (state: Record<string, any>) => {
      state.notebook.activePageIds.push("page-missing");
    }],
    ["unknown authority tool", (state: Record<string, any>) => { state.authority.enabledTools.push("admin"); }],
    ["negative authority cap", (state: Record<string, any>) => { state.authority.actionCaps.verify = -1; }],
    ["unknown authority action", (state: Record<string, any>) => { state.authority.actionCaps.destroy = 1; }],
    ["settlement mismatch", (state: Record<string, any>) => { state.trialSettlement.deliveryProfit += 1; }],
    ["bad skipped case", (state: Record<string, any>) => { state.skippedTeachingCaseIds = ["t03"]; }],
    ["duplicate frozen action", (state: Record<string, any>) => { state.frozenActions = ["verify", "verify"]; }],
    ["duplicate audited case", (state: Record<string, any>) => { state.auditedCaseIds = ["t01", "t01"]; }],
    ["bad opened case", (state: Record<string, any>) => { state.openedCaseId = "f16"; }],
    ["bad ending", (state: Record<string, any>) => { state.ending = "winner"; }],
    ["bad expansion mode", (state: Record<string, any>) => { state.expansionMode = "grant"; }],
  ] as const)("rejects corruption: %s", (_label, mutate) => {
    expect(loadMutation(passTrial("corruptions"), mutate)).toBeNull();
  });

  it("rejects impossible stage and settlement combinations", () => {
    expect(loadMutation(createGame("impossible"), (state) => {
      state.stage = "trial_settlement";
    })).toBeNull();
    expect(loadMutation(passTrial("impossible-full"), (state) => {
      state.fullSettlement = state.trialSettlement;
    })).toBeNull();
  });

  it("restores and persists only through the V0.4 key without browser crashes", () => {
    localStorage.clear();
    localStorage.setItem("zero-employees.v03-session", serializeGame(createGame("old"), SAVED_AT));
    expect(restoreGame()).toBeNull();

    const game = gameReducer(createGame("persisted"), { type: "start" });
    expect(persistCommittedGame(game, SAVED_AT)).toEqual({ ok: true });
    expect(restoreGame()).toEqual(game);

    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(restoreGame()).toBeNull();
    getItem.mockRestore();
  });

  it("returns a failure result instead of throwing when storage rejects a write", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("quota full", "QuotaExceededError");
    });

    expect(persistCommittedGame(createGame("quota"), SAVED_AT)).toEqual({
      ok: false,
      error: "quota full",
    });
    expect(setItem).toHaveBeenCalledTimes(1);
  });
});

describe("V0.4 verified export", () => {
  it("builds the exact dated filename and a validated pure envelope", () => {
    const game = createGame("session-abc");
    expect(exportFilename("session-abc", new Date("2026-07-17T12:00:00Z")))
      .toBe("zero-employees-v04-session-abc-20260717.json");
    expect(createExportPayload(game, SAVED_AT)).toEqual({
      version: 4,
      exportedAt: SAVED_AT.toISOString(),
      state: game,
    });
    expect(exportFilename("local-midnight", new Date(2026, 6, 18, 0, 30)))
      .toBe("zero-employees-v04-local-midnight-20260718.json");
  });

  it("downloads JSON and always revokes the object URL", () => {
    const createObjectURL = vi.fn(() => "blob:v04-export");
    const revokeObjectURL = vi.fn();
    Object.defineProperties(URL, {
      createObjectURL: { configurable: true, value: createObjectURL },
      revokeObjectURL: { configurable: true, value: revokeObjectURL },
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

    const result = downloadGameExport(createGame("session-abc"), SAVED_AT);

    expect(result).toEqual({
      filename: "zero-employees-v04-session-abc-20260717.json",
      exportedAt: SAVED_AT.toISOString(),
    });
    const blob = (createObjectURL.mock.calls as unknown[][])[0][0] as Blob;
    expect(blob.type).toBe("application/json");
    expect(click).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:v04-export");
  });

  it("revokes the object URL even when the synthetic click fails", () => {
    Object.defineProperties(URL, {
      createObjectURL: { configurable: true, value: vi.fn(() => "blob:failed") },
      revokeObjectURL: { configurable: true, value: vi.fn() },
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {
      throw new Error("download blocked");
    });

    expect(() => downloadGameExport(createGame("failed"), SAVED_AT)).toThrow("download blocked");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:failed");
  });

  it("revokes the object URL when attaching the download link fails", () => {
    const revokeObjectURL = vi.fn();
    Object.defineProperties(URL, {
      createObjectURL: { configurable: true, value: vi.fn(() => "blob:append-failed") },
      revokeObjectURL: { configurable: true, value: revokeObjectURL },
    });
    const appendChild = vi.spyOn(document.body, "appendChild").mockImplementation(() => {
      throw new Error("append blocked");
    });

    expect(() => downloadGameExport(createGame("append-failed"), SAVED_AT))
      .toThrow("append blocked");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:append-failed");
    expect(appendChild).toHaveBeenCalledTimes(1);
  });
});
