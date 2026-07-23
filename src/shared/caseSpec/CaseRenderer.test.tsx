// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { C01 } from "./cases/C01";
import { CaseRenderer } from "./CaseRenderer";
import { defineCaseSpec } from "./validate";
import type { CaseSpec } from "./types";
import { MaterialRenderer } from "./MaterialRenderer";

afterEach(cleanup);

describe("generic case runtime", () => {
  it("renders C01 and its required order from one CaseSpec", () => {
    render(<CaseRenderer caseSpec={C01} />);

    expect(screen.getByRole("heading", { name: "X7 标准版开箱缺充电套装" })).toBeTruthy();
    const order = screen.getAllByRole("region", { name: "订单详情" })[0];
    expect(order).toBeTruthy();
    expect(within(order).getByText("LC-20260718-104728")).toBeTruthy();
    expect(within(order).getByText("澜川 X7 256G 标准套装")).toBeTruthy();
    expect(within(order).getByText("LC-X7-256-STD-OBS")).toBeTruthy();
    expect(within(order).getByText("¥5,699.00")).toBeTruthy();
    expect(within(order).getByText("标准套装（含 65W 充电器、USB-C 数据线）")).toBeTruthy();
    expect(screen.getByText("3 / 7")).toBeTruthy();
    expect(screen.queryByText("C01-E04")).toBeNull();
  });

  it("lets runtime visibility select evidence without exposing author-only fields", () => {
    const { container } = render(<CaseRenderer caseSpec={C01} visibleEvidenceIds={["C01-E01"]} />);

    expect(screen.getByText("C01-E01")).toBeTruthy();
    expect(screen.queryByText("C01-E02")).toBeNull();
    expect(screen.getByText("1 / 7")).toBeTruthy();
    expect(container.textContent).not.toContain(C01.truth);
    expect(container.textContent).not.toContain(C01.settlement.outcomes[0].match);
  });

  it("rejects a case with no order at the shared data boundary", () => {
    const invalid = { ...C01, id: "BROKEN", orders: [] } as unknown as CaseSpec;
    expect(() => defineCaseSpec(invalid)).toThrow("BROKEN.orders 至少需要一笔订单");
  });

  it("rejects a material view that does not belong to its configured template", () => {
    const invalid = {
      ...C01,
      opening: {
        ...C01.opening,
        materials: [{ component: "telemetry", data: {}, templateId: "aftersales-mobile", initialView: "battery_telemetry" }],
      },
    } as unknown as CaseSpec;
    expect(() => defineCaseSpec(invalid)).toThrow("battery_telemetry 不属于模板 aftersales-mobile");
  });

  it("renders non-order materials with business labels instead of raw keys or JSON", () => {
    const { container } = render(<MaterialRenderer
      orders={C01.orders}
      material={{
        component: "firmware_update",
        data: { currentVersion: "1.2.0", caseBattery: "12%", error: { message: "升级停在 60%" } },
      }}
    />);

    expect(screen.getByText("当前版本")).toBeTruthy();
    expect(screen.getByText("充电盒电量")).toBeTruthy();
    expect(screen.getByText("错误信息")).toBeTruthy();
    expect(screen.getByText("升级停在 60%" )).toBeTruthy();
    expect(container.textContent).not.toContain("currentVersion");
    expect(container.textContent).not.toContain("{\"");
  });

  it("opens a registered HTML template directly from a case material reference", () => {
    render(<MaterialRenderer
      orders={C01.orders}
      material={C01.evidence[0].material!}
    />);

    fireEvent.click(screen.getByRole("button", { name: "打开澜川售后 · 移动端素材" }));
    const frame = screen.getByTitle("澜川售后 · 移动端素材");
    expect(frame.getAttribute("srcdoc")).toContain("LC-20260718-104728");
    expect(frame.getAttribute("srcdoc")).toContain('const view="order"');
  });
});
