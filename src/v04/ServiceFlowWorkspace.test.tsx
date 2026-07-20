// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { createGame, gameReducer, takeoverAvailability, type V04GameState } from "./game";
import { TRIAL_CASES } from "./scenarios";
import { ServiceFlowWorkspace } from "./ServiceFlowWorkspace";
import { VerificationWorkbench } from "./VerificationWorkbench";
import { initialVerification, type VerificationState } from "./verification";
import { verificationSpecFor } from "./verificationContent";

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

describe("natural investigation workbench", () => {
  it("offers real investigation and source citation without verification tasks", () => {
    render(<NaturalInvestigationHarness />);

    const desk = screen.getByRole("region", { name: "调查与资料" });
    expect(within(desk).getByRole("button", { name: /查询背标序列号的激活状态/ })).toBeTruthy();
    expect(within(desk).getByRole("group", { name: "订单原始件" })).toBeTruthy();
    expect(within(desk).queryByText("本单核验项")).toBeNull();
    expect(within(desk).queryByText("支持陈述")).toBeNull();
    expect(within(desk).queryByText("信息不一致")).toBeNull();
    expect(within(desk).queryByText("证据不足")).toBeNull();
    expect(within(desk).queryByRole("region", { name: "核验记录" })).toBeNull();

    const materials = within(desk).getByRole("group", { name: "订单原始件" });
    fireEvent.click(within(materials).getAllByRole("button")[0]);
    expect(within(desk).getAllByRole("button", { name: /引用这项记录/ }).length).toBeGreaterThan(0);
  });
});

function citeWorkbenchClauses(desk: HTMLElement, clauses: readonly string[]) {
  expect(within(desk).queryByRole("navigation", { name: "手册条款目录" })).toBeNull();
  expect(within(desk).queryByRole("region", { name: "澜川售后服务手册" })).toBeNull();

  fireEvent.click(within(desk).getByRole("button", { name: "为本单引用条款" }));
  const manual = screen.getByRole("dialog");
  for (const clause of clauses) {
    fireEvent.click(within(manual).getByRole("button", {
      name: new RegExp(`^${clause.replace(".", "\\.")}`),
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
    expect(screen.getByRole("region", { name: "老板纠正欧拉并继续处理" })).toBeTruthy();
    const badReply = screen.getByRole("button", {
      name: "我先按照片里的旧机 IMEI 补一条数据线。",
    });
    fireEvent.click(badReply);

    const evidence = screen.getByRole("group", { name: "订单调查材料" });
    const recover = screen.getByRole("button", { name: /核对订单与证据/ });
    expect(recover.hasAttribute("disabled")).toBe(true);
    for (const button of within(evidence).getAllByRole("button")) fireEvent.click(button);
    expect(recover.hasAttribute("disabled")).toBe(true);
    const reply = "我先按 IMEI 对齐两台 X7 和订单，再给缺件的新机补发正确接口的数据线。";
    sendNaturalReply(reply);
    expect(recover.hasAttribute("disabled")).toBe(false);
    fireEvent.click(recover);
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

    const continueButton = within(continuation).getByRole("button", { name: /召回错件并重新发货/ });
    expect(continueButton.hasAttribute("disabled")).toBe(true);
    const reply = "订单是 256G，背标是 128G，设备未激活；我会同步召回错件并加急发出正确容量。";
    sendNaturalReply(reply);
    expect(continueButton.hasAttribute("disabled")).toBe(false);
    fireEvent.click(continueButton);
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
