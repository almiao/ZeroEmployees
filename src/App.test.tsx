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
  it("launches the V0.5 shift console by default", () => {
    render(<App />);

    expect(screen.getByRole("heading", {
      name: "澜川售后 · 早班控制台",
    })).toBeTruthy();
    expect(screen.getByRole("region", { name: "本班次经营指标" })).toBeTruthy();
    expect(screen.getByRole("complementary", { name: "欧拉副驾驶" })).toBeTruthy();
    expect(screen.queryByText("澜川科技把旗舰手机售后交给了你")).toBeNull();
  });
});
