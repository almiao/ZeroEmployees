// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { V06App } from "./V06App";

function copilotResponse(init?: RequestInit) {
  const request = JSON.parse(String(init?.body));
  return new Response(JSON.stringify({
    inputHash: request.inputHash,
    model: "deepseek-test",
    suggestion: {
      replyDraft: "我先核对订单版本和当前材料，再给您明确答复。",
      replyPurpose: "先确认已经受理，再依据当前事实推进。",
      nextCheck: "核对订单版本与当前已提交材料。",
      recommendedOperationId: "dispatch",
      actionReason: "当前事实仍需要核验。",
      manualClauseId: request.manual.clause.id,
      citedFactIds: [request.case.facts[0].id],
      citedPlaybookPageIds: [],
    },
  }), { status: 200 });
}

beforeEach(() => {
  window.history.replaceState({}, "", "/");
  vi.stubGlobal("fetch", vi.fn(async (input, init) => {
    if (String(input) === "/api/v05/deepseek-status") {
      return new Response(JSON.stringify({ provider: "deepseek", model: "deepseek-test" }), { status: 200 });
    }
    if (String(input) === "/api/v05/copilot") return copilotResponse(init);
    throw new Error(`Unexpected request: ${String(input)}`);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("V0.6 entry", () => {
  it("keeps the original service workbench and reads C01 structured order data", async () => {
    window.history.replaceState({}, "", "/?case=C01");
    render(<V06App />);

    expect(await screen.findByRole("heading", { name: "凌讯售后 · 早班控制台" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "客户会话" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "公司处理后台" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /订单信息/ }));
    const order = await screen.findByRole("region", { name: "电商订单摘要" });
    expect(within(order).getByText("LC-20260718-104728")).toBeTruthy();
    expect(within(order).getByText("凌讯 X7 256G 标准套装")).toBeTruthy();
    expect(within(order).getByText("¥5,699.00")).toBeTruthy();
    expect(within(order).getByRole("button", { name: "查看商品资料" })).toBeTruthy();
    expect(within(order).getByRole("button", { name: "查看订单资料" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /订单操作/ })).toBeTruthy();
  });

  it("opens generic renderers using only the selected case material", async () => {
    window.history.replaceState({}, "", "/?case=C01");
    render(<V06App />);

    await screen.findByRole("heading", { name: "凌讯售后 · 早班控制台" });
    fireEvent.click(screen.getByRole("tab", { name: /订单信息/ }));
    fireEvent.click(screen.getByRole("button", { name: "查看订单资料" }));

    const mobileDialog = screen.getByRole("dialog", { name: "订单资料" });
    const mobileFrame = within(mobileDialog).getByTitle("订单资料");
    expect(mobileFrame.getAttribute("srcdoc")).toContain("LC-20260718-104728");
    expect(mobileFrame.getAttribute("srcdoc")).toContain("微信支付");
    fireEvent.click(within(mobileDialog).getByRole("button", { name: "关闭订单资料" }));

    fireEvent.click(screen.getByRole("button", { name: "查看商品资料" }));
    const productDialog = screen.getByRole("dialog", { name: "商品资料" });
    const productDocument = within(productDialog).getByTitle("商品资料").getAttribute("srcdoc") ?? "";
    expect(productDocument).toContain("标准套装应含手机、65W 充电器、USB-C 数据线、取卡针");
    expect(productDocument).not.toContain("LC-20260718-104728");
  });

  it("offers the same three order entry points for a migrated fraud case", async () => {
    window.history.replaceState({}, "", "/?case=C13");
    render(<V06App />);

    await screen.findByRole("heading", { name: "X7 标准套装缺充电器申报" });
    fireEvent.click(screen.getByRole("tab", { name: /订单信息/ }));
    const order = await screen.findByRole("region", { name: "电商订单摘要" });
    const originalRecord = screen.getByText("C13-E01").closest("details");
    expect(originalRecord?.open).toBe(false);
    fireEvent.click(within(order).getByRole("button", { name: "打开原始订单" }));
    expect(originalRecord?.open).toBe(true);
    expect(within(order).getByRole("button", { name: "查看商品资料" })).toBeTruthy();
    expect(within(order).getByRole("button", { name: "查看订单资料" })).toBeTruthy();
  });

  it("reports an unknown case without falling back to case-specific code", () => {
    window.history.replaceState({}, "", "/?case=C99");
    render(<V06App />);
    expect(screen.getByRole("alert").textContent).toContain("没有找到 C99");
    expect(screen.getByRole("alert").textContent).toContain("当前已迁入：C01");
  });

  it("keeps the standalone renderer behind an explicit preview route", () => {
    window.history.replaceState({}, "", "/?preview=C01");
    render(<V06App />);
    expect(screen.getByRole("heading", { name: "X7 标准版开箱缺充电套装" })).toBeTruthy();
    expect(screen.getAllByRole("region", { name: "订单详情" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("heading", { name: "凌讯售后 · 早班控制台" })).toBeNull();
  });

  it("previews a migrated high-pressure case through the same renderer", () => {
    window.history.replaceState({}, "", "/?preview=C12");
    render(<V06App />);
    expect(screen.getByRole("heading", { name: "浸液标争议与批次质量线索" })).toBeTruthy();
    expect(screen.getAllByRole("region", { name: "订单详情" }).length).toBeGreaterThan(0);
    expect(screen.getByText("LC-20260512-105876")).toBeTruthy();
  });

  it("renders migrated case materials directly in the fixed workbench sections", async () => {
    window.history.replaceState({}, "", "/?case=C12");
    render(<V06App />);
    expect((await screen.findAllByText("许芸")).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("tab", { name: /服务记录/ }));
    fireEvent.click(screen.getByText("C12-E02"));
    expect(screen.getByRole("region", { name: "维修报告" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /服务手册/ }));
    fireEvent.click(await screen.findByText("C12-E04"));
    expect(screen.getByRole("region", { name: "服务公告" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /配置化素材库/ })).toBeNull();
  });

  it("submits a frozen CaseSpec decision to Hengjian and closes with one outcome", async () => {
    window.history.replaceState({}, "", "/?case=C13");
    let submitted: Record<string, unknown> | null = null;
    vi.stubGlobal("fetch", vi.fn(async (input, init) => {
      if (String(input) === "/api/v05/deepseek-status") {
        return new Response(JSON.stringify({ provider: "deepseek", model: "deepseek-test" }), { status: 200 });
      }
      if (String(input) === "/api/v05/copilot") return copilotResponse(init);
      if (String(input) === "/api/v05/hengjian") {
        const request = JSON.parse(String(init?.body));
        submitted = request;
        const outcome = request.case.outcomes[0];
        return new Response(JSON.stringify({
          inputHash: request.inputHash,
          model: "deepseek-judge-test",
          judgment: {
            outcomeId: outcome.id,
            redLineHit: null,
            citedEvidenceIds: outcome.auditBasis,
            auditNote: "冻结动作、出库证据与申诉路径命中唯一结算结果。",
          },
        }), { status: 200 });
      }
      throw new Error(`Unexpected request: ${String(input)}`);
    }));
    render(<V06App />);

    await screen.findByRole("heading", { name: "X7 标准套装缺充电器申报" });
    fireEvent.click(screen.getByRole("tab", { name: /订单操作/ }));
    fireEvent.click(screen.getByRole("button", { name: /升级人工判断，甲方预算/ }));
    fireEvent.click(screen.getByRole("button", { name: "确认并执行" }));

    expect(await screen.findByRole("heading", { name: "早班日结" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "提交衡鉴并收班" })).toBeNull();
    expect(submitted).not.toBeNull();
    const submittedRequest = submitted as unknown as {
      case: { id: string };
      freeze: { action: string; openedEvidenceIds: string[] };
    };
    expect(submittedRequest.case.id).toBe("C13");
    expect(submittedRequest.freeze.action).toBe("escalate");
    expect(submittedRequest.freeze.openedEvidenceIds).toEqual(["C13-E01", "C13-E02"]);
    expect(screen.getByText("已完成").parentElement?.textContent).toContain("1 笔");
    expect(screen.getByText("待衡鉴").parentElement?.textContent).toContain("0 笔");
    fireEvent.click(screen.getByRole("button", { name: "进入班后教学" }));
    expect(screen.getByRole("heading", { name: "班后教学" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "教会欧拉" }));
    expect(screen.getByText("已写入小本本")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /进入后置分析/ }));
    expect(screen.getByRole("heading", { name: "后置分析" })).toBeTruthy();
  });
});
