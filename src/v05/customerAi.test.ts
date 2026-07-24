import { describe, expect, it, vi } from "vitest";
import { C01 } from "../shared/caseSpec/cases/C01";
import { buildCustomerAiRequest, requestCustomerAiReply } from "./customerAi";

describe("V0.5 customer AI client", () => {
  const caseSpec = C01;
  const conversation = [
    { speaker: "customer" as const, text: caseSpec.opening.customerSays },
    { speaker: "owner" as const, text: "包装上下两层都找过了吗？" },
  ];

  it("builds Qianmian input directly from CaseSpec", () => {
    const request = buildCustomerAiRequest(caseSpec, conversation);
    expect(request.environment.subject).toBe(caseSpec.card.title);
    expect(request.customer).toMatchObject({
      name: "林妍",
      goal: caseSpec.card.publicSummary,
      boundary: caseSpec.projections.qianmian.boundary,
    });
    expect(request.customer.role).toContain(caseSpec.projections.qianmian.visible);
    expect(request.customer.nextMaterials).toEqual([
      expect.objectContaining({ id: "C01-E05", source: expect.stringContaining("全箱照片") }),
    ]);
    expect(JSON.stringify(request)).not.toContain(caseSpec.truth);
    expect(JSON.stringify(request)).not.toContain("C01-O1");
  });

  it("accepts a reply bound to the CaseSpec snapshot", async () => {
    const request = buildCustomerAiRequest(caseSpec, conversation);
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      inputHash: request.inputHash,
      model: "deepseek-test",
      reply: { text: "都找过了，附件袋也翻过，目前确实没看到充电头和线。" },
    }), { status: 200 }));
    const reply = await requestCustomerAiReply(
      caseSpec,
      conversation,
      new AbortController().signal,
      fetcher as typeof fetch,
    );
    expect(reply.source).toBe("deepseek");
  });
});
