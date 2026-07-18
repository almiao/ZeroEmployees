// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { V04App } from "./V04App";

afterEach(cleanup);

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

    expect(screen.getByText("试运营 1/8")).toBeTruthy();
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
