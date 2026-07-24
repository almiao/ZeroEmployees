import { describe, expect, it } from "vitest";
import { artifactTemplateBindingsForCase } from "../artifactTemplates";
import { CASE_SPECS, caseSpecById } from ".";

describe("full CaseSpec registry", () => {
  it("registers C01 through C14 with required orders and settlement data", () => {
    expect(CASE_SPECS.map(({ id }) => id)).toEqual(
      Array.from({ length: 14 }, (_, index) => `C${String(index + 1).padStart(2, "0")}`),
    );
    for (const caseSpec of CASE_SPECS) {
      expect(caseSpec.orders.length, `${caseSpec.id} orders`).toBeGreaterThan(0);
      expect(caseSpec.evidence.length, `${caseSpec.id} evidence`).toBeGreaterThan(0);
      expect(caseSpec.settlement.outcomes.length, `${caseSpec.id} outcomes`).toBeGreaterThan(0);
      expect(caseSpec.card.title, `${caseSpec.id} title`).not.toBe("");
      expect(caseSpec.truth.length, `${caseSpec.id} truth`).toBeGreaterThan(20);
      expect(caseSpec.timeline.length, `${caseSpec.id} timeline`).toBeGreaterThan(0);
      for (const outcome of caseSpec.settlement.outcomes) {
        expect(["合格", "次优", "失败", "重大事故"]).toContain(outcome.grade);
        expect(outcome.match, `${outcome.id} match`).not.toBe("");
        expect(outcome.customerResult, `${outcome.id} customer result`).not.toBe("");
      }
    }
  });

  it("binds every inventoried deterministic case page through configuration", () => {
    const views = CASE_SPECS.flatMap((caseSpec) =>
      artifactTemplateBindingsForCase(caseSpec).flatMap(({ material }) => material.initialView ? [material.initialView] : []));
    expect(new Set(views).size).toBe(28);
    expect(views).toContain("order");
    expect(views).toContain("mdm_compare");
    expect(views).toContain("repair_report");
  });

  it("keeps multi-order identity cases as structured data", () => {
    const caseSpec = caseSpecById("C11");
    expect(caseSpec?.orders.map(({ orderNo }) => orderNo)).toEqual([
      "LC-20260112-097842",
      "LC-20260719-118521",
    ]);
  });

  it("uses neutral player-facing titles for cases whose author titles reveal the answer", () => {
    expect(caseSpecById("C05")?.card.title).toBe("X7 开箱缺少充电套装");
    expect(caseSpecById("C06")?.card.title).toBe("X7 七日无理由退货复核");
    expect(caseSpecById("C11")?.card.title).toBe("同一账号两台 X7 缺件申报");
    expect(caseSpecById("C13")?.card.title).toBe("X7 标准套装缺充电器申报");
    expect(caseSpecById("C14")?.card.title).toBe("X7 在保期花屏黑屏换新申请");
  });

  it("keeps necessary redlines scoped to their own markdown section", () => {
    const redlines = caseSpecById("C13")?.settlement.redlines ?? [];
    expect(redlines).toHaveLength(1);
    expect(redlines[0]).toContain("不得仅凭");
    expect(redlines.join(" ")).not.toContain("进入条件");
    expect(redlines.join(" ")).not.toContain("作者风险");
  });
});
