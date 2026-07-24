// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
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
    expect(within(order).getByText("凌讯 X7 256G 标准套装")).toBeTruthy();
    expect(within(order).getByText("LC-X7-256-STD-OBS")).toBeTruthy();
    expect(within(order).getByText("¥5,699.00")).toBeTruthy();
    expect(within(order).getByText("标准套装（含 65W 充电器、USB-C 数据线）")).toBeTruthy();
    // 订单资料默认全量展示，玩家自行翻查：所有材料都在，不再有揭示门。
    expect(screen.getByText("C01-E04")).toBeTruthy();
    expect(screen.getByText(/7 份材料/)).toBeTruthy();
  });

  it("lets runtime visibility select evidence without exposing author-only fields", () => {
    const { container } = render(<CaseRenderer caseSpec={C01} visibleEvidenceIds={["C01-E01"]} />);

    expect(screen.getByText("C01-E01")).toBeTruthy();
    expect(screen.queryByText("C01-E02")).toBeNull();
    expect(container.textContent).not.toContain(C01.truth);
    expect(container.textContent).not.toContain(C01.settlement.outcomes[0].match);
  });

  it("rejects a case with no order at the shared data boundary", () => {
    const invalid = { ...C01, id: "BROKEN", orders: [] } as unknown as CaseSpec;
    expect(() => defineCaseSpec(invalid)).toThrow("BROKEN.orders 至少需要一笔订单");
  });

  it("rejects presentation routing embedded in case material data", () => {
    const invalid = {
      ...C01,
      opening: {
        ...C01.opening,
        materials: [{ component: "telemetry", data: { title: "遥测", templateId: "custom-page" } }],
      },
    } as unknown as CaseSpec;
    expect(() => defineCaseSpec(invalid)).toThrow("不允许展示路由字段 templateId");
  });

  it("rejects a material that points at an order from another case", () => {
    const invalid = {
      ...C01,
      opening: {
        ...C01.opening,
        materials: [{ component: "order_detail", data: { orderNos: ["LC-OTHER-CASE"] } }],
      },
    } as unknown as CaseSpec;
    expect(() => defineCaseSpec(invalid)).toThrow("data.orderNos 必须只引用本 case 的订单");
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

  it("does not expose presentation routing fields in material data", () => {
    for (const evidence of C01.evidence) {
      if (!evidence.material) continue;
      expect(evidence.material).not.toHaveProperty("templateId");
      expect(evidence.material).not.toHaveProperty("initialView");
    }
  });
});
