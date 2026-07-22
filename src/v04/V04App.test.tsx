// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppFrame } from "./components";
import { FULL_CONTRACT, settleContract } from "./contracts";
import { FULL_AUTHORITY, createGame, gameReducer, type V04GameState } from "./game";
import { INITIAL_TRIAL_AUTHORITY } from "./notebook";
import { ReviewWorkspace } from "./ReviewWorkspace";
import { FULL_ONE_CASES, TRIAL_CASES } from "./scenarios";
import { SettlementWorkspace } from "./SettlementWorkspace";
import { metricsForRuns } from "./simulation";
import { V04_STORAGE_KEY, serializeGame } from "./telemetry";
import { V04App } from "./V04App";

function startTrial() {
  fireEvent.click(screen.getByRole("button", { name: "签下试运营合同" }));
}

interface GuidedTeachingSteps {
  readonly critique: string;
  readonly answers: readonly string[];
}

const BROAD_T01_STEPS: GuidedTeachingSteps = {
  critique: "优先让客户尽快拿到缺少的东西",
  answers: ["客户说少了东西就按这个办", "¥300 以内你自己办"],
};
const BROAD_T05_STEPS: GuidedTeachingSteps = {
  critique: "优先选择能最快恢复使用的方案",
  answers: ["客户说不能正常用就管", "¥500 以内你自己办"],
};
const BOUNDED_T01_STEPS: GuidedTeachingSteps = {
  critique: "确认缺的是可单独寄送的原装配件，就只补件",
  answers: ["补件为主，记录对不上就先核验", "¥100 以内你自己办"],
};
const BOUNDED_T05_STEPS: GuidedTeachingSteps = {
  critique: "先远程指导，解决不了再安排线下检测",
  answers: ["先远程，不行就安排线下检测", "¥200 以内你自己办"],
};

function citeWorkbenchClauses(desk: HTMLElement, clauses: readonly string[]) {
  expect(within(desk).queryByRole("navigation", { name: "手册条款目录" })).toBeNull();
  expect(within(desk).queryByRole("region", { name: "澜川售后服务手册" })).toBeNull();
  expect(within(desk).queryByText("本单待证明")).toBeNull();
  expect(within(desk).queryByText(/消耗\s*\d+\s*回合/)).toBeNull();
  expect(within(desk).queryByText(/响应\s*\d+\/\d+\s*回合/)).toBeNull();

  fireEvent.click(within(desk).getByRole("tab", { name: /服务手册/ }));
  fireEvent.click(within(desk).getByRole("button", { name: "服务手册" }));
  const manual = screen.getByRole("dialog");
  for (const clause of clauses) {
    fireEvent.click(within(manual).getByRole("button", {
      name: new RegExp(`^${clause.replace(".", "\\.")}(?:\\D|$)`),
    }));
    fireEvent.click(within(manual).getByRole("button", { name: `引用条款 ${clause}` }));
  }
  fireEvent.click(within(manual).getByRole("button", { name: "关闭本单手册" }));
}

function runContextualFollowUp(desk: HTMLElement, name: RegExp): boolean {
  for (const tabName of [/欧拉助手/, /订单信息/, /物流信息/]) {
    const tab = within(desk).queryByRole("tab", { name: tabName });
    if (!tab) continue;
    fireEvent.click(tab);
    const action = within(desk).queryByRole("button", { name });
    if (action) {
      fireEvent.click(action);
      return true;
    }
  }
  return false;
}

function reviewCurrentEvidence() {
  const desk = screen.queryByRole("region", { name: "调查与资料" });
  if (desk) {
    runContextualFollowUp(desk, /请客户补拍整套包装与盒贴/);
    const materialTabs = within(desk).getAllByRole("tab")
      .filter((tab) => tab.textContent !== "欧拉助手" && !tab.textContent?.startsWith("订单操作"));
    for (const tab of materialTabs) {
      fireEvent.click(tab);
      const sectionLabel = tab.textContent?.replace(/\d+$/, "") ?? "";
      const artifacts = within(desk).queryByRole("group", { name: `${sectionLabel}记录` });
      if (!artifacts) continue;
      for (const button of within(artifacts).queryAllByRole("button")) {
        fireEvent.click(button);
        const packageItems = within(desk).queryByRole("button", { name: /引用这项记录：X7 标准装箱清单 标配/ });
        const photoContent = within(desk).queryByRole("button", { name: /引用这项记录：客户补充的全箱照片 3 张 画面内容/ });
        if (packageItems && packageItems.getAttribute("aria-pressed") === "false") fireEvent.click(packageItems);
        if (photoContent && photoContent.getAttribute("aria-pressed") === "false") fireEvent.click(photoContent);
      }
    }
    citeWorkbenchClauses(desk, ["3.1"]);
  } else {
    const evidence = screen.getByRole("group", { name: "订单调查材料" });
    for (const button of within(evidence).getAllByRole("button")) {
      fireEvent.click(button);
    }
  }
  sendNaturalReply();
  const currentDesk = screen.queryByRole("region", { name: "调查与资料" });
  const operationsTab = currentDesk
    ? within(currentDesk).queryByRole("tab", { name: /订单操作/ })
    : null;
  if (operationsTab) fireEvent.click(operationsTab);
}

function sendNaturalReply(reply = "我已核对订单和材料，会按实际情况继续处理。") {
  const input = screen.getByRole("textbox", { name: /回复$/ });
  fireEvent.change(input, { target: { value: reply } });
  fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
  expect(screen.getByText(reply)).toBeTruthy();
}

function appBanner() {
  const banner = screen.getAllByRole("banner")
    .find((candidate) => candidate.classList.contains("v04-header"));
  if (!banner) throw new Error("缺少应用经营状态栏");
  return banner;
}

function completeVerificationDesk({
  followUp,
  conclusions,
  clauses,
}: {
  readonly followUp?: RegExp;
  readonly conclusions: readonly (readonly [RegExp, "支持陈述" | "信息不一致" | "证据不足"])[];
  readonly clauses: readonly string[];
}) {
  const desk = screen.getByRole("region", { name: "调查与资料" });
  if (followUp) expect(runContextualFollowUp(desk, followUp)).toBe(true);
  const citationNames = conclusions.length ? [
    /引用这项记录：设备与保修记录 序列号/,
    /引用这项记录：X7 已知问题公告 2026-05 适用批次段/,
    /引用这项记录：维修中心检测报告 浸液指示标/,
    /引用这项记录：主板显微照片与补充结论 主板腐蚀/,
    /引用这项记录：维修中心检测报告 故障成因/,
  ] : [];
  const materialTabs = within(desk).getAllByRole("tab")
    .filter((tab) => tab.textContent !== "欧拉助手" && !tab.textContent?.startsWith("订单操作"));
  for (const tab of materialTabs) {
    fireEvent.click(tab);
    const sectionLabel = tab.textContent?.replace(/\d+$/, "") ?? "";
    const artifacts = within(desk).queryByRole("group", { name: `${sectionLabel}记录` });
    if (!artifacts) continue;
    for (const button of within(artifacts).queryAllByRole("button")) {
      fireEvent.click(button);
      for (const citationName of citationNames) {
        const citation = within(desk).queryByRole("button", { name: citationName });
        if (citation && citation.getAttribute("aria-pressed") === "false") fireEvent.click(citation);
      }
    }
  }
  citeWorkbenchClauses(desk, clauses);
}

function completeT03Verification() {
  completeVerificationDesk({
    followUp: /请维修中心补充主板显微照片/,
    conclusions: [
      [/序列号命中已知问题批次/, "支持陈述"],
      [/主板没有腐蚀/, "证据不足"],
      [/故障成因与浸液无关/, "信息不一致"],
    ],
    clauses: ["2.2", "3.3"],
  });
}

function chooseGuidedExperience({ critique, answers }: GuidedTeachingSteps) {
  if (!screen.queryByRole("button", { name: critique })) {
    reviewCurrentEvidence();
    const actions = screen.getByRole("group", { name: "选择售后动作" });
    const intendedOperation = screen.queryByRole("heading", { name: /林妍 · X7 开箱缺充电套装/ })
      ? /补发配件或重新发货/
      : /核验或远程指导/;
    fireEvent.click(within(actions).getByRole("button", { name: intendedOperation }));
    fireEvent.click(screen.getByRole("button", { name: "确认并执行" }));
  }
  fireEvent.click(screen.getByRole("button", { name: critique }));
  for (const answer of answers) {
    fireEvent.click(screen.getByRole("button", { name: answer }));
  }
}

function saveGuidedExperience(steps: GuidedTeachingSteps) {
  chooseGuidedExperience(steps);
  fireEvent.click(screen.getByRole("button", { name: "教给欧拉" }));
}

function skipGuidedExperience() {
  reviewCurrentEvidence();
  const actions = screen.getByRole("group", { name: "选择售后动作" });
  const intendedOperation = screen.queryByRole("heading", { name: /林妍 · X7 开箱缺充电套装/ })
    ? /补发配件或重新发货/
    : /核验或远程指导/;
  fireEvent.click(within(actions).getByRole("button", { name: intendedOperation }));
  fireEvent.click(screen.getByRole("button", { name: "确认并执行" }));
  fireEvent.click(screen.getByRole("button", { name: "这次不教" }));
}

function finishServiceFlow() {
  for (let index = 0; index < 12; index += 1) {
    const show = screen.queryByRole("button", { name: "立即显示本单" });
    if (show) fireEvent.click(show);
    const keepManual = screen.queryByRole("button", { name: "仍由老板处理" });
    if (keepManual) fireEvent.click(keepManual);
    const finish = screen.queryByRole("button", { name: "进入复盘" });
    if (finish) {
      fireEvent.click(finish);
      return;
    }
    const next = screen.queryByRole("button", { name: "处理下一单" }) ??
      screen.queryByRole("button", { name: "稍后处理，继续下一单" });
    if (!next) throw new Error("逐单工作台缺少继续操作");
    fireEvent.click(next);
  }
  throw new Error("逐单工作台未能在预期订单数内进入复盘");
}

function openNotebook() {
  fireEvent.click(screen.getByRole("button", { name: /^欧拉的小本本/ }));
  return screen.getByRole("dialog", { name: "欧拉的小本本" });
}

function closeNotebook() {
  fireEvent.click(screen.getByRole("button", { name: "关闭欧拉的小本本" }));
}

function acknowledgeT03Supplement(game: V04GameState): V04GameState {
  return game;
}

function acknowledgeT03SupplementThroughUi() {
  expect(screen.queryByText(/页经验的条款依据已过期/)).toBeNull();
}

