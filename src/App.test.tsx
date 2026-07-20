// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("production app entry", () => {
  it("launches the V0.4 aftersales outsourcing contract by default", () => {
    render(<App />);

    expect(screen.getByRole("heading", {
      name: "澜川科技把旗舰手机售后交给了你",
    })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "合同进度" })).toBeTruthy();
    expect(screen.queryByText("数字员工验证场")).toBeNull();
  });
});
