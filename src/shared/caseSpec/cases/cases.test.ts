import { describe, expect, it } from "vitest";
import { artifactTemplateBindingsForCase } from "../artifactTemplates";
import { CASE_SPECS, caseSpecById } from ".";

describe("full CaseSpec registry", () => {
  it("registers C01 through C12 with required orders and settlement data", () => {
    expect(CASE_SPECS.map(({ id }) => id)).toEqual(
      Array.from({ length: 12 }, (_, index) => `C${String(index + 1).padStart(2, "0")}`),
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
});
