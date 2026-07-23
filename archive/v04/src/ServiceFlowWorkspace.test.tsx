// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { createGame, gameReducer, takeoverAvailability, type V04GameState } from "./game";
import { TRIAL_CASES } from "./scenarios";
import { ServiceFlowWorkspace } from "./ServiceFlowWorkspace";
import { VerificationWorkbench } from "./VerificationWorkbench";
import { initialVerification, type VerificationState } from "./verification";
import { verificationSpecFor, verificationSpecForScenario } from "./verificationContent";

function broadTrial(): V04GameState {
  let game = gameReducer(createGame("service-recovery"), { type: "start" });
  game = gameReducer(game, { type: "save_experience", caseId: "t01", scope: "broad" });
  return gameReducer(game, { type: "save_experience", caseId: "t05", scope: "broad" });
}

function RecoveryHarness() {
  const [game, setGame] = useState(broadTrial);
  const run = game.trialRuns.find(({ scenarioId }) => scenarioId === "t08")!;
  const scenario = TRIAL_CASES.find(({ id }) => id === "t08")!;
  return (
    <ServiceFlowWorkspace
      title="测试工作台"
      intro="测试欧拉失败后的实时纠正"
      runs={[run]}
      scenarios={[scenario]}
      notebook={game.notebook}
      onTakeOver={() => undefined}
      onRecover={(caseId, action, correctionAnchor, ownerReply, verificationState) => setGame((current) => gameReducer(current, {
        type: "recover_case",
        caseId,
        action,
        correctionAnchor,
        ownerReply,
        verificationState,
      }))}
      getTakeoverAvailability={(caseId, action) => takeoverAvailability(game, caseId, action)}
      getRecoveryAvailability={(caseId, action) => takeoverAvailability(game, caseId, action, true)}
      onSaveExperience={() => undefined}
      onFinish={() => undefined}
    />
  );
}

function ownerRejectedTrial(): V04GameState {
  let game = gameReducer(createGame("owner-rejected"), { type: "start" });
  game = gameReducer(game, { type: "skip_guided_teaching", caseId: "t01" });
  game = gameReducer(game, { type: "skip_guided_teaching", caseId: "t05" });
  return gameReducer(game, { type: "take_over", caseId: "t02", action: "price_protect" });
}

function OwnerContinuationHarness() {
  const [game, setGame] = useState(ownerRejectedTrial);
  const run = game.trialRuns.find(({ scenarioId }) => scenarioId === "t02")!;
  const scenario = TRIAL_CASES.find(({ id }) => id === "t02")!;
  return (
    <ServiceFlowWorkspace
      title="测试工作台"
      intro="测试老板首个方案被拒绝后继续处理"
      runs={[run]}
      scenarios={[scenario]}
      notebook={game.notebook}
      onTakeOver={() => undefined}
      onRecover={(caseId, action, correctionAnchor, ownerReply, verificationState) => setGame((current) => gameReducer(current, {
        type: "recover_case",
        caseId,
        action,
        correctionAnchor,
        ownerReply,
        verificationState,
      }))}
      getTakeoverAvailability={(caseId, action) => takeoverAvailability(game, caseId, action)}
      getRecoveryAvailability={(caseId, action) => takeoverAvailability(game, caseId, action, true)}
      onSaveExperience={() => undefined}
      onFinish={() => undefined}
    />
  );
}

function reviewChecksTrial(): V04GameState {
  let game = gameReducer(createGame("review-checks"), { type: "start" });
  game = gameReducer(game, { type: "skip_guided_teaching", caseId: "t01" });
  game = gameReducer(game, { type: "skip_guided_teaching", caseId: "t05" });
  return gameReducer(game, { type: "take_over", caseId: "t03", action: "price_protect" });
}

function ReviewChecksHarness() {
  const [game, setGame] = useState(reviewChecksTrial);
  const run = game.trialRuns.find(({ scenarioId }) => scenarioId === "t03")!;
  const scenario = TRIAL_CASES.find(({ id }) => id === "t03")!;
  return (
    <ServiceFlowWorkspace
      title="测试工作台"
      intro="测试复盘核对项"
      runs={[run]}
      scenarios={[scenario]}
      notebook={game.notebook}
      onTakeOver={() => undefined}
      onRecover={() => undefined}
      getTakeoverAvailability={(caseId, action) => takeoverAvailability(game, caseId, action)}
      getRecoveryAvailability={(caseId, action) => takeoverAvailability(game, caseId, action, true)}
      onSaveExperience={(caseId, requiredChecks) => setGame((current) => gameReducer(current, {
        type: "save_review_experience",
        caseId,
        requiredChecks,
      }))}
      onFinish={() => undefined}
    />
  );
}

afterEach(cleanup);

