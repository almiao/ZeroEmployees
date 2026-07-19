// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { createGame, gameReducer, takeoverAvailability, type V04GameState } from "./game";
import { TRIAL_CASES } from "./scenarios";
import { ServiceFlowWorkspace } from "./ServiceFlowWorkspace";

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
      onRecover={(caseId, action, correctionAnchor) => setGame((current) => gameReducer(current, {
        type: "recover_case",
        caseId,
        action,
        correctionAnchor,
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
      onRecover={(caseId, action, correctionAnchor) => setGame((current) => gameReducer(current, {
        type: "recover_case",
        caseId,
        action,
        correctionAnchor,
      }))}
      getTakeoverAvailability={(caseId, action) => takeoverAvailability(game, caseId, action)}
      getRecoveryAvailability={(caseId, action) => takeoverAvailability(game, caseId, action, true)}
      onSaveExperience={() => undefined}
      onFinish={() => undefined}
    />
  );
}

afterEach(cleanup);

describe("live customer recovery", () => {
  it("lets the owner anchor a bad reply, recheck evidence and continue the same chat", () => {
    render(<RecoveryHarness />);
    fireEvent.click(screen.getByRole("button", { name: "立即显示本单" }));

    expect(screen.getAllByText("客户拒绝方案，待继续处理").length).toBeGreaterThan(0);
    expect(screen.getByRole("region", { name: "老板纠正欧拉并继续处理" })).toBeTruthy();
    const badReply = screen.getByRole("button", {
      name: "我先按照片里的旧机序列号补一只遥控器。",
    });
    fireEvent.click(badReply);

    const evidence = screen.getByRole("group", { name: "订单核验材料" });
    const recover = screen.getByRole("button", { name: /核对订单与证据/ });
    expect(recover.hasAttribute("disabled")).toBe(true);
    for (const button of within(evidence).getAllByRole("button")) fireEvent.click(button);
    expect(recover.hasAttribute("disabled")).toBe(false);
    fireEvent.click(recover);
    fireEvent.click(screen.getByRole("button", { name: "立即显示本单" }));

    const chat = screen.getByRole("region", { name: "孙乐彤实时售后会话" });
    expect(within(chat).getByText("老板指出问题并接管会话，开始重新处理")).toBeTruthy();
    expect(within(chat).getByText(
      "先按绑定记录把三台信息对齐，确认客厅新机末四位 1965 缺遥控器，再补对应版本。",
    )).toBeTruthy();
    expect(within(chat).getByText(
      "对上了，客厅这台是 1965。新遥控器收到后已经能配对。",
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

    const evidence = within(continuation).getByRole("group", { name: "订单核验材料" });
    const continueButton = within(continuation).getByRole("button", { name: /召回错件并重新发货/ });
    expect(continueButton.hasAttribute("disabled")).toBe(true);
    for (const button of within(evidence).getAllByRole("button")) fireEvent.click(button);
    fireEvent.click(continueButton);
    fireEvent.click(screen.getByRole("button", { name: "立即显示本单" }));

    const chat = screen.getByRole("region", { name: "周启明实时售后会话" });
    expect(within(chat).getByText("客户拒绝上一方案，老板继续处理")).toBeTruthy();
    expect(within(chat).getByText(
      "确认仓库错发了 128G，设备也没有激活。我现在同步召回错件并加急发出 256G。",
    )).toBeTruthy();
    expect(within(chat).getByText(
      "好，只要明天下午上课前能收到。旧机我按取件短信交回。",
    )).toBeTruthy();
    expect(screen.getAllByText("问题已补救，但已产生二次售后").length).toBeGreaterThan(0);
    expect(screen.queryByRole("region", { name: "客户拒绝后继续处理" })).toBeNull();
    expect(screen.getByRole("region", { name: "欧拉询问如何自动处理同类订单" })).toBeTruthy();
  });
});
