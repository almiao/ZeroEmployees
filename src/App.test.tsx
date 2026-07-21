// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("production app entry", () => {
  it("launches the V0.5 shift console by default", () => {
    render(<App />);

    expect(screen.getByRole("heading", {
      name: "澜川售后 · 早班控制台",
    })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "本班次经营指标" })).toBeNull();
    expect(screen.queryByText("当前交付利润")).toBeNull();
    expect(screen.queryByText("老板注意力")).toBeNull();
    expect(screen.queryByText("欧拉已省")).toBeNull();
    expect(screen.queryByText(/^SLA$/)).toBeNull();
    for (const label of ["当前队列", "最近 SLA", "老板状态", "欧拉后台", "当前风险"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.queryByText("澜川科技把旗舰手机售后交给了你")).toBeNull();
    expect(screen.queryByText("即将进入的新工单")).toBeNull();
    expect(screen.queryByText(/稍后进入/)).toBeNull();
    expect(screen.queryByText(/0\s*\/\s*1/)).toBeNull();
    expect(screen.getByRole("region", { name: "客户会话" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "公司处理后台" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /订单信息/ })).toBeTruthy();
    expect(screen.queryByText("建议处置")).toBeNull();
    expect(screen.queryByRole("button", { name: /补发配件.*预算/ })).toBeNull();
  });

  it("reveals the authored customer response only after the matching follow-up", async () => {
    render(<App />);

    expect(screen.queryByText(/数据线在附件袋里/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /请客户补拍整套包装与盒贴/ }));

    expect((await screen.findAllByText(/数据线在附件袋里/)).length).toBeGreaterThan(0);
  });

  it("uses only revealed facts for a current-turn suggestion that can fill the composer", async () => {
    let requestedCase: { readonly facts: readonly { readonly id: string; readonly text: string }[] } | null = null;
    vi.stubGlobal("fetch", vi.fn(async (_input, init) => {
      const request = JSON.parse(String(init?.body));
      requestedCase = request.case;
      return new Response(JSON.stringify({
        inputHash: request.inputHash,
        model: "test-model",
        suggestion: {
          replyDraft: "我先核对订单版本和当前已经提交的材料。",
          replyPurpose: "避免在事实不足时提前承诺最终方案。",
          nextCheck: "核对订单版本与当前已提交照片。",
          manualClauseId: "3.1",
          citedFactIds: [request.case.facts[0].id],
        },
      }), { status: 200 });
    }));
    render(<App />);

    expect(screen.queryByRole("button", { name: "填入输入框" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "分析当前回合" }));

    expect(await screen.findByText("我先核对订单版本和当前已经提交的材料。")).toBeTruthy();
    expect(requestedCase).not.toBeNull();
    expect(JSON.stringify(requestedCase)).not.toContain("数据线在附件袋");
    fireEvent.click(screen.getByRole("button", { name: "填入输入框" }));
    await waitFor(() => expect((screen.getByRole("textbox", { name: "你回复" }) as HTMLTextAreaElement).value).toBe("我先核对订单版本和当前已经提交的材料。"));
  });
});
