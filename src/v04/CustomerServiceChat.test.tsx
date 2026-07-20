// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { CustomerServiceChat, type CustomerServiceComposer } from "./CustomerServiceChat";
import type { CustomerServiceLine } from "./types";

const LINES: readonly CustomerServiceLine[] = [
  {
    speaker: "customer",
    text: "手机刚签收，边框有两道划痕。",
    attachments: [{ kind: "image", label: "边框照片", detail: "拍摄于签收后 20 分钟" }],
  },
  { speaker: "vera", text: "我先核对订单和照片。" },
];

function renderChat(options: {
  readonly composer?: CustomerServiceComposer;
  readonly selectedAgentLine?: string | null;
  readonly onSelectAgentLine?: (line: string) => void;
} = {}) {
  return render(
    <CustomerServiceChat
      customer="许芸"
      subject="手机边框划痕"
      agentLabel="欧拉"
      composerLabel="你"
      lines={LINES}
      status="接待中"
      ariaLabel="许芸售后会话"
      footerNote="请先说明你的判断"
      selectableAgentLines={["我先核对订单和照片。"]}
      {...options}
    />,
  );
}

afterEach(cleanup);

describe("CustomerServiceChat", () => {
  it("preserves the read-only footer, messages, attachments, and correction selection", () => {
    const onSelectAgentLine = vi.fn();
    renderChat({ onSelectAgentLine });

    const chat = screen.getByRole("region", { name: "许芸售后会话" });
    expect(within(chat).queryByRole("textbox")).toBeNull();
    expect(within(chat).queryByRole("button", { name: "发送" })).toBeNull();
    expect(within(chat).getByText("请先说明你的判断")).toBeTruthy();
    expect(within(chat).getByText("边框照片")).toBeTruthy();
    expect(within(chat).getByText("拍摄于签收后 20 分钟")).toBeTruthy();

    const correctable = within(chat).getByRole("button", { name: "我先核对订单和照片。" });
    expect(correctable.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(correctable);
    expect(onSelectAgentLine).toHaveBeenCalledWith("我先核对订单和照片。");
  });

  it("renders an accessible controlled composer with hint, error, and max length", () => {
    const onChange = vi.fn();
    renderChat({
      composer: {
        value: "需要补充说明",
        placeholder: "回复客户",
        error: "请不要包含订单外的个人信息",
        maxLength: 120,
        onChange,
        onSubmit: vi.fn(),
      },
    });

    const textbox = screen.getByRole("textbox", { name: "你回复" });
    expect(textbox.getAttribute("placeholder")).toBe("回复客户");
    expect(textbox.getAttribute("maxlength")).toBe("120");
    expect(textbox.getAttribute("aria-invalid")).toBe("true");
    const describedBy = textbox.getAttribute("aria-describedby") ?? "";
    expect(describedBy.split(" ")).toHaveLength(2);
    expect(screen.getByText("请先说明你的判断").id).toBe(describedBy.split(" ")[0]);
    expect(screen.getByRole("alert").textContent).toBe("请不要包含订单外的个人信息");

    fireEvent.change(textbox, { target: { value: "更新后的回复" } });
    expect(onChange).toHaveBeenCalledWith("更新后的回复");
  });

  it("blocks blank and disabled submissions", () => {
    const onSubmit = vi.fn();
    const { rerender } = render(
      <CustomerServiceChat
        customer="许芸"
        subject="手机边框划痕"
        agentLabel="欧拉"
        lines={LINES}
        status="接待中"
        ariaLabel="许芸售后会话"
        footerNote="请回复"
        composer={{ value: "  \n ", onChange: vi.fn(), onSubmit }}
      />,
    );

    const blankSend = screen.getByRole("button", { name: "发送" });
    expect(blankSend.hasAttribute("disabled")).toBe(true);
    fireEvent.submit(blankSend.closest("form")!);
    expect(onSubmit).not.toHaveBeenCalled();

    rerender(
      <CustomerServiceChat
        customer="许芸"
        subject="手机边框划痕"
        agentLabel="欧拉"
        lines={LINES}
        status="接待中"
        ariaLabel="许芸售后会话"
        footerNote="请回复"
        composer={{ value: "有效回复", disabled: true, onChange: vi.fn(), onSubmit }}
      />,
    );
    expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "发送" }).hasAttribute("disabled")).toBe(true);
    fireEvent.submit(screen.getByRole("button", { name: "发送" }).closest("form")!);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits with Enter, keeps Shift+Enter for a newline, and leaves clearing to the parent", () => {
    const onSubmit = vi.fn();

    function Harness() {
      const [value, setValue] = useState("我先核对订单和照片");
      return (
        <CustomerServiceChat
          customer="许芸"
          subject="手机边框划痕"
          agentLabel="欧拉"
          composerLabel="你"
          lines={LINES}
          status="接待中"
          ariaLabel="许芸售后会话"
          footerNote="Enter 发送，Shift+Enter 换行"
          composer={{ value, onChange: setValue, onSubmit }}
        />
      );
    }

    render(<Harness />);
    const textbox = screen.getByRole("textbox", { name: "你回复" });

    const shiftEnterAllowed = fireEvent.keyDown(textbox, { key: "Enter", shiftKey: true });
    expect(shiftEnterAllowed).toBe(true);
    expect(onSubmit).not.toHaveBeenCalled();

    const enterAllowed = fireEvent.keyDown(textbox, { key: "Enter" });
    expect(enterAllowed).toBe(false);
    expect(onSubmit).toHaveBeenCalledWith("我先核对订单和照片");
    expect((textbox as HTMLTextAreaElement).value).toBe("我先核对订单和照片");

    fireEvent.click(screen.getByRole("button", { name: "发送" }));
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("clears only when the controlling parent clears after submission", () => {
    function ClearingHarness() {
      const [value, setValue] = useState("安排补发前先确认型号");
      return (
        <CustomerServiceChat
          customer="许芸"
          subject="手机边框划痕"
          agentLabel="欧拉"
          lines={LINES}
          status="接待中"
          ariaLabel="许芸售后会话"
          footerNote="请回复"
          composer={{
            value,
            onChange: setValue,
            onSubmit: () => setValue(""),
          }}
        />
      );
    }

    render(<ClearingHarness />);
    fireEvent.click(screen.getByRole("button", { name: "发送" }));
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("");
    expect(screen.getByRole("button", { name: "发送" }).hasAttribute("disabled")).toBe(true);
  });
});
