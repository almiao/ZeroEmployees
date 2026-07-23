// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

function copilotResponse(init?: RequestInit, replyDraft = "我先核对订单版本和当前材料，再给您明确答复。") {
  const request = JSON.parse(String(init?.body));
  return new Response(JSON.stringify({
    inputHash: request.inputHash,
    model: "deepseek-test",
    suggestion: {
      replyDraft,
      replyPurpose: "先确认已经受理，再依据当前事实推进。",
      nextCheck: "核对订单版本与当前已提交材料。",
      recommendedOperationId: "remote",
      actionReason: "当前事实仍需要核验，先选择标准核验动作。",
      manualClauseId: request.manual.clause.id,
      citedFactIds: [request.case.facts[0].id],
      citedPlaybookPageIds: [],
    },
  }), { status: 200 });
}

beforeEach(() => {
  window.history.replaceState({}, "", "/?version=v05");
  localStorage.clear();
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("production app entry", () => {
  it("blocks the shift until DeepSeek is configured and can recheck", async () => {
    let statusCalls = 0;
    vi.stubGlobal("fetch", vi.fn(async (input, init) => {
      if (String(input) === "/api/v05/copilot") return copilotResponse(init);
      if (String(input) === "/api/v05/deepseek-status") {
        statusCalls += 1;
        return statusCalls === 1
          ? new Response(JSON.stringify({ code: "not_configured" }), { status: 503 })
          : new Response(JSON.stringify({ provider: "deepseek", model: "deepseek-test" }), { status: 200 });
      }
      throw new Error("unexpected request");
    }));
    render(<App />);

    expect(await screen.findByRole("heading", { name: "DeepSeek 未就绪" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "凌讯售后 · 早班控制台" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "重新检查连接" }));
    expect(await screen.findByRole("heading", { name: "凌讯售后 · 早班控制台" })).toBeTruthy();
  });

  it("launches the V0.5 shift console only after DeepSeek is ready", async () => {
    render(<App />);

    expect(await screen.findByRole("heading", {
      name: "凌讯售后 · 早班控制台",
    })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "本班次经营指标" })).toBeNull();
    expect(screen.queryByText("当前交付利润")).toBeNull();
    expect(screen.queryByText("老板注意力")).toBeNull();
    expect(screen.queryByText("欧拉已省")).toBeNull();
    expect(screen.queryByText(/^SLA$/)).toBeNull();
    for (const label of ["当前队列", "最近 SLA", "老板状态", "欧拉后台", "当前风险"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.queryByText("凌讯科技把旗舰手机售后交给了你")).toBeNull();
    expect(screen.queryByText("即将进入的新工单")).toBeNull();
    expect(screen.queryByText(/稍后进入/)).toBeNull();
    expect(screen.queryByText(/0\s*\/\s*1/)).toBeNull();
    expect(screen.getByRole("region", { name: "客户会话" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "公司处理后台" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /订单信息/ })).toBeTruthy();
    expect(screen.queryByText("建议处置")).toBeNull();
    expect(screen.queryByRole("button", { name: /补发配件.*预算/ })).toBeNull();
  });

  it("does not expose authored customer follow-up buttons", async () => {
    render(<App />);

    await screen.findByRole("heading", { name: "凌讯售后 · 早班控制台" });
    expect(screen.queryByText(/数据线在附件袋里/)).toBeNull();
    expect(screen.queryByRole("button", { name: /请客户补拍整套包装与盒贴/ })).toBeNull();
  });

  it("uses only revealed facts for a current-turn suggestion that can be edited or sent directly", async () => {
    let requestedCase: { readonly facts: readonly { readonly id: string; readonly text: string }[] } | null = null;
    vi.stubGlobal("fetch", vi.fn(async (_input, init) => {
      if (String(_input) === "/api/v05/deepseek-status") {
        return new Response(JSON.stringify({ provider: "deepseek", model: "deepseek-test" }), { status: 200 });
      }
      if (String(_input) === "/api/v05/customer") {
        const request = JSON.parse(String(init?.body));
        return new Response(JSON.stringify({
          inputHash: request.inputHash,
          model: "test-customer-model",
          reply: { text: "好的，请核对后告诉我下一步怎么处理。" },
        }), { status: 200 });
      }
      const request = JSON.parse(String(init?.body));
      requestedCase = request.case;
      return new Response(JSON.stringify({
        inputHash: request.inputHash,
        model: "test-model",
        suggestion: {
          replyDraft: "我先核对订单版本和当前已经提交的材料。",
          replyPurpose: "避免在事实不足时提前承诺最终方案。",
          nextCheck: "核对订单版本与当前已提交照片。",
          recommendedOperationId: "dispatch",
          actionReason: "当前缺件陈述支持把补件作为候选，但仍需核对现有照片。",
          manualClauseId: "3.1",
          citedFactIds: [request.case.facts[0].id],
          citedPlaybookPageIds: [],
        },
      }), { status: 200 });
    }));
    render(<App />);

    await screen.findByRole("heading", { name: "凌讯售后 · 早班控制台" });
    expect(await screen.findByText("我先核对订单版本和当前已经提交的材料。")).toBeTruthy();
    const assistantPanel = screen.getByRole("heading", { name: "欧拉助手" }).closest("section");
    const summary = screen.getByRole("region", { name: "欧拉本轮建议" });
    expect(assistantPanel?.contains(summary)).toBe(true);
    expect(requestedCase).not.toBeNull();
    expect(JSON.stringify(requestedCase)).not.toContain("数据线在附件袋");
    expect(screen.queryByRole("button", { name: "推荐合适" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "编辑回复" }));
    await waitFor(() => expect((screen.getByRole("textbox", { name: "你回复" }) as HTMLTextAreaElement).value).toBe("我先核对订单版本和当前已经提交的材料。"));
    fireEvent.click(screen.getByRole("button", { name: "直接回复" }));
    expect(await screen.findByText("好的，请核对后告诉我下一步怎么处理。")).toBeTruthy();
  });

  it("regenerates the current reply from a problem described in the dialog", async () => {
    let copilotCalls = 0;
    let receivedFeedback: string | null = null;
    let previousReply: string | null = null;
    vi.stubGlobal("fetch", vi.fn(async (input, init) => {
      if (String(input) === "/api/v05/deepseek-status") {
        return new Response(JSON.stringify({ provider: "deepseek", model: "deepseek-test" }), { status: 200 });
      }
      const request = JSON.parse(String(init?.body));
      copilotCalls += 1;
      receivedFeedback = request.turn.replyFeedback;
      previousReply = request.turn.previousReply;
      return copilotResponse(
        init,
        copilotCalls === 1
          ? "请重新提供一张开箱照片。"
          : "我会先使用您已经提交的开箱照片核对，不需要重复上传。",
      );
    }));
    render(<App />);

    expect(await screen.findByText("请重新提供一张开箱照片。")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "指出这条回复有问题" }));
    const dialog = screen.getByRole("dialog", { name: "这条回复哪里需要改？" });
    const feedback = within(dialog).getByRole("textbox", { name: "问题描述" });
    fireEvent.change(feedback, { target: { value: "不要重复索取已经提交的照片。" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "重新生成回复" }));

    expect(await screen.findByText("我会先使用您已经提交的开箱照片核对，不需要重复上传。")).toBeTruthy();
    expect(receivedFeedback).toBe("不要重复索取已经提交的照片。");
    expect(previousReply).toBe("请重新提供一张开箱照片。");
  });

  it("lets the owner select every order operation without opening prerequisite material", async () => {
    render(<App />);

    await screen.findByRole("heading", { name: "凌讯售后 · 早班控制台" });
    fireEvent.click(screen.getByRole("tab", { name: /订单操作/ }));
    const dispatch = screen.getByRole("button", { name: /补发配件或重新发货，甲方预算/ });
    expect(dispatch.hasAttribute("disabled")).toBe(false);
    fireEvent.click(dispatch);
    expect(screen.getByRole("button", { name: "确认并执行" }).hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "确认并执行" }));
    fireEvent.click(screen.getByRole("button", { name: /X7 256G 错发 128G/ }));
    expect(screen.getByRole("tab", { name: "欧拉助手" }).getAttribute("aria-selected")).toBe("true");
  });

  it("gets a natural-language customer reply from the role-bounded customer endpoint", async () => {
    let customerRequest: Record<string, unknown> | null = null;
    let copilotCalls = 0;
    vi.stubGlobal("fetch", vi.fn(async (input, init) => {
      if (String(input) === "/api/v05/deepseek-status") {
        return new Response(JSON.stringify({ provider: "deepseek", model: "deepseek-test" }), { status: 200 });
      }
      if (String(input) === "/api/v05/copilot") {
        copilotCalls += 1;
        return copilotResponse(init, copilotCalls === 1 ? "这是首轮自动建议。" : "这是客户回复后的自动建议。");
      }
      expect(String(input)).toBe("/api/v05/customer");
      const request = JSON.parse(String(init?.body));
      customerRequest = request;
      return new Response(JSON.stringify({
        inputHash: request.inputHash,
        model: "test-customer-model",
        reply: { text: "上下两层纸托和附件袋都翻过了，还是没有看到充电头和线。" },
      }), { status: 200 });
    }));
    render(<App />);

    await screen.findByRole("heading", { name: "凌讯售后 · 早班控制台" });
    expect(await screen.findByText("这是首轮自动建议。")).toBeTruthy();
    const textbox = screen.getByRole("textbox", { name: "你回复" });
    fireEvent.change(textbox, { target: { value: "包装的上下层和附件袋都检查了吗？" } });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));

    expect(await screen.findByText("上下两层纸托和附件袋都翻过了，还是没有看到充电头和线。")).toBeTruthy();
    expect(customerRequest).not.toBeNull();
    expect(Object.keys(customerRequest!)).toEqual(["inputHash", "environment", "customer", "conversation"]);
    expect(JSON.stringify(customerRequest)).not.toContain("manual");
    expect(JSON.stringify(customerRequest)).not.toContain("playbook");
    expect(await screen.findByText("这是客户回复后的自动建议。")).toBeTruthy();
    expect(copilotCalls).toBe(2);
  });

  it("stops the customer turn on DeepSeek failure instead of using an authored reply", async () => {
    let customerCalls = 0;
    vi.stubGlobal("fetch", vi.fn(async (input, init) => {
      if (String(input) === "/api/v05/deepseek-status") {
        return new Response(JSON.stringify({ provider: "deepseek", model: "deepseek-test" }), { status: 200 });
      }
      if (String(input) === "/api/v05/copilot") return copilotResponse(init);
      customerCalls += 1;
      if (customerCalls === 1) {
        return new Response(JSON.stringify({ code: "upstream_error" }), { status: 502 });
      }
      const request = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({
        inputHash: request.inputHash,
        model: "deepseek-test",
        reply: { text: "我重新检查过了，附件袋里只有数据线，充电头槽位还是空的。" },
      }), { status: 200 });
    }));
    render(<App />);
    await screen.findByRole("heading", { name: "凌讯售后 · 早班控制台" });
    await screen.findByText("我先核对订单版本和当前材料，再给您明确答复。");

    fireEvent.change(screen.getByRole("textbox", { name: "你回复" }), { target: { value: "请再检查一次附件袋。" } });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));
    expect((await screen.findByRole("alert")).textContent).toContain("DeepSeek 服务暂时不可用");
    expect(screen.queryByText(/数据线在附件袋里，只有充电器槽位为空/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "重新生成客户回复" }));
    expect(await screen.findByText("我重新检查过了，附件袋里只有数据线，充电头槽位还是空的。")).toBeTruthy();
  });
});