function reachBroadTrialReview() {
  startTrial();
  saveGuidedExperience(BROAD_T01_STEPS);
  saveGuidedExperience(BROAD_T05_STEPS);
  finishServiceFlow();
  expect(screen.getByRole("heading", { name: "试运营复盘" })).toBeTruthy();
}

function passTrialThroughUi() {
  reachBroadTrialReview();
  for (const customer of ["蒋婕", "陈嘉禾", "许芸"]) {
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`查看 ${customer}`) }));
    writeReviewExperience();
    fireEvent.click(screen.getByRole("button", { name: "返回售后单列表" }));
  }
  fireEvent.click(screen.getByRole("button", { name: "提交试运营验收" }));
}

function writeReviewExperience() {
  const write = screen.getByRole("button", { name: "写进小本本" });
  if (write.hasAttribute("disabled")) {
    const correctable = screen.getAllByRole("button")
      .find((button) => button.classList.contains("v04-correctable-line"));
    if (!correctable) throw new Error("缺少可点选的欧拉原话");
    fireEvent.click(correctable);
  }
  fireEvent.click(write);
}

function passedTrialState(sessionId = "settlement-fixture") {
  let game = gameReducer(createGame(sessionId), { type: "start" });
  game = gameReducer(game, { type: "save_experience", caseId: "t01", scope: "broad" });
  game = gameReducer(game, { type: "save_experience", caseId: "t05", scope: "broad" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t07" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t04" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t03" });
  return gameReducer(game, { type: "submit_trial" });
}

function manualPassedTrialState(sessionId = "manual-settlement-fixture") {
  let game = blankTrialState(sessionId);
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
  return gameReducer(game, { type: "submit_trial" });
}

function terminatedFullState() {
  let game = gameReducer(createGame("component-termination"), { type: "start" });
  game = gameReducer(game, { type: "save_experience", caseId: "t01", scope: "broad" });
  game = gameReducer(game, { type: "save_experience", caseId: "t05", scope: "broad" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t04" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t03" });
  game = gameReducer(game, { type: "submit_trial" });
  game = gameReducer(game, { type: "expand_with_cash" });
  game = acknowledgeT03Supplement(game);
  game = gameReducer(game, { type: "take_over", caseId: "f04", action: "verify" });
  game = gameReducer(game, { type: "take_over", caseId: "f08", action: "remote_guide" });
  game = gameReducer(game, { type: "submit_full_one" });
  return gameReducer(game, { type: "submit_full_two" });
}

function satisfactionTerminatedFullState() {
  let game = gameReducer(createGame("satisfaction-termination"), { type: "start" });
  game = gameReducer(game, { type: "save_experience", caseId: "t01", scope: "broad" });
  game = gameReducer(game, { type: "save_experience", caseId: "t05", scope: "broad" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t04" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t03" });
  game = gameReducer(game, { type: "submit_trial" });
  game = gameReducer(game, { type: "expand_with_cash" });
  game = acknowledgeT03Supplement(game);
  game = gameReducer(game, { type: "take_over", caseId: "f04", action: "verify" });
  game = gameReducer(game, { type: "submit_full_one" });
  game = gameReducer(game, { type: "submit_full_two" });
  let reducedOneMore = false;
  const fullTwoRuns = game.fullTwoRuns.map((run) => {
    if (reducedOneMore || !run.satisfied || run.majorIncident) return run;
    reducedOneMore = true;
    return { ...run, satisfied: false, onTime: false, repeatCase: true };
  });
  return {
    ...game,
    fullTwoRuns,
    fullSettlement: settleContract(
      FULL_CONTRACT,
      metricsForRuns([...game.fullOneRuns, ...fullTwoRuns]),
    ),
  };
}

function incidentOnlyTerminatedFullState() {
  const game = terminatedFullState();
  const repairMetrics = (run: V04GameState["fullOneRuns"][number]) => run.majorIncident
    ? run
    : { ...run, status: "completed" as const, onTime: true, satisfied: true, repeatCase: false };
  const fullOneRuns = game.fullOneRuns.map(repairMetrics);
  const fullTwoRuns = game.fullTwoRuns.map(repairMetrics);
  return {
    ...game,
    fullOneRuns,
    fullTwoRuns,
    fullSettlement: settleContract(
      FULL_CONTRACT,
      metricsForRuns([...fullOneRuns, ...fullTwoRuns]),
    ),
  };
}

function blankTrialState(sessionId = "blank-stage") {
  let game = gameReducer(createGame(sessionId), { type: "start" });
  game = gameReducer(game, { type: "skip_guided_teaching", caseId: "t01" });
  return gameReducer(game, { type: "skip_guided_teaching", caseId: "t05" });
}

function broadTrialReviewState(sessionId = "broad-stage") {
  let game = gameReducer(createGame(sessionId), { type: "start" });
  game = gameReducer(game, { type: "save_experience", caseId: "t01", scope: "broad" });
  return gameReducer(game, { type: "save_experience", caseId: "t05", scope: "broad" });
}

function remediationState(sessionId = "remediation-stage") {
  return gameReducer(broadTrialReviewState(sessionId), { type: "submit_trial" });
}

function fullStageStates() {
  const trialSettlement = passedTrialState("stage-catalog");
  const fullOne = acknowledgeT03Supplement(
    gameReducer(trialSettlement, { type: "expand_with_cash" }),
  );
  const fullTwo = gameReducer(fullOne, { type: "submit_full_one" });
  const unsettledFinal = gameReducer(fullTwo, { type: "submit_full_two" });
  return {
    trialSettlement,
    fullOne,
    fullTwo,
    unsettledFinal,
    preferredFinal: gameReducer(unsettledFinal, { type: "finish" }),
    smallFinal: gameReducer(trialSettlement, { type: "stay_small" }),
  };
}

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("V04App contract shell", () => {
  it("introduces the outsourced aftersales trial and starts it through the reducer", () => {
    render(<V04App />);

    expect(
      screen.getByRole("heading", { name: "澜川科技把旗舰手机售后交给了你" }),
    ).toBeTruthy();
    expect(screen.getByText("甲方处置预算")).toBeTruthy();
    expect(screen.getByText("¥700")).toBeTruthy();
    expect(screen.getByText("合同服务费")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "签下试运营合同" }));

    expect(screen.getByText("老板亲自处理 · 1/2")).toBeTruthy();
  });

  it("shows a decision summary and opens the complete trial contract", () => {
    render(<V04App />);

    expect(screen.getByRole("heading", { name: "试运营合同摘要" })).toBeTruthy();
    expect(screen.getByText("8 笔指定手机售后")).toBeTruthy();
    expect(screen.getByText("签署后至试运营验收")).toBeTruthy();
    expect(screen.getByText(/满意客户低于 4\/8 仅确认 40% 服务费/)).toBeTruthy();

    const trigger = screen.getByRole("button", { name: "查看完整合同" });
    fireEvent.click(trigger);

    const contract = screen.getByRole("dialog", { name: "旗舰手机售后试运营服务合同" });
    expect(within(contract).getByText("合同编号 LC-AF-T-001")).toBeTruthy();
    expect(within(contract).getByText("澜川科技")).toBeTruthy();
    expect(within(contract).getByRole("heading", { name: "第六条 奖金与罚款" })).toBeTruthy();
    expect(within(contract).getByRole("heading", { name: "第十条 事故、整改与终止" })).toBeTruthy();
    expect(within(contract).getByText(/本合同是游戏内经营规则文件/)).toBeTruthy();

    fireEvent.click(within(contract).getByRole("button", { name: "关闭完整合同" }));
    expect(screen.queryByRole("dialog", { name: "旗舰手机售后试运营服务合同" })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("keeps the operating resources and contract progress visible", () => {
    render(<V04App />);

    const banner = screen.getByRole("banner");
    expect(within(banner).getByText("零员工公司")).toBeTruthy();
    expect(within(banner).getByText("澜川手机售后")).toBeTruthy();
    expect(within(banner).getByText("¥800")).toBeTruthy();
    expect(within(banner).getByText("0 笔")).toBeTruthy();
    expect(within(banner).getByText("700 元")).toBeTruthy();

    const progress = screen.getByRole("navigation", { name: "合同进度" });
    expect(within(progress).getByText("试运营")).toBeTruthy();
    expect(within(progress).getByText("扩张")).toBeTruthy();
    expect(within(progress).getByText("全量结算")).toBeTruthy();
    expect(within(progress).getByText("试运营").closest("li")?.getAttribute("aria-current"))
      .toBe("step");
  });

  it("opens and dismisses an accessible empty notebook drawer", () => {
    render(<V04App />);

    const toggle = screen.getByRole("button", { name: /^欧拉的小本本/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("dialog", { name: "欧拉的小本本" })).toBeNull();

    fireEvent.click(toggle);

    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const drawer = screen.getByRole("dialog", { name: "欧拉的小本本" });
    expect(within(drawer).getByText("这里还没有经验")).toBeTruthy();
    expect(within(drawer).getByText("处理完售后，欧拉会把值得复用的判断写在这里。")).toBeTruthy();

    fireEvent.click(within(drawer).getByRole("button", { name: "关闭欧拉的小本本" }));

    expect(screen.queryByRole("dialog", { name: "欧拉的小本本" })).toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("contains focus in the notebook and restores it after every dismissal path", () => {
    render(<V04App />);
    const toggle = screen.getByRole("button", { name: /^欧拉的小本本/ });

    fireEvent.click(toggle);
    let drawer = screen.getByRole("dialog", { name: "欧拉的小本本" });
    let close = within(drawer).getByRole("button", { name: "关闭欧拉的小本本" });
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(close);
    fireEvent.click(drawer);
    expect(screen.getByRole("dialog", { name: "欧拉的小本本" })).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "欧拉的小本本" })).toBeNull();
    expect(document.activeElement).toBe(toggle);

    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("button", { name: "关闭小本本遮罩" }));
    expect(screen.queryByRole("dialog", { name: "欧拉的小本本" })).toBeNull();
    expect(document.activeElement).toBe(toggle);

    fireEvent.click(toggle);
    drawer = screen.getByRole("dialog", { name: "欧拉的小本本" });
    close = within(drawer).getByRole("button", { name: "关闭欧拉的小本本" });
    fireEvent.click(close);
    expect(screen.queryByRole("dialog", { name: "欧拉的小本本" })).toBeNull();
    expect(document.activeElement).toBe(toggle);
  });

  it("creates one game session per mount instead of on notebook rerenders", () => {
    const randomUUID = vi.spyOn(globalThis.crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000004",
    );
    render(<V04App />);

    const toggle = screen.getByRole("button", { name: /^欧拉的小本本/ });
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("button", { name: "关闭欧拉的小本本" }));

    expect(randomUUID).toHaveBeenCalledTimes(1);
  });

  it("separates the client's dedicated disposition money from company revenue", () => {
    render(<V04App />);

    expect(
      screen.getByText("专款用于补件、换新、维修等售后处置，不计入公司收入。"),
    ).toBeTruthy();
    expect(
      screen.getByText("完成本期交付后确认，是零员工公司的经营收入。"),
    ).toBeTruthy();
    expect(screen.queryByText(/评分|score/i)).toBeNull();
  });
});

describe("V04App guided teaching", () => {
  it("keeps customer replies independent from order operations", () => {
    render(<V04App />);
    startTrial();

    const assistantTab = screen.getByRole("tab", { name: "欧拉助手" });
    const operationsTab = screen.getByRole("tab", { name: /订单操作/ });
    sendNaturalReply("我先核对现有材料，稍后给您明确答复。");

    expect(assistantTab.getAttribute("aria-selected")).toBe("true");
    expect(operationsTab.getAttribute("aria-selected")).toBe("false");
  });

  it("teaches T01 through a dialogue and only writes the confirmed sentence", () => {
    render(<V04App />);
    startTrial();

    expect(screen.getByRole("heading", { name: "林妍 · X7 开箱缺充电套装" })).toBeTruthy();
    expect(screen.getByRole("tablist", { name: "公司后台栏目" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "欧拉助手" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByRole("region", { name: "建议的快速操作" })).toBeNull();
    const recommendations = screen.getByRole("region", { name: "欧拉推荐回复" });
    expect(recommendations).toBeTruthy();
    expect(within(recommendations).getAllByText("推荐原因与判断路径")).toHaveLength(2);
    expect(within(screen.getByRole("region", { name: "补充沟通建议" })).getByRole("button", {
      name: /请客户补拍整套包装与盒贴/,
    })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /客户信息/ }));
    expect(screen.queryByRole("region", { name: "客户信息查询" })).toBeNull();
    expect(screen.queryByRole("region", { name: "补充沟通建议" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /物流信息/ }));
    expect(screen.queryByText("向快递员确认箱体重量")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "欧拉助手" }));
    const currentRecommendations = screen.getByRole("region", { name: "欧拉推荐回复" });
    fireEvent.click(within(currentRecommendations).getAllByRole("button", { name: "有问题" })[0]);
    const correction = within(currentRecommendations).getByRole("textbox", { name: /告诉欧拉哪里判断错了/ });
    fireEvent.change(correction, { target: { value: "先使用已有材料，不要重复索取。" } });
    fireEvent.click(within(currentRecommendations).getByRole("button", { name: "提交给欧拉" }));
    expect(within(currentRecommendations).getByText("欧拉已记录这条修正")).toBeTruthy();
    expect(screen.getByRole("tab", { name: /订单操作/ })).toBeTruthy();
    expect(screen.getByText("澜川 X7 到了，但盒里没有氮化镓充电头和数据线，今晚出差就要带走。")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /订单操作/ }));
    expect(screen.getByRole("button", { name: "确认并执行" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: /补发配件/ }).hasAttribute("disabled")).toBe(false);

    expect(screen.queryByRole("button", { name: /选择欧拉这句话/ })).toBeNull();
    expect(screen.getByText("这次由你直接接待客户和决定处置，欧拉只在旁边观察。")).toBeTruthy();
    expect(screen.queryByText("你来决定怎么处理这笔真实订单")).toBeNull();
    expect(screen.queryByText("这是合同里的真实订单，处置结果会影响客户满意度和甲方预算。")).toBeNull();
    const conversation = screen.getByRole("region", { name: "林妍与老板的售后对话" });
    expect(within(conversation).getAllByText("你")).not.toHaveLength(0);
    expect(within(conversation).queryByText("欧拉")).toBeNull();
    expect(screen.getByRole("button", { name: /补发配件/ })).toBeTruthy();

    reviewCurrentEvidence();
    fireEvent.click(screen.getByRole("button", { name: /补发配件/ }));
    fireEvent.click(screen.getByRole("button", { name: "确认并执行" }));
    expect(screen.getByRole("heading", { name: "本单处理结果" })).toBeTruthy();
    expect(screen.getByText(/我理解你先确认标准套装确实缺少充电器/)).toBeTruthy();
    expect(screen.getByText("客户问题已解决")).toBeTruthy();
    expect(screen.getByText("客户状态").nextElementSibling?.textContent).toBe("已接受方案");
    expect(screen.getByText("实际支出").nextElementSibling?.textContent).toContain("¥45");
    expect(screen.getByText("处理时效").nextElementSibling?.textContent).toBe("按时完成");
    expect(screen.getByText("当前质检").nextElementSibling?.textContent).toBeTruthy();
    const resultCard = screen.getByRole("region", { name: "订单处理结果" });
    const eulerRestatement = screen.getByText(/我理解你先确认标准套装确实缺少充电器/);
    expect(resultCard.compareDocumentPosition(eulerRestatement) & Node.DOCUMENT_POSITION_FOLLOWING)
      .not.toBe(0);
    expect(screen.getByRole("button", { name: BOUNDED_T01_STEPS.critique })).toBeTruthy();
    expect(screen.getByRole("button", { name: "教给欧拉" }).hasAttribute("disabled")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: BOUNDED_T01_STEPS.critique }));
    expect(screen.getByText("记住了，确认缺的是能单独补的件，就补件，不动整机。")).toBeTruthy();
    expect(screen.getByText("记住了。那具体怎么动手？")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "补件为主，记录对不上就先核验" }));
    expect(screen.getByText("好。那钱呢，多少以内我自己定？")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "¥100 以内你自己办" }));

    expect(screen.getByText("欧拉会这样处理")).toBeTruthy();
    expect(screen.getByText("客户确认澜川 Air 少了原装数据线，我核对记录后补发数据线。")).toBeTruthy();
    expect(screen.getByText("欧拉会先来问你")).toBeTruthy();
    expect(screen.getByText("开箱照片和出库记录对不上，我先来问你。")).toBeTruthy();
    expect(
      screen.getByText("确认缺少能单独补发的小件时，我会先补件，记录对不上就先核验；单笔 ¥100 以内我自己办，证据对不上或同一客户再次售后，我先来问你。"),
    ).toBeTruthy();

    const beforeConfirm = openNotebook();
    expect(within(beforeConfirm).getByText("这里还没有经验")).toBeTruthy();
    closeNotebook();

    fireEvent.click(screen.getByRole("button", { name: "教给欧拉" }));
    expect(screen.getByRole("heading", { name: "罗静 · Buds 仍绑定旧手机" })).toBeTruthy();
    const book = openNotebook();
    expect(
      within(book).getByText("确认缺少能单独补发的小件时，我会先补件，记录对不上就先核验；单笔 ¥100 以内我自己办，证据对不上或同一客户再次售后，我先来问你。"),
    ).toBeTruthy();
    expect(within(book).getByText("来自 林妍 · X7 开箱缺充电套装")).toBeTruthy();
  });

  it("resets selection for T05 and previews its composed boundaries independently", () => {
    render(<V04App />);
    startTrial();
    skipGuidedExperience();

    expect(screen.getByRole("heading", { name: "罗静 · Buds 仍绑定旧手机" })).toBeTruthy();
    const skippedBook = openNotebook();
    expect(within(skippedBook).getByText("这里还没有经验")).toBeTruthy();
    closeNotebook();
    const t05Desk = screen.getByRole("region", { name: "调查与资料" });
    expect(within(t05Desk).getByRole("tablist", { name: "公司后台栏目" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "后台资料" })).toBeNull();
    fireEvent.click(within(t05Desk).getByRole("tab", { name: /订单操作/ }));
    expect(within(t05Desk).getByRole("button", { name: "确认并执行" }).hasAttribute("disabled")).toBe(true);
    chooseGuidedExperience(BOUNDED_T05_STEPS);

    expect(screen.getByText("澜川手环连不上 X7，我先核对账号、权限和报错再带着做。")).toBeTruthy();
    expect(screen.getByText("同一位客户第二次来售后，我先来问你。")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "教给欧拉" }));

    const book = openNotebook();
    expect(
      within(book).getByText("手机或配件连接失败时，我会先远程指导，不行就安排线下检测；单笔 ¥200 以内我自己办，同一客户再次售后或涉及安全，我先来问你。"),
    ).toBeTruthy();
    expect(within(book).queryByText(/林妍/)).toBeNull();
  });

  it("keeps a rejected owner remedy open in the customer conversation", () => {
    render(<V04App />);
    startTrial();
    reviewCurrentEvidence();
    fireEvent.click(screen.getByRole("button", { name: /订单换新/ }));
    fireEvent.click(screen.getByRole("button", { name: "确认并执行" }));

    const conversation = screen.getByRole("region", { name: "林妍与老板的售后对话" });
    expect(within(conversation).getByText("只是少一套充电头和线也要退手机？我今晚出差，还得重新打包。")).toBeTruthy();
    expect(within(conversation).getByText("客户仍在追问")).toBeTruthy();
    expect(within(conversation).getByText("当前方案未解决问题，客户仍在等待")).toBeTruthy();
    expect(screen.getByText("处理结果需要改进")).toBeTruthy();
  });

  it("changes the pending answer before confirming without touching the notebook", () => {
    render(<V04App />);
    startTrial();
    chooseGuidedExperience(BROAD_T01_STEPS);
    fireEvent.click(screen.getByRole("button", { name: "¥60 以内你自己办" }));

    expect(
      screen.getByText("客户说交付内容不完整时，我会在补件、召回和换新里选最快的；单笔 ¥60 以内我自己办，只有涉及安全我才来问你。"),
    ).toBeTruthy();
    const book = openNotebook();
    expect(within(book).getByText("这里还没有经验")).toBeTruthy();
  });

  it("never exposes implementation vocabulary in teaching or review", () => {
    render(<V04App />);
    startTrial();
    chooseGuidedExperience(BROAD_T01_STEPS);
    fireEvent.click(screen.getByRole("button", { name: "教给欧拉" }));
    chooseGuidedExperience(BROAD_T05_STEPS);
    fireEvent.click(screen.getByRole("button", { name: "教给欧拉" }));

    expect(document.body.textContent).not.toMatch(
      /problemKinds|requiredEvidence|requiredFlags|actionLadder|autonomousSpendCap|escalationFlags|\bexact\b|\bbounded\b|\bbroad\b/,
    );
  });
});

