import { describe, expect, it } from "vitest";
import { createGame, gameReducer } from "./game";
import { INSTALLATION_OPTIONS, MISSING_PART_OPTIONS } from "./scenarios";
import {
  GUIDED_PAGE_SPECS,
  GUIDED_PRESET_CHOICES,
  composeGuidedOption,
  guidedBoundaryExamples,
  guidedCritiquesFor,
  guidedPageId,
  guidedRestatementFor,
} from "./teaching";
import { loadGame, serializeGame } from "./telemetry";
import type { ExperienceOption, ExperienceScope } from "./types";

const SCOPES: readonly ExperienceScope[] = ["exact", "bounded", "broad"];

function mechanicalFields(option: ExperienceOption) {
  const { sentence: _sentence, ...fields } = option;
  return fields;
}

describe("guided teaching dialogue content", () => {
  it("restates the observed basis after each guided case without declaring a correct answer", () => {
    expect(guidedRestatementFor("t01", "reship_part")).toBe(
      "我理解你先确认标准套装确实缺少充电器，再只补发缺件，避免让客户整机换货。要把这条处理原则记下来吗？",
    );
    expect(guidedRestatementFor("t05", "remote_guide")).toContain("Buds 序列号");
    expect(guidedRestatementFor("t05", "remote_guide")).not.toContain("门厚");
    expect(guidedRestatementFor("t05", "remote_guide")).not.toContain("正确做法");
  });

  it("anchors three critiques with two follow-up questions on each guided case", () => {
    for (const caseId of ["t01", "t05"] as const) {
      const critiques = guidedCritiquesFor(caseId);
      expect(critiques).toHaveLength(3);
      for (const critique of critiques) {
        expect([1, 3]).toContain(critique.lineIndex);
        expect(critique.questions).toHaveLength(2);
        expect(critique.questions[1].id).toBe("spend");
        for (const question of critique.questions) {
          expect(question.answers.length).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });

  it("reproduces the three legacy options mechanically through preset combos", () => {
    for (const caseId of ["t01", "t05"] as const) {
      const legacy = caseId === "t01" ? MISSING_PART_OPTIONS : INSTALLATION_OPTIONS;
      for (const scope of SCOPES) {
        const composed = composeGuidedOption(caseId, GUIDED_PRESET_CHOICES[caseId][scope]);
        const target = legacy.find((option) => option.scope === scope);
        if (!target) throw new Error(`缺少范围 ${scope} 的旧版对照选项`);
        expect(mechanicalFields(composed)).toEqual(mechanicalFields(target));
      }
    }
  });

  it("composes a full natural sentence and matching boundary examples", () => {
    const choices = GUIDED_PRESET_CHOICES.t01.bounded;
    const option = composeGuidedOption("t01", choices);
    expect(option.sentence).toBe(
      "确认缺少能单独补发的小件时，我会先补件，记录对不上就先核验；单笔 ¥100 以内我自己办，证据对不上或同一客户再次售后，我先来问你。",
    );
    expect(guidedBoundaryExamples("t01", choices)).toEqual([
      "客户确认澜川 Air 少了原装数据线，我核对记录后补发数据线。",
      "开箱照片和出库记录对不上，我先来问你。",
    ]);
  });

  it("rejects unknown critiques, missing answers, and mismatched questions", () => {
    expect(() => composeGuidedOption("t01", {
      critiqueId: "not-a-critique",
      answers: { scope: "any_claim", spend: "high" },
    })).toThrowError();
    expect(() => composeGuidedOption("t01", {
      critiqueId: "speed",
      answers: { spend: "high" },
    })).toThrowError("引导教学的回答和欧拉的追问对不上");
    expect(() => composeGuidedOption("t01", {
      critiqueId: "speed",
      answers: { ladder: "fastest", spend: "high" },
    })).toThrowError();
    expect(() => composeGuidedOption("t01", {
      critiqueId: "speed",
      answers: { scope: "no-such-answer", spend: "high" },
    })).toThrowError();
  });

  it("enumerates 54 unique legal composed pages for the save whitelist", () => {
    expect(GUIDED_PAGE_SPECS).toHaveLength(54);
    const ids = GUIDED_PAGE_SPECS.map(({ page }) => page.id);
    expect(new Set(ids).size).toBe(54);
    for (const spec of GUIDED_PAGE_SPECS) {
      expect(["guided-t01", "guided-t05"]).toContain(spec.windowId);
      expect(spec.page.sentence).toBe(spec.page.option.sentence);
      expect(Object.isFrozen(spec.page)).toBe(true);
    }
  });
});

describe("guided teaching through the reducer", () => {
  it("writes a composed page for one energy and simulates the trial with it", () => {
    let game = gameReducer(createGame("composed-teaching"), { type: "start" });
    game = gameReducer(game, {
      type: "save_experience",
      caseId: "t01",
      choices: GUIDED_PRESET_CHOICES.t01.broad,
    });
    game = gameReducer(game, {
      type: "save_experience",
      caseId: "t05",
      choices: GUIDED_PRESET_CHOICES.t05.broad,
    });

    let legacy = gameReducer(createGame("legacy-teaching"), { type: "start" });
    legacy = gameReducer(legacy, { type: "save_experience", caseId: "t01", scope: "broad" });
    legacy = gameReducer(legacy, { type: "save_experience", caseId: "t05", scope: "broad" });

    expect(game.company).toEqual(legacy.company);
    expect(game.stage).toBe("trial_review");
    expect(game.notebook.activePageIds).toEqual([
      guidedPageId("t01", GUIDED_PRESET_CHOICES.t01.broad),
      guidedPageId("t05", GUIDED_PRESET_CHOICES.t05.broad),
    ]);
    const stripPage = (runs: typeof game.trialRuns) =>
      runs.map(({ recalledPageId: _p, rationale: _r, ...rest }) => rest);
    expect(stripPage(game.trialRuns)).toEqual(stripPage(legacy.trialRuns));
    expect(game.trialBudgetRemaining).toBe(legacy.trialBudgetRemaining);
  });

  it("rejects providing both a legacy scope and dialogue choices, or neither", () => {
    const started = gameReducer(createGame("invalid-teaching"), { type: "start" });
    expect(() => gameReducer(started, {
      type: "save_experience",
      caseId: "t01",
      scope: "broad",
      choices: GUIDED_PRESET_CHOICES.t01.broad,
    })).toThrowError("引导教学不能同时提供两种写入方式");
    expect(() => gameReducer(started, {
      type: "save_experience",
      caseId: "t01",
    })).toThrowError("引导教学缺少要写入的经验内容");
  });

  it("keeps composed pages restorable through the strict save whitelist", () => {
    let game = gameReducer(createGame("composed-persistence"), { type: "start" });
    game = gameReducer(game, {
      type: "save_experience",
      caseId: "t01",
      choices: { critiqueId: "records", answers: { scope: "small_parts", spend: "mid" } },
    });
    game = gameReducer(game, {
      type: "save_experience",
      caseId: "t05",
      choices: { critiqueId: "steps", answers: { ladder: "remote_only", spend: "low" } },
    });

    const restored = loadGame(serializeGame(game));
    expect(restored).not.toBeNull();
    expect(restored?.notebook.pagesById).toEqual(game.notebook.pagesById);
    expect(restored?.trialRuns).toEqual(game.trialRuns);
  });
});