function NaturalInvestigationHarness() {
  const spec = verificationSpecFor("t02")!;
  const [state, setState] = useState<VerificationState>(initialVerification);
  return (
    <VerificationWorkbench
      spec={spec}
      state={state}
      onChange={(updater) => setState((current) => updater(current))}
    />
  );
}

function SuggestedReplyHarness() {
  const spec = verificationSpecFor("t02")!;
  const [state, setState] = useState<VerificationState>(initialVerification);
  return (
    <VerificationWorkbench
      spec={spec}
      state={state}
      onChange={(updater) => setState((current) => updater(current))}
      suggestedReplies={[{
        reply: "我先核对订单版本和当前已经提交的材料。",
        purpose: "避免在事实不足时提前承诺最终方案。",
      }]}
    />
  );
}

describe("natural investigation workbench", () => {
  it("keeps service history as a peer of customer information", () => {
    render(<NaturalInvestigationHarness />);
    const desk = screen.getByRole("region", { name: "调查与资料" });

    fireEvent.click(within(desk).getByRole("tab", { name: /客户信息/ }));
    expect(within(desk).getByText("基本信息")).toBeTruthy();
    expect(within(desk).queryByText("历史沟通与服务记录")).toBeNull();

    fireEvent.click(within(desk).getByRole("tab", { name: /服务记录/ }));
    expect(within(desk).getByRole("region", { name: "历史沟通与服务记录" })).toBeTruthy();
    expect(within(desk).getByText("当前账号没有历史售后工单，本次为首次记录。")).toBeTruthy();
  });

  it("uses caller-provided current-turn replies when supplied", () => {
    render(<SuggestedReplyHarness />);

    expect(screen.getByText("我先核对订单版本和当前已经提交的材料。")).toBeTruthy();
    expect(screen.getByText("避免在事实不足时提前承诺最终方案。")).toBeTruthy();
    expect(screen.queryByText("收到，我先核对这笔订单和现有材料，再给您明确的处理方案。")).toBeNull();
  });

  it("offers real investigation and source citation without verification tasks", () => {
    render(<NaturalInvestigationHarness />);

    const desk = screen.getByRole("region", { name: "调查与资料" });
    expect(within(desk).getByRole("tablist", { name: "公司后台栏目" })).toBeTruthy();
    expect(within(desk).getByRole("tab", { name: /客户信息/ })).toBeTruthy();
    expect(within(desk).getByRole("tab", { name: /订单信息/ })).toBeTruthy();
    expect(within(desk).queryByText("本单核验项")).toBeNull();
    expect(within(desk).queryByText("支持陈述")).toBeNull();
    expect(within(desk).queryByText("信息不一致")).toBeNull();
    expect(within(desk).queryByText("证据不足")).toBeNull();
    expect(within(desk).queryByRole("region", { name: "核验记录" })).toBeNull();

    fireEvent.click(within(desk).getByRole("tab", { name: /订单信息/ }));
    expect(within(desk).getByRole("button", { name: /查询背标序列号的激活状态/ })).toBeTruthy();
    const materials = within(desk).getByRole("group", { name: "订单信息记录" });
    fireEvent.click(within(materials).getAllByRole("button")[0]);
    expect(within(desk).getAllByRole("button", { name: /引用这项记录/ }).length).toBeGreaterThan(0);
  });

  it("keeps generic Buds records scoped to the current case without authored conclusions", () => {
    const scenario = TRIAL_CASES.find(({ id }) => id === "t05")!;
    const spec = verificationSpecForScenario(scenario);
    const serialized = JSON.stringify(spec);

    expect(serialized).toContain("Buds");
    expect(serialized).not.toContain("门厚");
    expect(serialized).not.toContain("核对要点");
  });
});

describe("review teaching checks", () => {
  it("can uncheck an authored item and save without crashing", () => {
    render(<ReviewChecksHarness />);
    fireEvent.click(screen.getByRole("button", { name: "立即显示本单" }));

    const teaching = screen.getByRole("region", { name: "欧拉询问如何自动处理同类订单" });
    const checkbox = within(teaching).getByRole("checkbox", { name: "主板没有腐蚀" });
    expect((checkbox as HTMLInputElement).checked).toBe(true);
    fireEvent.click(checkbox);
    expect((checkbox as HTMLInputElement).checked).toBe(false);
    fireEvent.click(within(teaching).getByRole("button", { name: "写进小本本" }));

    expect(screen.queryByRole("region", { name: "欧拉询问如何自动处理同类订单" }))
      .toBeNull();
  });
});