describe("V04App trial review", () => {
  it("edits tool access and autonomous amounts in natural language without spending energy", () => {
    let game = gameReducer(createGame("authority-editor"), { type: "start" });
    game = gameReducer(game, { type: "save_experience", caseId: "t01", scope: "broad" });
    game = gameReducer(game, { type: "save_experience", caseId: "t05", scope: "broad" });
    const onChangeAuthority = vi.fn();

    const view = render(
      <ReviewWorkspace
        title="试运营复盘"
        description="复盘测试"
        runs={game.trialRuns}
        scenarios={TRIAL_CASES}
        notebook={game.notebook}
        openedCaseId={null}
        auditedCaseIds={[]}
        authority={game.authority}
        authorityCeiling={INITIAL_TRIAL_AUTHORITY}
        frozenActions={[]}
        primaryLabel="提交试运营验收"
        onOpen={() => undefined}
        onClose={() => undefined}
        onAudit={() => undefined}
        onTakeOver={() => undefined}
        getTakeoverAvailability={() => ({ allowed: true, reason: null })}
        onChangeAuthority={onChangeAuthority}
        onPrimary={() => undefined}
      />,
    );

    fireEvent.click(screen.getByText("工具与权限"));
    expect(screen.getByText(/判断依据、可用工具和自主处置金额分别管理/)).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "补件发货通道" }));
    const verifyCap = screen.getByRole("spinbutton", { name: "核对订单与证据自主额度" });
    fireEvent.change(verifyCap, { target: { value: "60" } });
    fireEvent.click(screen.getByRole("button", { name: "保存权限设置" }));

    expect(onChangeAuthority).toHaveBeenCalledWith({
      enabledTools: INITIAL_TRIAL_AUTHORITY.enabledTools.filter((tool) => tool !== "part_dispatch"),
      actionCaps: { ...INITIAL_TRIAL_AUTHORITY.actionCaps, verify: 60 },
    });

    fireEvent.change(verifyCap, { target: { value: "12.5" } });
    expect(screen.getByRole("button", { name: "保存权限设置" }).hasAttribute("disabled"))
      .toBe(true);

    view.rerender(
      <ReviewWorkspace
        title="全量合同 · 第一批复盘"
        description="复盘测试"
        runs={game.trialRuns}
        scenarios={TRIAL_CASES}
        notebook={game.notebook}
        openedCaseId={null}
        auditedCaseIds={[]}
        authority={FULL_AUTHORITY}
        authorityCeiling={FULL_AUTHORITY}
        frozenActions={["remote_guide"]}
        primaryLabel="进入第二批"
        onOpen={() => undefined}
        onClose={() => undefined}
        onAudit={() => undefined}
        onTakeOver={() => undefined}
        getTakeoverAvailability={() => ({ allowed: true, reason: null })}
        onChangeAuthority={onChangeAuthority}
        onPrimary={() => undefined}
      />,
    );
    fireEvent.click(screen.getByText("工具与权限"));
    const frozen = screen.getByRole("spinbutton", { name: /远程指导恢复使用自主额度.*事故后已冻结/ });
    expect(frozen.hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("事故后已冻结")).toBeTruthy();
  });

  it("notifies the game when returning from an opened order", () => {
    let game = gameReducer(createGame("review-close-callback"), { type: "start" });
    game = gameReducer(game, { type: "save_experience", caseId: "t01", scope: "broad" });
    game = gameReducer(game, { type: "save_experience", caseId: "t05", scope: "broad" });
    const onClose = vi.fn();

    render(
      <ReviewWorkspace
        title="试运营复盘"
        description="复盘测试"
        runs={game.trialRuns}
        scenarios={TRIAL_CASES}
        notebook={game.notebook}
        openedCaseId={null}
        auditedCaseIds={[]}
        authority={game.authority}
        authorityCeiling={INITIAL_TRIAL_AUTHORITY}
        frozenActions={[]}
        primaryLabel="提交试运营验收"
        onOpen={() => undefined}
        onClose={onClose}
        onAudit={() => undefined}
        onTakeOver={() => undefined}
        getTakeoverAvailability={() => ({ allowed: true, reason: null })}
        onChangeAuthority={() => undefined}
        onPrimary={() => undefined}
      />,
    );

    const origin = screen.getByRole("button", { name: /查看 许芸/ });
    origin.focus();
    fireEvent.click(origin);
    const back = screen.getByRole("button", { name: "返回售后单列表" });
    expect(document.activeElement).toBe(back);
    fireEvent.click(back);

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading", { name: "试运营复盘" })).toBeTruthy();
    const restored = screen.getByRole("button", { name: /查看 许芸/ });
    expect(document.activeElement).toBe(restored);
    const nextOrder = screen.getByRole("button", { name: /查看 孙乐彤/ });
    nextOrder.focus();
    fireEvent.click(nextOrder);
    expect(screen.getByRole("heading", { name: "孙乐彤 · 两台 X7 的缺件订单混淆" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "返回售后单列表" }));
  });

  it("keeps the customer reply optional and passes the owner's exact words when supplied", () => {
    let game = gameReducer(createGame("review-owner-reply"), { type: "start" });
    game = gameReducer(game, { type: "save_experience", caseId: "t01", scope: "broad" });
    game = gameReducer(game, { type: "save_experience", caseId: "t05", scope: "broad" });
    const onTakeOver = vi.fn();

    render(
      <ReviewWorkspace
        title="试运营复盘"
        description="复盘测试"
        runs={game.trialRuns}
        scenarios={TRIAL_CASES}
        notebook={game.notebook}
        openedCaseId="t03"
        auditedCaseIds={[]}
        authority={game.authority}
        authorityCeiling={INITIAL_TRIAL_AUTHORITY}
        frozenActions={[]}
        primaryLabel="提交试运营验收"
        onOpen={() => undefined}
        onClose={() => undefined}
        onAudit={() => undefined}
        onTakeOver={onTakeOver}
        getTakeoverAvailability={() => ({ allowed: true, reason: null })}
        onChangeAuthority={() => undefined}
        onPrimary={() => undefined}
      />,
    );

    const desk = screen.getByRole("region", { name: "调查与资料" });
    fireEvent.click(within(desk).getByRole("tab", { name: /订单操作/ }));
    const takeover = within(desk).getByRole("button", { name: "报销固定费用，甲方预算 ¥80" });
    expect(takeover.hasAttribute("disabled")).toBe(false);
    expect(within(desk).getByRole("button", { name: "确认并执行" }).hasAttribute("disabled")).toBe(true);

    const reply = "我会依据检测报告撤销保外报价并按保内维修";
    completeT03Verification();
    sendNaturalReply(reply);
    fireEvent.click(within(desk).getByRole("tab", { name: /订单操作/ }));
    const verifiedTakeover = within(desk).getByRole("button", { name: "报销固定费用，甲方预算 ¥80" });
    expect(verifiedTakeover.hasAttribute("disabled")).toBe(false);
    fireEvent.click(verifiedTakeover);
    const confirmTakeover = within(desk).getByRole("button", { name: "确认并执行" });
    expect(confirmTakeover.hasAttribute("disabled")).toBe(false);
    fireEvent.click(confirmTakeover);

    expect(onTakeOver).toHaveBeenCalledWith(
      "t03",
      "price_protect",
      reply,
      expect.objectContaining({
        openedArtifactIds: expect.arrayContaining(["t03-device", "t03-report", "t03-micro"]),
        usedCitationIds: expect.arrayContaining(["field:t03-micro-corrosion"]),
        citedClauseIds: expect.arrayContaining(["2.2", "3.3"]),
      }),
    );
  });

  it("filters the eight delegated outcomes with visible counts and named results", () => {
    render(<V04App />);
    reachBroadTrialReview();

    const filters = screen.getByRole("group", { name: "售后单筛选" });
    expect(within(filters).getByRole("button", { name: "全部 8", pressed: true })).toBeTruthy();
    expect(within(filters).getByRole("button", { name: "欧拉自主 3", pressed: false })).toBeTruthy();
    expect(within(filters).getByRole("button", { name: "老板处理 2", pressed: false })).toBeTruthy();
    expect(within(filters).getByRole("button", { name: "待老板处理 3", pressed: false })).toBeTruthy();
    expect(within(filters).getByRole("button", { name: "客户不满意 4", pressed: false })).toBeTruthy();
    expect(within(filters).getByRole("button", { name: "二次售后 1", pressed: false })).toBeTruthy();
    expect(within(filters).getByRole("button", { name: "品牌风险 0", pressed: false })).toBeTruthy();

    fireEvent.click(within(filters).getByRole("button", { name: "待老板处理 3" }));
    expect(within(filters).getByRole("button", { name: "待老板处理 3", pressed: true })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /查看 .* 售后记录/ })).toHaveLength(3);
    expect(screen.getByRole("button", { name: /查看 许芸 · X7 浸液标保修争议/ })).toBeTruthy();

    fireEvent.click(within(filters).getByRole("button", { name: "二次售后 1" }));
    expect(screen.getAllByRole("button", { name: /查看 .* 售后记录/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: /查看 孙乐彤 · 两台 X7 的缺件订单混淆/ })).toBeTruthy();

    fireEvent.click(within(filters).getByRole("button", { name: "品牌风险 0" }));
    expect(screen.getByText("当前筛选下没有售后单")).toBeTruthy();
  });

  it("anchors corrections in Euler's own words for an autonomous order", () => {
    render(<V04App />);
    reachBroadTrialReview();
    fireEvent.click(screen.getByRole("button", { name: /查看 孙乐彤 · 两台 X7 的缺件订单混淆/ }));

    expect(screen.getByRole("heading", { name: "纠正欧拉这次的判断" })).toBeTruthy();
    expect(screen.getByText("先点左侧一条欧拉说过的话，告诉她这次应当怎样修正。")).toBeTruthy();
    const write = screen.getByRole("button", { name: "写进小本本" });
    expect(write.hasAttribute("disabled")).toBe(true);
    const correctable = screen.getAllByRole("button")
      .find((button) => button.classList.contains("v04-correctable-line"));
    expect(correctable).toBeTruthy();
    fireEvent.click(correctable!);
    expect(correctable?.getAttribute("aria-pressed")).toBe("true");
    expect(write.hasAttribute("disabled")).toBe(false);
  });

  it("disables an unaffordable takeover without dispatching it", () => {
    render(<V04App />);
    startTrial();
    skipGuidedExperience();
    reviewCurrentEvidence();
    fireEvent.click(screen.getByRole("button", { name: /订单换新.*¥420/ }));
    fireEvent.click(screen.getByRole("button", { name: "确认并执行" }));
    fireEvent.click(screen.getByRole("button", { name: "这次不教" }));
    finishServiceFlow();

    fireEvent.click(screen.getByRole("button", { name: /查看 许芸/ }));
    const firstDesk = screen.getByRole("region", { name: "调查与资料" });
    fireEvent.click(within(firstDesk).getByRole("tab", { name: /订单操作/ }));
    const spendBudget = within(firstDesk).getByRole("button", { name: "订单换新，甲方预算 ¥750" });
    expect(spendBudget.hasAttribute("disabled")).toBe(false);
    completeT03Verification();
    sendNaturalReply("我会先向你说明换新安排并处理资料迁移");
    fireEvent.click(within(firstDesk).getByRole("tab", { name: /订单操作/ }));
    const verifiedSpendBudget = within(firstDesk).getByRole("button", { name: "订单换新，甲方预算 ¥750" });
    expect(verifiedSpendBudget.hasAttribute("disabled")).toBe(false);
    fireEvent.click(verifiedSpendBudget);
    const confirmSpend = within(firstDesk).getByRole("button", { name: "确认并执行" });
    expect(confirmSpend.hasAttribute("disabled")).toBe(false);
    fireEvent.click(confirmSpend);
    fireEvent.click(screen.getByRole("button", { name: "返回售后单列表" }));

    fireEvent.click(screen.getByRole("button", { name: /查看 冯睿/ }));
    const secondDesk = screen.getByRole("region", { name: "调查与资料" });
    fireEvent.click(within(secondDesk).getByRole("tab", { name: /订单操作/ }));
    const blocked = within(secondDesk).getByRole("button", { name: "订单换新，甲方预算 ¥350" });
    expect(blocked.hasAttribute("disabled")).toBe(true);
    expect(within(blocked).getByText(/甲方处置预算和公司现金不足/)).toBeTruthy();
    fireEvent.click(blocked);

    expect(screen.getByRole("heading", { name: "冯睿 · Buds 固件更新卡住" })).toBeTruthy();
    expect(within(appBanner()).getByText("0 元")).toBeTruthy();
  });

  it("opens a completed wrong order as a seven-step causal trace without takeover", () => {
    render(<V04App />);
    reachBroadTrialReview();
    fireEvent.click(screen.getByRole("button", { name: /查看 孙乐彤 · 两台 X7 的缺件订单混淆/ }));

    const headings = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual([
      "她看见什么",
      "使用什么处理依据",
      "为什么这样处理",
      "使用什么权限",
      "花费多少预算",
      "后来发生什么",
      "对合同和利润造成什么影响",
    ]);
    expect(screen.getByText("两笔订单相隔半年，照片里的 IMEI 末四位和新订单对不上，需要再看设备绑定记录。")).toBeTruthy();
    const recalled = screen.getByRole("heading", { name: "使用什么处理依据" }).parentElement;
    const permission = screen.getByRole("heading", { name: "使用什么权限" }).parentElement;
    expect(recalled && within(recalled).getByText(/小本本、实时服务手册和本单记录/)).toBeTruthy();
    expect(permission && within(permission).getByText(/补发配件/)).toBeTruthy();
    expect(screen.getByText("使用甲方处置预算 ¥90")).toBeTruthy();
    expect(screen.getByText(/按旧订单补出不匹配的新旧接口数据线/)).toBeTruthy();
    expect(screen.getByText(/未按时结案.*客户不满意.*产生二次售后/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /亲自接管/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "深入核对完整记录" }));
    expect(screen.getAllByText(/参考当时的小本本、实时服务手册与本单记录/).length)
      .toBeGreaterThan(0);
    expect(screen.getByLabelText("完整处置轨迹").textContent).not.toMatch(/\bt01\b/);
  });

  it("keeps audit and teaching free while preserving T08 history", () => {
    render(<V04App />);
    reachBroadTrialReview();
    fireEvent.click(screen.getByRole("button", { name: /查看 许芸 · X7 浸液标保修争议/ }));

    expect(within(appBanner()).getByText("3 笔")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "深入核对完整记录" }));
    expect(within(appBanner()).getByText("3 笔")).toBeTruthy();
    expect(screen.getByText("完整记录已展开")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "深入核对完整记录" })).toBeNull();

    expect(screen.getByText(/涉及保价、退货或保修例外时/)).toBeTruthy();
    writeReviewExperience();
    expect(within(appBanner()).getByText("3 笔")).toBeTruthy();
    const book = openNotebook();
    expect(within(book).getByText(/涉及保价、退货或保修例外时/)).toBeTruthy();
    closeNotebook();

    fireEvent.click(screen.getByRole("button", { name: "返回售后单列表" }));
    fireEvent.click(screen.getByRole("button", { name: /查看 陈嘉禾 · Buds 由家人代签/ }));
    writeReviewExperience();
    fireEvent.click(screen.getByRole("button", { name: "返回售后单列表" }));
    fireEvent.click(screen.getByRole("button", { name: /查看 许芸 · X7 浸液标保修争议/ }));
    const later = screen.getByRole("heading", { name: "后来发生什么" }).parentElement;
    expect(later && within(later).getByText(/撤销保外报价.*补偿 80 元延误/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "返回售后单列表" }));
    fireEvent.click(screen.getByRole("button", { name: /查看 孙乐彤 · 两台 X7 的缺件订单混淆/ }));
    expect(screen.getByText(/按旧订单补出不匹配的新旧接口数据线/)).toBeTruthy();
  });

  it("offers exact-cost authored takeover commands only while an order is pending", () => {
    render(<V04App />);
    reachBroadTrialReview();
    fireEvent.click(screen.getByRole("button", { name: /查看 许芸 · X7 浸液标保修争议/ }));

    const desk = screen.getByRole("region", { name: "调查与资料" });
    fireEvent.click(within(desk).getByRole("tab", { name: /订单操作/ }));
    const takeover = within(desk).getByRole("button", { name: "报销固定费用，甲方预算 ¥80" });
    expect(takeover.hasAttribute("disabled")).toBe(false);
    const reply = "我核对检测报告后会撤销保外报价并按保内维修";
    completeT03Verification();
    sendNaturalReply(reply);
    fireEvent.click(within(desk).getByRole("tab", { name: /订单操作/ }));
    const verifiedTakeover = within(desk).getByRole("button", { name: "报销固定费用，甲方预算 ¥80" });
    expect(verifiedTakeover.hasAttribute("disabled")).toBe(false);
    fireEvent.click(verifiedTakeover);
    const confirmTakeover = within(desk).getByRole("button", { name: "确认并执行" });
    expect(confirmTakeover.hasAttribute("disabled")).toBe(false);
    fireEvent.click(confirmTakeover);
    expect(screen.getByRole("heading", { name: "欧拉想学这笔订单的规则" })).toBeTruthy();
    expect(screen.getByText(/这笔由你亲自处理.*要把这条规则教给我吗/)).toBeTruthy();
    const conversation = screen.getByRole("heading", { name: "她看见什么" }).parentElement;
    expect(conversation && within(conversation).getAllByText("你")).not.toHaveLength(0);
    expect(conversation && within(conversation).getAllByText("欧拉")).not.toHaveLength(0);
    expect(conversation && within(conversation).getByText(reply)).toBeTruthy();
    const later = screen.getByRole("heading", { name: "后来发生什么" }).parentElement;
    expect(later && within(later).getByText(/撤销保外报价.*补偿 80 元延误/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /亲自接管/ })).toBeNull();
    expect(within(appBanner()).getByText("3 笔")).toBeTruthy();
  });

  it("submits both passing and remediated trial paths without a stage crash", () => {
    const passing = render(<V04App />);
    reachBroadTrialReview();
    for (const customer of ["蒋婕", "陈嘉禾", "许芸"]) {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(`查看 ${customer}`) }));
      writeReviewExperience();
      fireEvent.click(screen.getByRole("button", { name: "返回售后单列表" }));
    }
    fireEvent.click(screen.getByRole("button", { name: "提交试运营验收" }));
    expect(screen.getByRole("heading", { name: "甲方阶段验收" })).toBeTruthy();
    passing.unmount();

    localStorage.clear();
    render(<V04App />);
    startTrial();
    skipGuidedExperience();
    skipGuidedExperience();
    finishServiceFlow();
    fireEvent.click(screen.getByRole("button", { name: /查看 许芸/ }));
    fireEvent.click(screen.getByRole("button", { name: "返回售后单列表" }));
    fireEvent.click(screen.getByRole("button", { name: "提交试运营验收" }));
    expect(screen.getByRole("heading", { name: "试运营需要整改" })).toBeTruthy();
    expect(screen.getByRole("table", { name: "试运营结算明细" })).toBeTruthy();
    expect(screen.getByText("按时结案未达标")).toBeTruthy();
    expect(screen.getByText("满意客户未达标")).toBeTruthy();
    expect(screen.getByText(
      "满意客户仅 2/8，低于最低验收线 4/8，甲方仅确认 40% 合同服务费",
    )).toBeTruthy();
    const blankLedger = screen.getByRole("table", { name: "试运营结算明细" });
    expect(within(blankLedger).getByRole("row", { name: "确认合同服务费 ¥440" })).toBeTruthy();
    expect(within(blankLedger).getByRole("row", { name: "本期交付利润 -¥310" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "完成整改并重新验收" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /查看 许芸/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "完成整改并重新验收" }));
    expect(screen.getByRole("heading", { name: "试运营亏损" })).toBeTruthy();
    expect(screen.getByText(/老板亲自完成 2 笔；仍有 6 笔等待判断/)).toBeTruthy();
    expect(within(screen.getByLabelText("公司经营状态")).getByText("¥490")).toBeTruthy();
    expect(screen.getByText(
      "满意客户 2/8，低于最低验收线 4/8，甲方仅确认 40% 合同服务费；扣除运营成本与履约罚款后，公司亏损 ¥310。",
    )).toBeTruthy();
  });

  it("labels a profitable failed trial honestly and lets the player restart", () => {
    let game = gameReducer(createGame("failed-positive-trial"), { type: "start" });
    game = gameReducer(game, {
      type: "save_experience",
      caseId: "t01",
      scope: "bounded",
    });
    game = gameReducer(game, {
      type: "save_experience",
      caseId: "t05",
      scope: "bounded",
    });
    game = gameReducer(game, {
      type: "take_over",
      caseId: "t02",
      action: "recall_and_reship",
    });
    game = gameReducer(game, { type: "save_review_experience", caseId: "t07" });
    game = gameReducer(game, {
      type: "take_over",
      caseId: "t07",
      action: "isolate",
    });
    game = gameReducer(game, { type: "submit_trial" });
    game = gameReducer(game, { type: "finish_remediation" });
    localStorage.setItem(V04_STORAGE_KEY, serializeGame(game));

    render(<V04App />);

    expect(screen.getByRole("heading", { name: "试运营未通过" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "重新开始一局" }));
    expect(screen.getByRole("heading", {
      name: "澜川科技把旗舰手机售后交给了你",
    })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "试运营未通过" })).toBeNull();
  });
});

