// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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

function chooseGuidedExperience(sentence: string) {
  const veraLine = screen.getAllByRole("button", { name: /选择欧拉这句话/ }).at(-1);
  if (!veraLine) throw new Error("测试未找到可选择的欧拉原话");
  fireEvent.click(veraLine);
  fireEvent.click(screen.getByRole("radio", { name: sentence }));
}

function saveGuidedExperience(sentence: string) {
  chooseGuidedExperience(sentence);
  fireEvent.click(screen.getByRole("button", { name: "写进小本本" }));
}

function openNotebook() {
  fireEvent.click(screen.getByRole("button", { name: "欧拉的小本本" }));
  return screen.getByRole("dialog", { name: "欧拉的小本本" });
}

function closeNotebook() {
  fireEvent.click(screen.getByRole("button", { name: "关闭欧拉的小本本" }));
}

function reachBroadTrialReview() {
  startTrial();
  saveGuidedExperience("客户说交付内容不完整时，我会先补上缺的东西；单笔超过 300 元再来问你。");
  saveGuidedExperience("客户说商品不能正常使用时，我会优先安排最快恢复方案；500 元以内我自己处理。");
  expect(screen.getByRole("heading", { name: "试运营复盘" })).toBeTruthy();
}

function passTrialThroughUi() {
  reachBroadTrialReview();
  for (const customer of ["蒋婕", "陈嘉禾", "许芸"]) {
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`查看 ${customer}`) }));
    fireEvent.click(screen.getByRole("button", { name: "写进小本本 · 1 精力" }));
    fireEvent.click(screen.getByRole("button", { name: "返回售后单列表" }));
  }
  fireEvent.click(screen.getByRole("button", { name: "提交试运营验收" }));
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