function citeWorkbenchClauses(desk: HTMLElement, clauses: readonly string[]) {
  expect(within(desk).queryByRole("navigation", { name: "手册条款目录" })).toBeNull();
  expect(within(desk).queryByRole("region", { name: "凌讯售后服务手册" })).toBeNull();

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

function sendNaturalReply(reply: string) {
  const input = screen.getByRole("textbox", { name: /回复$/ });
  fireEvent.change(input, { target: { value: reply } });
  fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
  expect(screen.getByText(reply)).toBeTruthy();
}

describe("live customer recovery", () => {
  it("lets the owner anchor a bad reply, recheck evidence and continue the same chat", () => {
    render(<RecoveryHarness />);
    fireEvent.click(screen.getByRole("button", { name: "立即显示本单" }));

    expect(screen.getAllByText("客户拒绝方案，待继续处理").length).toBeGreaterThan(0);
    expect(screen.queryByText(/匹配到经验/)).toBeNull();
    expect(screen.queryByText(/浸液标争议要核对/)).toBeNull();
    expect(screen.getByRole("region", { name: "老板纠正欧拉并继续处理" })).toBeTruthy();
    const badReply = screen.getByRole("button", {
      name: "我先按照片里的旧机 IMEI 补一条数据线。",
    });
    fireEvent.click(badReply);

    const desk = screen.getByRole("region", { name: "调查与资料" });
    expect(screen.queryByRole("group", { name: "订单调查材料" })).toBeNull();
    fireEvent.click(within(desk).getByRole("tab", { name: /订单操作/ }));
    const recover = within(desk).getByRole("button", { name: /核验或远程指导/ });
    expect(recover.hasAttribute("disabled")).toBe(false);
    const reply = "我先按 IMEI 对齐两台 X7 和订单，再给缺件的新机补发正确接口的数据线。";
    sendNaturalReply(reply);
    expect(recover.hasAttribute("disabled")).toBe(false);
    fireEvent.click(recover);
    fireEvent.click(within(desk).getByRole("button", { name: "确认并执行" }));
    fireEvent.click(screen.getByRole("button", { name: "立即显示本单" }));

    const chat = screen.getByRole("region", { name: "孙乐彤实时售后会话" });
    expect(within(chat).getByText("老板指出问题并接管会话，开始重新处理")).toBeTruthy();
    expect(within(chat).getByText(reply.normalize("NFKC"))).toBeTruthy();
    expect(within(chat).getByText(
      "对上了，我手里这台是 1965。新数据线收到后已经能快充。",
    )).toBeTruthy();
    expect(screen.getAllByText("问题已补救，但已产生二次售后").length).toBeGreaterThan(0);
    expect(screen.getByRole("region", { name: "欧拉询问如何自动处理同类订单" })).toBeTruthy();
  });

  it("continues an owner-run conversation until the customer accepts a workable solution", () => {
    render(<OwnerContinuationHarness />);
    fireEvent.click(screen.getByRole("button", { name: "立即显示本单" }));

    expect(screen.getAllByText("客户拒绝方案，待继续处理").length).toBeGreaterThan(0);
    const continuation = screen.getByRole("region", { name: "客户拒绝后继续处理" });
    expect(within(continuation).getByText("客户还没接受，继续处理")).toBeTruthy();
    expect(within(continuation).getByText(
      "我缺的不是这 50 元。课程资料装不下，明天下午我必须拿到 256G。",
    )).toBeTruthy();

    const desk = within(continuation).getByRole("region", { name: "调查与资料" });
    fireEvent.click(within(desk).getByRole("tab", { name: /订单操作/ }));
    const continueButton = within(desk).getByRole("button", { name: /补发配件或重新发货/ });
    expect(continueButton.hasAttribute("disabled")).toBe(false);
    const reply = "订单是 256G，背标是 128G，设备未激活；我会同步召回错件并加急发出正确容量。";
    sendNaturalReply(reply);
    expect(continueButton.hasAttribute("disabled")).toBe(false);
    fireEvent.click(continueButton);
    fireEvent.click(within(desk).getByRole("button", { name: "确认并执行" }));
    fireEvent.click(screen.getByRole("button", { name: "立即显示本单" }));

    const chat = screen.getByRole("region", { name: "周启明实时售后会话" });
    expect(within(chat).getByText("客户拒绝上一方案，老板继续处理")).toBeTruthy();
    expect(within(chat).getByText(reply.normalize("NFKC"))).toBeTruthy();
    expect(within(chat).getByText(
      "好，只要明天下午上课前能收到。旧机我按取件短信交回。",
    )).toBeTruthy();
    expect(screen.getAllByText("问题已补救，但已产生二次售后").length).toBeGreaterThan(0);
    expect(screen.queryByRole("region", { name: "客户拒绝后继续处理" })).toBeNull();
    expect(screen.getByRole("region", { name: "欧拉询问如何自动处理同类订单" })).toBeTruthy();
  });
});