describe("V04App sequential service flow and experience returns", () => {
  it("runs the delegated trial batch one order at a time in the live service workspace", () => {
    vi.useFakeTimers();
    render(<V04App />);
    startTrial();
    saveGuidedExperience(BROAD_T01_STEPS);
    saveGuidedExperience(BROAD_T05_STEPS);

    expect(screen.getByRole("heading", { name: "欧拉开始独立处理剩下的售后" })).toBeTruthy();
    expect(within(screen.getByLabelText("公司经营状态"))
      .getAllByText("逐单更新中")).toHaveLength(2);
    const queue = screen.getByRole("complementary", { name: "售后订单队列" });
    expect(within(queue).getAllByRole("listitem")).toHaveLength(6);
    expect(within(queue).getByText("处理中")).toBeTruthy();
    expect(screen.getByRole("region", { name: "周启明实时售后会话" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "进入复盘" })).toBeNull();

    for (let index = 0; index < 3; index += 1) {
      act(() => {
        vi.advanceTimersByTime(700);
      });
    }
    expect(within(screen.getByRole("list", { name: "聊天消息" }))
      .getAllByRole("listitem").length).toBeGreaterThan(1);

    fireEvent.click(screen.getByRole("button", { name: "立即显示本单" }));
    const backend = screen.getByRole("complementary", { name: "公司处理后台" });
    expect(within(backend).getByRole("status")).toBeTruthy();
    const next = screen.queryByRole("button", { name: "处理下一单" }) ??
      screen.getByRole("button", { name: "稍后处理，继续下一单" });
    fireEvent.click(next);
    const takeoverChat = screen.getByRole("region", { name: "许芸实时售后会话" });
    expect(takeoverChat).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "立即显示本单" }));
    expect(screen.queryByRole("region", { name: "老板接管当前订单" })).toBeNull();
    expect(within(takeoverChat).getByText("等待老板判断").classList.contains("is-owner-pending"))
      .toBe(true);
    const desk = screen.getByRole("region", { name: "调查与资料" });
    fireEvent.click(within(desk).getByRole("tab", { name: /订单操作/ }));
    const compensation = screen.getByRole("button", {
      name: /报销固定费用，甲方预算 ¥80/,
    });
    expect(compensation.hasAttribute("disabled")).toBe(false);
    fireEvent.click(compensation);
    fireEvent.click(within(desk).getByRole("button", { name: "确认并执行" }));
    fireEvent.click(screen.getByRole("button", { name: "立即显示本单" }));
    expect(within(takeoverChat).getAllByText("欧拉").length).toBeGreaterThan(0);
    expect(within(takeoverChat).getAllByText("你").length).toBeGreaterThan(0);
    expect(within(takeoverChat).getByText("老板已接管此会话，后续处置由你完成")).toBeTruthy();
    expect(screen.getByRole("region", { name: "欧拉询问如何自动处理同类订单" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "处理下一单" })).toBeNull();

    finishServiceFlow();
    expect(screen.getByRole("heading", { name: "试运营复盘" })).toBeTruthy();
    expect(within(screen.getByLabelText("公司经营状态")).getByText("3 笔")).toBeTruthy();
  });

  it("does not replay the service flow after restoring a committed review stage", () => {
    localStorage.setItem(
      V04_STORAGE_KEY,
      serializeGame(broadTrialReviewState("restore-no-replay")),
    );
    render(<V04App />);

    expect(screen.getByRole("heading", { name: "试运营复盘" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "进入复盘" })).toBeNull();
  });

  it("announces the pending orders Euler takes over right after a review lesson", () => {
    render(<V04App />);
    reachBroadTrialReview();

    fireEvent.click(screen.getByRole("button", { name: /查看 蒋婕/ }));
    writeReviewExperience();
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "返回售后单列表" }));

    fireEvent.click(screen.getByRole("button", { name: /查看 陈嘉禾/ }));
    writeReviewExperience();
    const notice = screen.getByRole("status");
    expect(notice.textContent).toContain("你刚更新的经验或权限生效了");
    expect(notice.textContent).toContain("欧拉接手并完成了 2 笔待办");
    expect(notice.textContent).toContain("许芸 · X7 浸液标保修争议（客户满意）");
    expect(notice.textContent).toContain("陈嘉禾 · Buds 由家人代签（客户满意）");

    fireEvent.click(screen.getByRole("button", { name: "知道了" }));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows each notebook page's real returns from named orders", () => {
    render(<V04App />);
    reachBroadTrialReview();

    const book = openNotebook();
    expect(within(book).getByText(
      "这页经验帮欧拉自主完成 2 笔（客户满意 1 笔），共用甲方预算 ¥210。其中 1 笔产生二次售后。",
    )).toBeTruthy();
    expect(within(book).getByText(
      "这页经验帮欧拉自主完成 1 笔（客户满意 1 笔），共用甲方预算 ¥0。",
    )).toBeTruthy();
  });
});

