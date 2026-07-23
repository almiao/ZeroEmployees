import { describe, expect, it } from "vitest";
import {
  artifactTemplateBindingsForCase,
  artifactTemplateById,
  buildArtifactTemplateDocument,
  templateBindingAppliesToOrder,
} from "./artifactTemplates";
import { C01 } from "./cases/C01";

describe("case artifact templates", () => {
  it("resolves only the templates explicitly configured by the case", () => {
    const bindings = artifactTemplateBindingsForCase(C01);
    expect(bindings.map(({ template }) => template.id)).toEqual([
      "aftersales-mobile",
      "x7-product-page",
    ]);
    expect(bindings.every((binding) => templateBindingAppliesToOrder(binding, C01.orders[0]))).toBe(true);
  });

  it("does not guess templates from an X7 product name or reference", () => {
    const unconfigured = {
      ...C01,
      opening: { ...C01.opening, materials: [] },
      evidence: C01.evidence.map(({ material: _material, ...item }) => item),
    };
    expect(artifactTemplateBindingsForCase(unconfigured)).toEqual([]);
  });

  it("injects the current case order into the mobile order template", () => {
    const documentHtml = buildArtifactTemplateDocument(
      artifactTemplateById("aftersales-mobile"),
      { order: C01.orders[0], initialView: "order" },
    );

    expect(documentHtml).toContain("<title>澜川售后 · 移动端素材</title>");
    expect(documentHtml).toContain("LC-20260718-104728");
    expect(documentHtml).toContain("澜川 X7 256G 标准套装");
    expect(documentHtml).toContain("曜石黑 · SKU LC-X7-256-STD-OBS");
    expect(documentHtml).toContain("微信支付");
    expect(documentHtml).toContain('const view="order"');
  });

  it("keeps the generated product page as a reusable deterministic template", () => {
    const documentHtml = buildArtifactTemplateDocument(
      artifactTemplateById("x7-product-page"),
      { order: C01.orders[0] },
    );

    expect(documentHtml).toContain("<title>澜川 X7 · 官方商城</title>");
    expect(documentHtml).toContain("5,699");
    expect(documentHtml).toContain("标准套装");
  });

  it("covers every missing deterministic UI with registered library views and data overrides", () => {
    const template = artifactTemplateById("case-materials-library");
    expect(template.views).toHaveLength(25);
    const documentHtml = buildArtifactTemplateDocument(template, {
      initialView: "battery_telemetry",
      data: { overrides: { 温度: "44℃" }, status: "持续隔离" },
    });
    expect(documentHtml).toContain("battery_telemetry:{label:");
    expect(documentHtml).toContain('const view="battery_telemetry"');
    expect(documentHtml).toContain('"温度":"44℃"');
  });
});
