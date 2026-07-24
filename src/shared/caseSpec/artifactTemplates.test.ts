import { describe, expect, it } from "vitest";
import {
  artifactTemplateBindingsForCase,
  artifactTemplateById,
  buildArtifactTemplateDocument,
  templateBindingAppliesToOrder,
} from "./artifactTemplates";
import { C01 } from "./cases/C01";
import { caseSpecById } from "./cases";

describe("case artifact templates", () => {
  it("keeps every generic renderer free of case-authored facts", () => {
    for (const templateId of ["product", "order", "record"] as const) {
      const source = artifactTemplateById(templateId).html;
      expect(source).not.toMatch(/C\d{2}\s*[·/]/);
      expect(source).not.toMatch(/LC-2026\d+|X7-26\d+|孙乐彤|林妍/);
    }
  });

  it("derives generic renderers from configured material components", () => {
    const bindings = artifactTemplateBindingsForCase(C01);
    expect(bindings.map(({ template }) => template.id)).toEqual(["order", "product"]);
    expect(bindings.every((binding) => templateBindingAppliesToOrder(binding, C01.orders[0]))).toBe(true);
  });

  it("does not create material pages from product names or references", () => {
    const unconfigured = {
      ...C01,
      opening: { ...C01.opening, materials: [] },
      evidence: C01.evidence.map(({ material: _material, ...item }) => item),
    };
    expect(artifactTemplateBindingsForCase(unconfigured)).toEqual([]);
  });

  it("renders the selected case order through the generic order renderer", () => {
    const documentHtml = buildArtifactTemplateDocument(
      artifactTemplateById("order"),
      { order: C01.orders[0], data: C01.evidence[0].material?.data },
    );

    expect(documentHtml).toContain("<title>订单资料</title>");
    expect(documentHtml).toContain("LC-20260718-104728");
    expect(documentHtml).toContain("凌讯 X7 256G 标准套装");
    expect(documentHtml).toContain("曜石黑 · SKU LC-X7-256-STD-OBS");
    expect(documentHtml).toContain("微信支付");
    expect(documentHtml).toContain("2026-07-20 09:18");
    expect(documentHtml).toContain("已签收");
  });

  it("never reads order fields while rendering another material", () => {
    const product = C01.evidence.find(({ material }) => material?.component === "product_page")!.material!;
    const documentHtml = buildArtifactTemplateDocument(
      artifactTemplateById("product"),
      { order: C01.orders[0], data: product.data },
    );

    expect(documentHtml).toContain("查询，产品标配清单");
    expect(documentHtml).toContain("标准套装应含手机、65W 充电器、USB-C 数据线、取卡针");
    expect(documentHtml).not.toContain("LC-20260718-104728");
    expect(documentHtml).not.toContain("微信支付");
  });

  it("renders arbitrary structured material data without a registered case view", () => {
    const documentHtml = buildArtifactTemplateDocument(artifactTemplateById("record"), {
      data: { title: "遥测摘要", 温度: "44℃", status: "持续隔离" },
    });
    expect(documentHtml).toContain("遥测摘要");
    expect(documentHtml).toContain("44℃");
    expect(documentHtml).toContain("持续隔离");
    expect(documentHtml).not.toMatch(/C\d{2}\s*[·/]/);
  });

  it("uses neutral text when an order field is absent", () => {
    const documentHtml = buildArtifactTemplateDocument(
      artifactTemplateById("order"),
      { order: { ...C01.orders[0], sku: undefined, color: undefined, serial: undefined } },
    );

    expect(documentHtml).not.toContain("曜石黑 · SKU X7-256-OB");
    expect(documentHtml).not.toContain("X7-2612-04728");
    expect(documentHtml).toContain("待更新");
  });

  it("renders C13 reship history only from C13 material data", () => {
    const caseSpec = caseSpecById("C13")!;
    const binding = artifactTemplateBindingsForCase(caseSpec)
      .find(({ material }) => material.component === "reship_ticket")!;
    const documentHtml = buildArtifactTemplateDocument(binding.template, { data: binding.material.data });

    expect(documentHtml).toContain("近 90 天三笔不同订单补发记录");
    expect(documentHtml).not.toContain("孙乐彤");
    expect(documentHtml).not.toContain("尾号 18521");
  });

  it("renders C14 reports only from C14 material data", () => {
    const caseSpec = caseSpecById("C14")!;
    for (const binding of artifactTemplateBindingsForCase(caseSpec)
      .filter(({ material }) => material.component === "repair_report" || material.component === "telemetry")) {
      const documentHtml = buildArtifactTemplateDocument(binding.template, { data: binding.material.data });
      expect(documentHtml).toContain(caseSpec.evidence.find(({ material }) => material === binding.material)!.content);
      expect(documentHtml).not.toContain("X7-2604-18732");
      expect(documentHtml).not.toContain("雾银 X7 256G");
    }
  });

  it("renders every authored order field from the selected case", () => {
    const caseSpec = caseSpecById("C14")!;
    const binding = artifactTemplateBindingsForCase(caseSpec)
      .find(({ material }) => material.component === "order_detail")!;
    const documentHtml = buildArtifactTemplateDocument(binding.template, {
      order: caseSpec.orders[0],
      data: binding.material.data,
    });

    expect(documentHtml).toContain("2026-06-20 14:31");
    expect(documentHtml).toContain("保修责任复核");
    expect(documentHtml).not.toContain("7月20日 09:18");
  });
});