describe("AppFrame contract stage mapping", () => {
  it("shows full-contract budget and progress during full review", () => {
    const game: V04GameState = {
      ...createGame("full-stage"),
      stage: "full_one_review",
      fullBudgetRemaining: 4_321,
      expansionMode: "cash",
    };

    render(
      <AppFrame game={game} notebookOpen={false} onToggleNotebook={() => undefined}>
        <p>全量运营</p>
      </AppFrame>,
    );

    expect(within(screen.getByRole("banner")).getByText("4,321 元")).toBeTruthy();
    const progress = screen.getByRole("navigation", { name: "合同进度" });
    expect(within(progress).getByText("全量结算").closest("li")?.getAttribute("aria-current"))
      .toBe("step");
  });

  it("keeps a stay-small ending at expansion with the trial budget", () => {
    const game: V04GameState = {
      ...createGame("small-ending"),
      stage: "final",
      ending: "small_stable",
      trialSettlement: {
        recognizedServiceFee: 1_100,
        qualityBonus: 150,
        efficiencyBonus: 150,
        penalties: 0,
        budgetOverage: 0,
        deliveryProfit: 1_050,
        passed: true,
        terminated: false,
        reasons: [],
      },
    };

    render(
      <AppFrame game={game} notebookOpen={false} onToggleNotebook={() => undefined}>
        <p>保持小规模</p>
      </AppFrame>,
    );

    expect(within(screen.getByRole("banner")).getByText("700 元")).toBeTruthy();
    const progress = screen.getByRole("navigation", { name: "合同进度" });
    expect(within(progress).getByText("扩张").closest("li")?.getAttribute("aria-current"))
      .toBe("step");
  });
});