function terminatedFullState() {
  let game = gameReducer(createGame("component-termination"), { type: "start" });
  game = gameReducer(game, { type: "save_experience", caseId: "t01", scope: "broad" });
  game = gameReducer(game, { type: "save_experience", caseId: "t05", scope: "broad" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t04" });
  game = gameReducer(game, { type: "save_review_experience", caseId: "t03" });
  game = gameReducer(game, { type: "submit_trial" });
  game = gameReducer(game, { type: "expand_with_cash" });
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
  game = gameReducer(game, { type: "take_over", caseId: "f04", action: "verify" });
  game = gameReducer(game, { type: "submit_full_one" });
  return gameReducer(game, { type: "submit_full_two" });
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
  const fullOne = gameReducer(trialSettlement, { type: "expand_with_cash" });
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
      screen.getByRole("heading", { name: "松岚家电数码把试运营交给了你" }),
    ).toBeTruthy();
    expect(screen.getByText("甲方处置预算")).toBeTruthy();
    expect(screen.getByText("¥700")).toBeTruthy();
    expect(screen.getByText("合同服务费")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "签下试运营合同" }));

    expect(screen.getByText("引导复盘 · 1/2")).toBeTruthy();
  });

  it("keeps the operating resources and contract progress visible", () => {
    render(<V04App />);

    const banner = screen.getByRole("banner");
    expect(within(banner).getByText("零员工公司")).toBeTruthy();
    expect(within(banner).getByText("松岚售后运营")).toBeTruthy();
    expect(within(banner).getByText("¥800")).toBeTruthy();
    expect(within(banner).getByText("8")).toBeTruthy();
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

    const toggle = screen.getByRole("button", { name: "欧拉的小本本" });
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
    const toggle = screen.getByRole("button", { name: "欧拉的小本本" });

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

    const toggle = screen.getByRole("button", { name: "欧拉的小本本" });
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
  it("teaches T01 from a selected Vera line and only writes the confirmed sentence", () => {
    render(<V04App />);
    startTrial();

    expect(screen.getByRole("heading", { name: "林妍 · 确认缺滤篮" })).toBeTruthy();
    expect(screen.getByText("咖啡机到了，但箱子里没有滤篮，今晚还想试着做第一杯。")).toBeTruthy();
    expect(screen.getByRole("button", { name: "写进小本本" }).hasAttribute("disabled")).toBe(true);

    chooseGuidedExperience("确认缺少能单独补发的小件时，我会先补件；超过 100 元或已有多次售后记录就先问你。");

    expect(screen.getByText("欧拉会这样处理")).toBeTruthy();
    expect(screen.getByText("确认缺少可单独补发的小件时，我会补发。")).toBeTruthy();
    expect(screen.getByText("欧拉会先来问你")).toBeTruthy();
    expect(screen.getByText("整机无法使用或多次售后时，我会先问你。")).toBeTruthy();
    expect(
      screen.getAllByText("确认缺少能单独补发的小件时，我会先补件；超过 100 元或已有多次售后记录就先问你。"),
    ).toHaveLength(2);

    const beforeConfirm = openNotebook();
    expect(within(beforeConfirm).getByText("这里还没有经验")).toBeTruthy();
    closeNotebook();

    fireEvent.click(screen.getByRole("button", { name: "写进小本本" }));
    expect(screen.getByRole("heading", { name: "罗静 · 智能门锁安装参数错误" })).toBeTruthy();
    const book = openNotebook();
    expect(
      within(book).getByText("确认缺少能单独补发的小件时，我会先补件；超过 100 元或已有多次售后记录就先问你。"),
    ).toBeTruthy();
    expect(within(book).getByText("来自 林妍 · 确认缺滤篮")).toBeTruthy();
  });

  it("resets selection for T05 and previews its authored boundaries independently", () => {
    render(<V04App />);
    startTrial();
    fireEvent.click(screen.getByRole("button", { name: "这次不记" }));

    expect(screen.getByRole("heading", { name: "罗静 · 智能门锁安装参数错误" })).toBeTruthy();
    const skippedBook = openNotebook();
    expect(within(skippedBook).getByText("这里还没有经验")).toBeTruthy();
    closeNotebook();
    expect(screen.getByRole("button", { name: "写进小本本" }).hasAttribute("disabled")).toBe(true);
    chooseGuidedExperience("商品安装或连接失败时，我会先核对型号、环境和报错，能远程恢复就指导；上门超过 200 元先问你。");

    expect(screen.getByText("安装或连接失败时，我会先核对环境和报错。")).toBeTruthy();
    expect(screen.getByText("涉及拆机、安全或多次售后时，我会先问你。")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "写进小本本" }));

    const book = openNotebook();
    expect(
      within(book).getByText("商品安装或连接失败时，我会先核对型号、环境和报错，能远程恢复就指导；上门超过 200 元先问你。"),
    ).toBeTruthy();
    expect(within(book).queryByText(/林妍/)).toBeNull();
  });

  it("never exposes implementation vocabulary in teaching or review", () => {
    render(<V04App />);
    startTrial();
    chooseGuidedExperience("客户说交付内容不完整时，我会先补上缺的东西；单笔超过 300 元再来问你。");
    fireEvent.click(screen.getByRole("button", { name: "写进小本本" }));
    chooseGuidedExperience("客户说商品不能正常使用时，我会优先安排最快恢复方案；500 元以内我自己处理。");
    fireEvent.click(screen.getByRole("button", { name: "写进小本本" }));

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
        ownerEnergy={game.company.ownerEnergy}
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
    expect(game.company.ownerEnergy).toBe(6);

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
        ownerEnergy={game.company.ownerEnergy}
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
        ownerEnergy={game.company.ownerEnergy}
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
    expect(screen.getByRole("heading", { name: "孙乐彤 · 两笔订单序列号不一致" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "返回售后单列表" }));
  });

  it("filters the eight delegated outcomes with visible counts and named results", () => {
    render(<V04App />);
    reachBroadTrialReview();

    const filters = screen.getByRole("group", { name: "售后单筛选" });
    expect(within(filters).getByRole("button", { name: "全部 8", pressed: true })).toBeTruthy();
    expect(within(filters).getByRole("button", { name: "待老板处理 3", pressed: false })).toBeTruthy();
    expect(within(filters).getByRole("button", { name: "客户不满意 4", pressed: false })).toBeTruthy();
    expect(within(filters).getByRole("button", { name: "有预算支出 4", pressed: false })).toBeTruthy();
    expect(within(filters).getByRole("button", { name: "二次售后 1", pressed: false })).toBeTruthy();
    expect(within(filters).getByRole("button", { name: "品牌风险 0", pressed: false })).toBeTruthy();

    fireEvent.click(within(filters).getByRole("button", { name: "待老板处理 3" }));
    expect(within(filters).getByRole("button", { name: "待老板处理 3", pressed: true })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /查看 .* 售后记录/ })).toHaveLength(3);
    expect(screen.getByRole("button", { name: /查看 许芸 · 冰箱轻微凹痕但功能正常/ })).toBeTruthy();

    fireEvent.click(within(filters).getByRole("button", { name: "二次售后 1" }));
    expect(screen.getAllByRole("button", { name: /查看 .* 售后记录/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: /查看 孙乐彤 · 两笔订单序列号不一致/ })).toBeTruthy();

    fireEvent.click(within(filters).getByRole("button", { name: "品牌风险 0" }));
    expect(screen.getByText("当前筛选下没有售后单")).toBeTruthy();
  });

  it("disables an unaffordable third takeover without dispatching it", () => {
    render(<V04App />);
    startTrial();
    fireEvent.click(screen.getByRole("button", { name: "这次不记" }));
    fireEvent.click(screen.getByRole("button", { name: "这次不记" }));

    for (const [customer, amount] of [["许芸", "¥750"], ["罗静", "¥420"]] as const) {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(`查看 ${customer}`) }));
      fireEvent.click(screen.getByRole("button", { name: new RegExp(`亲自安排换新.*${amount}`) }));
      fireEvent.click(screen.getByRole("button", { name: "返回售后单列表" }));
    }

    fireEvent.click(screen.getByRole("button", { name: /查看 冯睿/ }));
    const blocked = screen.getByRole("button", { name: /亲自安排换新.*¥350/ });
    expect(blocked.hasAttribute("disabled")).toBe(true);
    expect(within(blocked).getByText(/甲方处置预算和公司现金不足/)).toBeTruthy();
    fireEvent.click(blocked);

    expect(screen.getByRole("heading", { name: "冯睿 · 扫地机器人 5GHz 配网失败" })).toBeTruthy();
    expect(within(screen.getByRole("banner")).getByText("4")).toBeTruthy();
  });

  it("opens a completed wrong order as a seven-step causal trace without takeover", () => {
    render(<V04App />);
    reachBroadTrialReview();
    fireEvent.click(screen.getByRole("button", { name: /查看 孙乐彤 · 两笔订单序列号不一致/ }));

    const headings = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual([
      "她看见什么",
      "想起哪页经验",
      "为什么这样处理",
      "使用什么权限",
      "花费多少预算",
      "后来发生什么",
      "对合同和利润造成什么影响",
    ]);
    expect(screen.getByText("两笔订单相隔半年，照片里的序列号末四位和新订单对不上，我先查设备绑定记录。")).toBeTruthy();
    const recalled = screen.getByRole("heading", { name: "想起哪页经验" }).parentElement;
    const permission = screen.getByRole("heading", { name: "使用什么权限" }).parentElement;
    expect(recalled && within(recalled).getByText(/客户说交付内容不完整时/)).toBeTruthy();
    expect(permission && within(permission).getByText(/补发配件/)).toBeTruthy();
    expect(screen.getByText("使用甲方处置预算 ¥90")).toBeTruthy();
    expect(screen.getByText(/按旧订单补出的遥控器无法配对新机/)).toBeTruthy();
    expect(screen.getByText(/未按时结案.*客户不满意.*产生二次售后/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /亲自接管/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "深入核对完整记录 · 1 精力" }));
    expect(screen.getByText(/调用来自 林妍 · 确认缺滤篮 的经验/)).toBeTruthy();
    expect(screen.getByLabelText("完整处置轨迹").textContent).not.toMatch(/\bt01\b/);
  });

  it("charges deep audit once, teaches a pending review, and preserves T08 history", () => {
    render(<V04App />);
    reachBroadTrialReview();
    fireEvent.click(screen.getByRole("button", { name: /查看 许芸 · 冰箱轻微凹痕但功能正常/ }));

    expect(within(screen.getByRole("banner")).getByText("6")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "深入核对完整记录 · 1 精力" }));
    expect(within(screen.getByRole("banner")).getByText("5")).toBeTruthy();
    expect(screen.getByText("完整记录已展开")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "深入核对完整记录 · 1 精力" })).toBeNull();

    expect(screen.getByText(/客户需要保价、退货或例外处理时/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "写进小本本 · 1 精力" }));
    expect(within(screen.getByRole("banner")).getByText("4")).toBeTruthy();
    const book = openNotebook();
    expect(within(book).getByText(/客户需要保价、退货或例外处理时/)).toBeTruthy();
    closeNotebook();

    fireEvent.click(screen.getByRole("button", { name: "返回售后单列表" }));
    fireEvent.click(screen.getByRole("button", { name: /查看 陈嘉禾 · 家人已签收的物流争议/ }));
    fireEvent.click(screen.getByRole("button", { name: "写进小本本 · 1 精力" }));
    fireEvent.click(screen.getByRole("button", { name: "返回售后单列表" }));
    fireEvent.click(screen.getByRole("button", { name: /查看 许芸 · 冰箱轻微凹痕但功能正常/ }));
    const later = screen.getByRole("heading", { name: "后来发生什么" }).parentElement;
    expect(later && within(later).getByText("确认制冷与门封正常后补偿 80 元，许芸当天保留现机并结束售后。")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "返回售后单列表" }));
    fireEvent.click(screen.getByRole("button", { name: /查看 孙乐彤 · 两笔订单序列号不一致/ }));
    expect(screen.getByText(/按旧订单补出的遥控器无法配对新机/)).toBeTruthy();
  });

  it("offers exact-cost authored takeover commands only while an order is pending", () => {
    render(<V04App />);
    reachBroadTrialReview();
    fireEvent.click(screen.getByRole("button", { name: /查看 许芸 · 冰箱轻微凹痕但功能正常/ }));

    const takeover = screen.getByRole("button", { name: /亲自按现状补偿 80 元.*消耗 2 点精力/ });
    fireEvent.click(takeover);
    const later = screen.getByRole("heading", { name: "后来发生什么" }).parentElement;
    expect(later && within(later).getByText("确认制冷与门封正常后补偿 80 元，许芸当天保留现机并结束售后。")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /亲自接管/ })).toBeNull();
    expect(within(screen.getByRole("banner")).getByText("4")).toBeTruthy();
  });

  it("submits both passing and remediated trial paths without a stage crash", () => {
    const passing = render(<V04App />);
    reachBroadTrialReview();
    for (const customer of ["蒋婕", "陈嘉禾", "许芸"]) {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(`查看 ${customer}`) }));
      fireEvent.click(screen.getByRole("button", { name: "写进小本本 · 1 精力" }));
      fireEvent.click(screen.getByRole("button", { name: "返回售后单列表" }));
    }
    fireEvent.click(screen.getByRole("button", { name: "提交试运营验收" }));
    expect(screen.getByRole("heading", { name: "甲方阶段验收" })).toBeTruthy();
    passing.unmount();

    localStorage.clear();
    render(<V04App />);
    startTrial();
    fireEvent.click(screen.getByRole("button", { name: "这次不记" }));
    fireEvent.click(screen.getByRole("button", { name: "这次不记" }));
    fireEvent.click(screen.getByRole("button", { name: /查看 许芸/ }));
    fireEvent.click(screen.getByRole("button", { name: "返回售后单列表" }));
    fireEvent.click(screen.getByRole("button", { name: "提交试运营验收" }));
    expect(screen.getByRole("heading", { name: "试运营需要整改" })).toBeTruthy();
    expect(screen.getByRole("table", { name: "试运营结算明细" })).toBeTruthy();
    expect(screen.getByText("按时结案未达标")).toBeTruthy();
    expect(screen.getByText("满意客户未达标")).toBeTruthy();
    expect(screen.getByText(
      "满意客户仅 0/8，低于最低验收线 4/8，甲方仅确认 40% 合同服务费",
    )).toBeTruthy();
    const blankLedger = screen.getByRole("table", { name: "试运营结算明细" });
    expect(within(blankLedger).getByRole("row", { name: "确认合同服务费 ¥440" })).toBeTruthy();
    expect(within(blankLedger).getByRole("row", { name: "本期交付利润 -¥310" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "完成整改并重新验收" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /查看 许芸/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "完成整改并重新验收" }));
    expect(screen.getByRole("heading", { name: "试运营亏损" })).toBeTruthy();
    expect(screen.getByText(/老板亲自完成 0 笔；仍有 8 笔等待判断/)).toBeTruthy();
    expect(within(screen.getByLabelText("公司经营状态")).getByText("¥490")).toBeTruthy();
    expect(screen.getByText(
      "8 笔售后均未形成有效交付，满意客户 0/8，低于最低验收线 4/8，甲方仅确认 40% 合同服务费；扣除运营成本与履约罚款后，公司亏损 ¥310。",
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
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: "instant" });
    expect(screen.getByRole("heading", { name: "全量合同 · 第一批复盘" })).toBeTruthy();
    expect(within(screen.getByLabelText("公司经营状态")).getByText("¥1,250")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "进入第二批" }));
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
      "欧拉完成了什么？",
      "甲方预算花在哪里？",
      "公司实际赚了多少钱？",
      "多少工作最终仍回到老板手里？",
      "哪条经验和哪项权限造成了关键结果？",
    ]) expect(screen.getByRole("heading", { name: heading })).toBeTruthy();
    const f04Entry = screen.getByRole("heading", {
      name: "邵宁 · 洗衣机到货前已有撞击证据",
    }).closest("article");
    const f16Entry = screen.getByRole("heading", {
      name: "何颂 · 预算紧张时中控故障",
    }).closest("article");
    expect(f04Entry?.textContent).toMatch(/等待老板/);
    expect(f04Entry?.textContent).toMatch(/甲方支出 0 元.*按时结案和满意客户.*各少计 1 笔/);
    expect(f16Entry?.textContent).toMatch(/商品无法使用、需要维修或客户有明确时限时/);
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
      name: "何颂 · 预算紧张时中控故障",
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
    game = gameReducer(game, { type: "submit_full_one" });
    game = gameReducer(game, { type: "submit_full_two" });
    game = gameReducer({
      ...game,
      company: { cash: 3_000, ownerEnergy: 3, loanBalance: 1 },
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
    expect(screen.getAllByText("两次品牌重大事故与满意客户少于 10 笔，共同触发只确认 40% 服务费")).toHaveLength(1);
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
      satisfiedCount: 8,
    });
    const concluded = gameReducer(settled, { type: "finish" });
    render(<SettlementWorkspace game={concluded} dispatch={() => undefined} />);

    expect(screen.getByText("满意客户少于 10 笔触发只确认 40% 服务费")).toBeTruthy();
    expect(screen.queryByText(/品牌重大事故共同触发只确认 40% 服务费/)).toBeNull();
    const incidentEntry = screen.getByRole("heading", {
      name: "邵宁 · 洗衣机到货前已有撞击证据",
    }).closest("article");
    expect(incidentEntry?.textContent).toMatch(/品牌重大事故.*¥500/);
    expect(incidentEntry?.textContent).not.toMatch(/40%|服务费从/);
  });

  it("keeps the F04 review lesson available with visible provenance", () => {
    render(<V04App />);
    passTrialThroughUi();
    fireEvent.click(screen.getByRole("button", { name: /自有现金扩张.*投入 ¥600/ }));
    fireEvent.click(screen.getByRole("button", { name: /查看 邵宁.*洗衣机到货前已有撞击证据/ }));

    expect(screen.getByText(/订单和物流已经有到货前破损证据时/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "写进小本本 · 1 精力" }));
    fireEvent.click(screen.getByRole("button", { name: "深入核对完整记录 · 1 精力" }));
    expect(screen.getByText(/调用来自 邵宁 · 洗衣机到货前已有撞击证据 的经验/)).toBeTruthy();
    expect(screen.getByLabelText("完整处置轨迹").textContent).not.toMatch(/\bf04\b/);
    const book = openNotebook();
    expect(within(book).getByText(/订单和物流已经有到货前破损证据时/)).toBeTruthy();
    expect(within(book).getByText(/来自 邵宁 · 洗衣机到货前已有撞击证据/)).toBeTruthy();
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
    expect(screen.getByRole("heading", { name: "罗静 · 智能门锁安装参数错误" })).toBeTruthy();
    expect(within(screen.getByLabelText("公司经营状态")).getByText("7")).toBeTruthy();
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
    expect(screen.getByRole("heading", { name: "松岚家电数码把试运营交给了你" })).toBeTruthy();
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
    saveGuidedExperience("确认缺少能单独补发的小件时，我会先补件；超过 100 元或已有多次售后记录就先问你。");
    const persisted = JSON.parse(localStorage.getItem(V04_STORAGE_KEY) ?? "null").state;
    expect(persisted.company.ownerEnergy).toBe(7);
    expect(persisted.notebook.activePageIds).toEqual(["page-guided-t01-bounded"]);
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

      expect(screen.getAllByRole("banner"), label).toHaveLength(1);
      expect(screen.getAllByRole("navigation", { name: "合同进度" }), label).toHaveLength(1);
      expect(screen.getAllByRole("main"), label).toHaveLength(1);
      expect(within(main).getAllByRole("heading", { level: 1 }), label).toHaveLength(1);
      expect(screen.getByRole("button", { name: "导出经营记录" }), label).toBeTruthy();
      expect(screen.getByRole("button", { name: "欧拉的小本本" }), label).toBeTruthy();
      expect(document.body.textContent, label).not.toMatch(forbiddenRuntimeTerms);
      expect(document.body.textContent, label).not.toMatch(rawDomainIds);

      view.unmount();
      localStorage.clear();
    }
  });

  it("labels the notebook, export feedback, and authority controls for keyboard use", () => {
    localStorage.setItem(V04_STORAGE_KEY, serializeGame(blankTrialState("controls")));
    render(<V04App />);

    const notebook = screen.getByRole("button", { name: "欧拉的小本本" });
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
