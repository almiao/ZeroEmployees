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
      for (const evidence of caseSpec.evidence) {
        expect(evidence, `${evidence.id} disclosure`).toHaveProperty("disclosure");
        expect(["workbench", "customer"]).toContain(evidence.disclosure.channel);
      }
      for (const outcome of caseSpec.settlement.outcomes) {
        expect(["合格", "次优", "失败", "重大事故"]).toContain(outcome.grade);
        expect(outcome.match, `${outcome.id} match`).not.toBe("");
        expect(outcome.customerResult, `${outcome.id} customer result`).not.toBe("");
      }
    }
  });

  it("binds every configured material through the three generic renderers", () => {
    const bindings = CASE_SPECS.flatMap(artifactTemplateBindingsForCase);
    expect(bindings.length).toBeGreaterThan(0);
    expect(new Set(bindings.map(({ template }) => template.id))).toEqual(new Set(["product", "order", "record"]));
    expect(bindings.every(({ material }) => !Object.hasOwn(material, "templateId") && !Object.hasOwn(material, "initialView")))
      .toBe(true);
  });

  it("keeps material business facts in CaseSpec data", () => {
    for (const caseSpec of CASE_SPECS) {
      const materials = [
        ...caseSpec.opening.materials,
        ...caseSpec.evidence.flatMap(({ material }) => material ? [material] : []),
      ];
      for (const material of materials) {
        expect(Object.keys(material.data).length, `${caseSpec.id} ${material.component} data`).toBeGreaterThan(0);
      }
    }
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

  it.each(["C05", "C06", "C13", "C14"])("aligns %s order fields and page entry points", (caseId) => {
    const caseSpec = caseSpecById(caseId)!;
    const order = caseSpec.orders[0];
    expect(order).toEqual(expect.objectContaining({
      sku: expect.any(String),
      color: expect.any(String),
      channel: expect.any(String),
      orderedAt: expect.any(String),
      signedAt: expect.any(String),
      recipientMasked: expect.any(String),
      payment: expect.any(String),
    }));

    const bindings = artifactTemplateBindingsForCase(caseSpec);
    expect(bindings.some(({ template, material }) => template.id === "order" && material.component === "order_detail")).toBe(true);
    expect(bindings.some(({ template, material }) => template.id === "product" && material.component === "product_page")).toBe(true);
  });
});