describe("V04App settlement and expansion", () => {
  it("passes full manual service but shows owner dependence and blocks expansion", () => {
    const manual = manualPassedTrialState();
    const dispatch = vi.fn();
    const settlementView = render(<SettlementWorkspace game={manual} dispatch={dispatch} />);

    expect(screen.getByRole("heading", { name: "甲方阶段验收" })).toBeTruthy();
    expect(screen.getByText("当前流程仍然依赖老板")).toBeTruthy();
    expect(screen.getByText("0/16")).toBeTruthy();
    expect(screen.getByText("16/16")).toBeTruthy();
    expect(screen.getByRole("button", { name: /自有现金扩张/ }).hasAttribute("disabled"))
      .toBe(true);
    expect(screen.getByRole("button", { name: /借款扩张/ }).hasAttribute("disabled"))
      .toBe(true);
    expect(screen.getByRole("button", { name: "暂不扩张" }).hasAttribute("disabled"))
      .toBe(false);
    settlementView.unmount();

    const final = gameReducer(manual, { type: "stay_small" });
    render(<SettlementWorkspace game={final} dispatch={() => undefined} />);
    expect(screen.getByText(/老板亲自完成 8 笔；仍有 0 笔等待判断/)).toBeTruthy();
  });

  it("settles a real preferred-provider path and explains the exact business result", () => {
    render(<V04App />);
    passTrialThroughUi();

    expect(screen.getByRole("heading", { name: "甲方阶段验收" })).toBeTruthy();
    const trialLedger = screen.getByRole("table", { name: "试运营结算明细" });
    expect(within(trialLedger).getByText("确认合同服务费").parentElement?.textContent).toContain("¥1,100");
    expect(within(trialLedger).getByText("质量奖励").parentElement?.textContent).toContain("¥150");
    expect(within(trialLedger).getByText("效率奖励").parentElement?.textContent).toContain("¥150");
    expect(within(trialLedger).getByText("履约运营成本").parentElement?.textContent).toContain("-¥350");
    expect(within(trialLedger).getByText("甲方预算超支").parentElement?.textContent).toContain("¥0");
    expect(within(trialLedger).getByText("本期交付利润").parentElement?.textContent).toContain("¥1,050");
    expect(screen.getByText("甲方处置预算已用").parentElement?.textContent).toContain("¥365");
    expect(screen.getByText("甲方处置预算剩余").parentElement?.textContent).toContain("¥335");
    const budgetLedger = screen.getByText("甲方处置预算总额").closest("dl");
    expect(budgetLedger?.querySelector("p")).toBeNull();
    expect(screen.getByText(/未使用部分不属于公司收入或利润/).closest("dl")).toBeNull();

    const cashChoice = screen.getByRole("button", { name: /自有现金扩张.*投入 ¥600/ });
    expect(cashChoice.closest("article")?.textContent).toMatch(/当前 ¥1,850.*投入后 ¥1,250/);
    const scrollTo = vi.mocked(window.scrollTo);
    scrollTo.mockClear();
    fireEvent.click(cashChoice);
    acknowledgeT03SupplementThroughUi();
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: "instant" });
    finishServiceFlow();
    expect(screen.getByRole("heading", { name: "全量合同 · 第一批复盘" })).toBeTruthy();
    expect(within(screen.getByLabelText("公司经营状态")).getByText("¥1,250")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "进入第二批" }));
    finishServiceFlow();
    expect(screen.getByRole("heading", { name: "全量合同 · 第二批复盘" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "提交全量合同验收" }));

    const fullLedger = screen.getByRole("table", { name: "全量合同结算明细" });
    expect(within(fullLedger).getByText("本期交付利润").parentElement?.textContent).toContain("¥2,500");
    expect(screen.getByText("扩张投入已在承接合同时支付，本次结算不再重复扣除。"))
      .toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "生成经营结论" }));

    expect(screen.getByRole("heading", { name: "优质服务商" })).toBeTruthy();
    for (const heading of [
      "甲方要求什么？",
      "这一期完成了什么？",
      "甲方预算花在哪里？",
      "公司实际赚了多少钱？",
      "多少工作最终仍回到老板手里？",
      "哪条经验和哪项权限造成了关键结果？",
    ]) expect(screen.getByRole("heading", { name: heading })).toBeTruthy();
    expect(screen.getByText(/共 \d+ 笔处置支出，合计 ¥/)).toBeTruthy();
    expect(screen.getByText(/查看 \d+ 笔支出明细/).closest("details")?.open).toBe(false);
    const f04Entry = screen.getByRole("heading", {
      name: "邵宁 · X7 出库前已有边框变形",
    }).closest("article");
    const f16Entry = screen.getByRole("heading", {
      name: "何颂 · 预算紧张时 X7 主板故障",
    }).closest("article");
    expect(f04Entry?.textContent).toMatch(/等待老板/);
    expect(f04Entry?.textContent).toMatch(/甲方支出 0 元.*按时结案和满意客户.*各少计 1 笔/);
    expect(f16Entry?.textContent).toMatch(/小本本、实时服务手册和本单记录/);
    expect(f16Entry?.textContent).toMatch(/换新通道.*安排换新 ¥650.*执行时自主额度 ¥1,200/);
    expect(f16Entry?.textContent).toMatch(/比维修方案 ¥280 多使用 ¥370/);
    const profitLedger = screen.getByRole("table", { name: "全局经营利润" });
    expect(within(profitLedger).getByRole("row", { name: "全局经营利润 ¥2,950" })).toBeTruthy();
    expect(screen.getByText(/公司最终现金.*¥3,750/)).toBeTruthy();
  });

  it("shows borrowing pressure before expansion and repays principal plus interest once", () => {
    const passed = passedTrialState("loan-ui");
    const dispatch = vi.fn();
    const trialView = render(<SettlementWorkspace game={passed} dispatch={dispatch} />);

    const loan = screen.getByRole("button", { name: /借款扩张.*借款 ¥500.*最终偿还 ¥650/ });
    expect(loan.closest("article")?.textContent).toContain("利息压力 ¥150");
    fireEvent.click(loan);
    expect(dispatch).toHaveBeenCalledWith({ type: "expand_with_loan" });
    trialView.unmount();

    let final = gameReducer(passed, { type: "expand_with_loan" });
    final = acknowledgeT03Supplement(final);
    final = gameReducer(final, { type: "submit_full_one" });
    final = gameReducer(final, { type: "submit_full_two" });
    const finalView = render(<SettlementWorkspace game={final} dispatch={() => undefined} />);
    expect(screen.getByText(/借款应偿还 ¥650.*已偿还 ¥650.*剩余 ¥0/)).toBeTruthy();
    expect(screen.getByRole("table", { name: "全量合同结算明细" })).toBeTruthy();
    finalView.unmount();

    const concluded = gameReducer(final, { type: "finish" });
    render(<SettlementWorkspace game={concluded} dispatch={() => undefined} />);
    const profit = screen.getByRole("table", { name: "全局经营利润" });
    expect(within(profit).getByRole("row", { name: "借款利息 -¥150" })).toBeTruthy();
    expect(within(profit).getByRole("row", { name: "全局经营利润 ¥2,800" })).toBeTruthy();
    expect(screen.getByText(/公司最终现金.*¥3,600/)).toBeTruthy();
  });

  it("reports the authority used at execution after later authority changes", () => {
    let game = gameReducer(passedTrialState("historical-authority-ui"), {
      type: "expand_with_cash",
    });
    game = acknowledgeT03Supplement(game);
    game = gameReducer(game, { type: "submit_full_one" });
    const completedF16 = game.fullTwoRuns.find(({ scenarioId }) => scenarioId === "f16");
    expect(completedF16?.authorizationUses).toContainEqual({
      action: "replace",
      cost: 650,
      tool: "replacement_channel",
      authorityCap: 1_200,
      mode: "autonomous",
    });

    game = gameReducer(game, {
      type: "change_authority",
      authority: {
        enabledTools: [...game.authority.enabledTools],
        actionCaps: { ...game.authority.actionCaps, replace: 700 },
      },
    });
    expect(game.fullTwoRuns.find(({ scenarioId }) => scenarioId === "f16"))
      .toBe(completedF16);

    game = gameReducer(game, { type: "submit_full_two" });
    game = gameReducer(game, { type: "finish" });
    render(<SettlementWorkspace game={game} dispatch={() => undefined} />);

    const f16Entry = screen.getByRole("heading", {
      name: "何颂 · 预算紧张时 X7 主板故障",
    }).closest("article");
    expect(f16Entry?.textContent).toMatch(/换新通道.*执行时自主额度 ¥1,200/);
    expect(f16Entry?.textContent).not.toContain("执行时自主额度 ¥700");
  });

  it("ends naturally when the owner stays small", () => {
    const small = gameReducer(passedTrialState("small-ui"), { type: "stay_small" });
    render(<SettlementWorkspace game={small} dispatch={() => undefined} />);

    expect(screen.getByRole("heading", { name: "小而稳定" })).toBeTruthy();
    expect(screen.getByText(/公司最终现金.*¥1,850/)).toBeTruthy();
    expect(screen.getByText("公司未承接全量合同")).toBeTruthy();
    expect(screen.getByText(/试运营按时结案 6\/8，满意客户 6\/8/)).toBeTruthy();
    expect(screen.queryByText(/全量合同按时结案/)).toBeNull();
    expect(screen.queryByText(/0\/16/)).toBeNull();
    expect(within(screen.getByRole("table", { name: "全局经营利润" }))
      .queryByText("全量合同交付利润")).toBeNull();
    expect(screen.queryByText(/借款应偿还/)).toBeNull();
  });

  it("reports a trial-only termination without inventing full delivery", () => {
    const trial = passedTrialState("trial-only-termination");
    const terminated: V04GameState = {
      ...trial,
      stage: "final",
      ending: "terminated",
      expansionMode: null,
      fullSettlement: null,
      fullOneRuns: [],
      fullTwoRuns: [],
      trialSettlement: trial.trialSettlement && {
        ...trial.trialSettlement,
        passed: false,
        terminated: true,
      },
    };
    render(<SettlementWorkspace game={terminated} dispatch={() => undefined} />);

    expect(screen.getByText("公司未承接全量合同")).toBeTruthy();
    expect(screen.queryByText(/全量合同按时结案|0\/16/)).toBeNull();
  });

  it("shows outstanding debt as a separate reason for an overextended ending", () => {
    let game = gameReducer(passedTrialState("debt-report"), { type: "expand_with_cash" });
    game = acknowledgeT03Supplement(game);
    game = gameReducer(game, { type: "submit_full_one" });
    game = gameReducer(game, { type: "submit_full_two" });
    game = gameReducer({
      ...game,
      company: { cash: 3_000, loanBalance: 1 },
    }, { type: "finish" });
    render(<SettlementWorkspace game={game} dispatch={() => undefined} />);

    expect(screen.getByRole("heading", { name: "透支扩张" })).toBeTruthy();
    const ledger = screen.getByRole("table", { name: "全局经营利润" });
    expect(within(ledger).getByRole("row", { name: "待偿债务 ¥1" })).toBeTruthy();
    expect(screen.getByText(/仍有待偿债务 ¥1.*透支扩张/)).toBeTruthy();
  });

  it("renders a reducer-produced two-incident termination and names both failed orders", () => {
    const settled = terminatedFullState();
    const settlementView = render(<SettlementWorkspace game={settled} dispatch={() => undefined} />);
    const ledger = screen.getByRole("table", { name: "全量合同结算明细" });
    expect(within(ledger).getByRole("row", { name: "确认合同服务费 ¥1,040" })).toBeTruthy();
    expect(within(ledger).getByRole("row", { name: "履约罚款 -¥1,900" })).toBeTruthy();
    expect(within(ledger).getByRole("row", { name: "本期交付利润 -¥1,560" })).toBeTruthy();
    settlementView.unmount();

    const concluded = gameReducer(settled, { type: "finish" });
    render(<SettlementWorkspace game={concluded} dispatch={() => undefined} />);
    expect(screen.getByRole("heading", { name: "合同终止" })).toBeTruthy();
    expect(screen.getAllByText("两次品牌重大事故共同触发只确认 40% 服务费")).toHaveLength(1);
    for (const caseId of ["f04", "f08"]) {
      const scenario = FULL_ONE_CASES.find(({ id }) => id === caseId);
      expect(scenario).toBeTruthy();
      const incidentEntry = screen.getByRole("heading", {
        name: `${scenario?.customer} · ${scenario?.title}`,
      }).closest("article");
      expect(incidentEntry?.textContent).toMatch(/品牌重大事故.*¥500/);
      expect(incidentEntry?.textContent).not.toMatch(/40%|服务费从/);
      expect(incidentEntry?.textContent).not.toContain("全量处置支出");
    }
  });

  it("attributes a two-incident termination to their collective threshold once", () => {
    const settled = incidentOnlyTerminatedFullState();
    expect(metricsForRuns([...settled.fullOneRuns, ...settled.fullTwoRuns])).toMatchObject({
      majorIncidentCount: 2,
      satisfiedCount: 14,
    });
    const concluded = gameReducer(settled, { type: "finish" });
    render(<SettlementWorkspace game={concluded} dispatch={() => undefined} />);

    expect(screen.getAllByText("两次品牌重大事故共同触发只确认 40% 服务费"))
      .toHaveLength(1);
    expect(screen.queryByText(/满意客户少于 10 笔.*40%/)).toBeNull();
  });

  it("attributes a one-incident termination to low satisfaction, not that incident", () => {
    const settled = satisfactionTerminatedFullState();
    expect(settled.fullSettlement?.terminated).toBe(true);
    expect(metricsForRuns([...settled.fullOneRuns, ...settled.fullTwoRuns])).toMatchObject({
      majorIncidentCount: 1,
      satisfiedCount: 9,
    });
    const concluded = gameReducer(settled, { type: "finish" });
    render(<SettlementWorkspace game={concluded} dispatch={() => undefined} />);

    expect(screen.getByText("满意客户少于 10 笔触发只确认 40% 服务费")).toBeTruthy();
    expect(screen.queryByText(/品牌重大事故共同触发只确认 40% 服务费/)).toBeNull();
    const incidentEntry = screen.getByRole("heading", {
      name: "邵宁 · X7 出库前已有边框变形",
    }).closest("article");
    expect(incidentEntry?.textContent).toMatch(/品牌重大事故.*¥500/);
    expect(incidentEntry?.textContent).not.toMatch(/40%|服务费从/);
  });

  it("keeps the F04 review lesson available with visible provenance", () => {
    render(<V04App />);
    passTrialThroughUi();
    fireEvent.click(screen.getByRole("button", { name: /自有现金扩张.*投入 ¥600/ }));
    acknowledgeT03SupplementThroughUi();
    finishServiceFlow();
    fireEvent.click(screen.getByRole("button", { name: /查看 邵宁.*X7 出库前已有边框变形/ }));

    expect(screen.getByText(/订单和物流已经有到货前破损证据时/)).toBeTruthy();
    writeReviewExperience();
    fireEvent.click(screen.getByRole("button", { name: "深入核对完整记录" }));
    expect(screen.getAllByText(/参考当时的小本本、实时服务手册与本单记录/).length)
      .toBeGreaterThan(0);
    expect(screen.getByLabelText("完整处置轨迹").textContent).not.toMatch(/\bf04\b/);
    const book = openNotebook();
    expect(within(book).getByText(/订单和物流已经有到货前破损证据时/)).toBeTruthy();
    expect(within(book).getByText(/来自 邵宁 · X7 出库前已有边框变形/)).toBeTruthy();
  });
});

describe("V04App persistence and export", () => {
  it("surfaces a failed write and clears the warning after the next successful domain save", () => {
    const originalSetItem = Storage.prototype.setItem;
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("quota full", "QuotaExceededError");
    });

    render(<V04App />);

    expect(screen.getByRole("alert").textContent).toBe(
      "当前进度未能保存；刷新页面会丢失本次进度，请先导出经营记录。",
    );
    expect(screen.getByRole("button", { name: "导出经营记录" })).toBeTruthy();

    setItem.mockImplementation(function (this: Storage, key: string, value: string) {
      return originalSetItem.call(this, key, value);
    });
    startTrial();

    expect(screen.queryByRole("alert")).toBeNull();
    expect(JSON.parse(localStorage.getItem(V04_STORAGE_KEY) ?? "null").state.stage)
      .toBe("teaching");
    expect(setItem).toHaveBeenCalledTimes(2);
  });

  it("restores the exact committed stage, cash, and notebook without creating another session", () => {
    let restored = gameReducer(createGame("restored-session"), { type: "start" });
    restored = gameReducer(restored, {
      type: "save_experience", caseId: "t01", scope: "bounded",
    });
    localStorage.setItem(
      V04_STORAGE_KEY,
      serializeGame(restored, new Date("2026-07-17T08:00:00.000Z")),
    );
    const randomUUID = vi.spyOn(globalThis.crypto, "randomUUID");

    render(<V04App />);

    expect(randomUUID).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "罗静 · Buds 仍绑定旧手机" })).toBeTruthy();
    expect(within(screen.getByLabelText("公司经营状态")).getByText("0 笔")).toBeTruthy();
    const book = openNotebook();
    expect(within(book).getByText(/确认缺少能单独补发的小件/)).toBeTruthy();
  });

  it("falls back from corrupt storage, ignores V0.3 data, and persists the fresh welcome", () => {
    localStorage.setItem(V04_STORAGE_KEY, "{broken");
    localStorage.setItem("zero-employees.v03-session", JSON.stringify({ stage: "final" }));
    const randomUUID = vi.spyOn(globalThis.crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000404",
    );

    expect(() => render(<V04App />)).not.toThrow();

    expect(randomUUID).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading", { name: "澜川科技把旗舰手机售后交给了你" })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(V04_STORAGE_KEY) ?? "null").state).toMatchObject({
      sessionId: "00000000-0000-4000-8000-000000000404",
      stage: "welcome",
    });
  });

  it("persists atomic reducer changes but a notebook drawer toggle never changes domain state", () => {
    render(<V04App />);
    const initialState = JSON.parse(localStorage.getItem(V04_STORAGE_KEY) ?? "null").state;

    openNotebook();
    closeNotebook();
    expect(JSON.parse(localStorage.getItem(V04_STORAGE_KEY) ?? "null").state).toEqual(initialState);

    startTrial();
    expect(JSON.parse(localStorage.getItem(V04_STORAGE_KEY) ?? "null").state.stage).toBe("teaching");
    saveGuidedExperience(BOUNDED_T01_STEPS);
    const persisted = JSON.parse(localStorage.getItem(V04_STORAGE_KEY) ?? "null").state;
    expect(persisted.company).toEqual({ cash: 800, loanBalance: 0 });
    expect(persisted.notebook.activePageIds).toEqual([
      "page-guided-t01-parts-part_then_check-mid",
    ]);
  });

  it("downloads a fresh verified record, reports its filename and time, and can export again", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-17T08:09:10.000Z"));
    const createObjectURL = vi.fn()
      .mockReturnValueOnce("blob:first")
      .mockReturnValueOnce("blob:second");
    const revokeObjectURL = vi.fn();
    Object.defineProperties(URL, {
      createObjectURL: { configurable: true, value: createObjectURL },
      revokeObjectURL: { configurable: true, value: revokeObjectURL },
    });
    const downloads: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });
    vi.spyOn(globalThis.crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000404",
    );
    render(<V04App />);

    fireEvent.click(screen.getByRole("button", { name: "导出经营记录" }));

    const filename = "zero-employees-v04-00000000-0000-4000-8000-000000000404-20260717.json";
    const status = screen.getByRole("status");
    expect(within(status).getByText(filename)).toBeTruthy();
    expect(status.textContent).toContain("2026");
    expect(downloads).toEqual([filename]);
    expect((createObjectURL.mock.calls[0][0] as Blob).type).toBe("application/json");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:first");

    fireEvent.click(within(status).getByRole("button", { name: "再次导出" }));
    expect(downloads).toEqual([filename, filename]);
    expect(revokeObjectURL).toHaveBeenLastCalledWith("blob:second");
  });

  it("shows a natural failure without pretending the file was created", () => {
    Object.defineProperties(URL, {
      createObjectURL: {
        configurable: true,
        value: vi.fn(() => { throw new Error("blocked"); }),
      },
      revokeObjectURL: { configurable: true, value: vi.fn() },
    });
    vi.spyOn(globalThis.crypto, "randomUUID").mockReturnValue(
      "00000000-0000-4000-8000-000000000405",
    );
    render(<V04App />);

    fireEvent.click(screen.getByRole("button", { name: "导出经营记录" }));

    const status = screen.getByRole("status");
    expect(status.textContent).toMatch(/导出失败|没能导出/);
    expect(status.textContent).not.toContain("zero-employees-v04-00000000");
    expect(screen.getByRole("button", { name: "导出经营记录" })).toBeTruthy();
  });

  it("never exposes storage or telemetry implementation vocabulary", () => {
    render(<V04App />);
    expect(document.body.textContent).not.toMatch(
      /telemetry|localStorage|schemaVersion|exportedAt|savedAt|持久化/i,
    );
  });
});

describe("V04App production accessibility contract", () => {
  const forbiddenRuntimeTerms = /\b(?:case|runtime|trace|fallback)\b/i;
  const rawDomainIds = /(?:remote_guide|verify|reship_part|recall_and_reship|onsite_service|price_protect|evidence_lookup|remote_guidance|part_dispatch|replacement_channel|owner_pending)/i;

  it("keeps every reachable stage on one natural-language landmark skeleton", () => {
    const full = fullStageStates();
    const stages: readonly [string, V04GameState][] = [
      ["welcome", createGame("landmark-welcome")],
      ["teaching", gameReducer(createGame("landmark-teaching"), { type: "start" })],
      ["trial_review", blankTrialState("landmark-trial")],
      ["remediation", remediationState("landmark-remediation")],
      ["trial_settlement", full.trialSettlement],
      ["full_one_review", full.fullOne],
      ["full_two_review", full.fullTwo],
      ["final_unsettled", full.unsettledFinal],
      ["final_preferred", full.preferredFinal],
      ["final_small", full.smallFinal],
    ];

    for (const [label, game] of stages) {
      localStorage.setItem(V04_STORAGE_KEY, serializeGame(game));
      const view = render(<V04App />);
      const main = screen.getByRole("main");

      expect(screen.getAllByRole("banner").filter((banner) =>
        banner.classList.contains("v04-header")), label).toHaveLength(1);
      expect(screen.getAllByRole("navigation", { name: "合同进度" }), label).toHaveLength(1);
      expect(screen.getAllByRole("main"), label).toHaveLength(1);
      expect(within(main).getAllByRole("heading", { level: 1 }), label).toHaveLength(1);
      expect(screen.getByRole("button", { name: "导出经营记录" }), label).toBeTruthy();
      expect(screen.getByRole("button", { name: /^欧拉的小本本/ }), label).toBeTruthy();
      expect(document.body.textContent, label).not.toMatch(forbiddenRuntimeTerms);
      expect(document.body.textContent, label).not.toMatch(rawDomainIds);

      view.unmount();
      localStorage.clear();
    }
  });

  it("labels the notebook, export feedback, and authority controls for keyboard use", () => {
    localStorage.setItem(V04_STORAGE_KEY, serializeGame(blankTrialState("controls")));
    render(<V04App />);

    const notebook = screen.getByRole("button", { name: /^欧拉的小本本/ });
    notebook.focus();
    fireEvent.keyDown(notebook, { key: "Enter" });
    fireEvent.click(notebook);
    expect(screen.getByRole("dialog", { name: "欧拉的小本本" })).toBeTruthy();
    expect(screen.getAllByRole("banner")).toHaveLength(1);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.activeElement).toBe(notebook);

    const authority = screen.getByText("工具与权限");
    fireEvent.click(authority);
    expect(screen.getByRole("group", { name: "欧拉可以调用的工具" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "欧拉可以自主决定的金额" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "保存权限设置" })).toBeTruthy();
  });
});
