import { describe, expect, it, vi } from "vitest";
import { C01 } from "../shared/caseSpec/cases/C01";
import { makePlaybookPage, profileForCaseSpec } from "./content";
import { buildCopilotRequest, requestCopilotSuggestion } from "./copilot";
import type { CopilotFact } from "./types";

describe("V0.5 AI copilot client", () => {
  const caseSpec = C01;
  const profile = profileForCaseSpec(C01);
  const revealedFacts: readonly CopilotFact[] = [{
    id: "C01-E01",
    source: "order",
    text: caseSpec.evidence[0].content,
  }];

  it("sends CaseSpec public scope, facts and allowed operations without settlement truth", () => {
    const page = makePlaybookPage(caseSpec.id, caseSpec.lessons![0])!;
    const request = buildCopilotRequest(caseSpec, profile, [page], revealedFacts);

    expect(request.case).toMatchObject({
      id: "C01",
      customer: "林妍",
      title: "X7 标准版开箱缺充电套装",
      facts: revealedFacts,
    });
    expect(request.operations.map(({ id }) => id)).toEqual(caseSpec.operations);
    expect(request.playbook[0]).toMatchObject({ action: "reship_part" });
    expect(JSON.stringify(request)).not.toContain(caseSpec.truth);
    expect(JSON.stringify(request)).not.toContain("C01-O1");
    expect(JSON.stringify(request)).not.toContain("efficientAction");
  });

  it("fails closed when DeepSeek is unavailable", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ code: "not_configured" }), { status: 503 }));
    await expect(requestCopilotSuggestion(
      caseSpec,
      profile,
      [],
      revealedFacts,
      new AbortController().signal,
      fetcher as typeof fetch,
    )).rejects.toMatchObject({ code: "not_configured", retryable: false });
  });

  it("accepts a suggestion bound to a CaseSpec operation", async () => {
    const request = buildCopilotRequest(caseSpec, profile, [], revealedFacts);
    const valid = {
      inputHash: request.inputHash,
      model: "test-model",
      suggestion: {
        replyDraft: "收到，我先核对本单订单版本和现有开箱材料。",
        replyPurpose: "先确认已受理，并说明当前核验范围。",
        nextCheck: "核对订单版本与当前已提交照片。",
        recommendedOperationId: "reship_part",
        actionReason: "现有事实支持将补件作为候选动作。",
        manualClauseId: "3.1",
        citedFactIds: ["C01-E01"],
        citedPlaybookPageIds: [],
      },
    };
    const fetcher = vi.fn(async () => new Response(JSON.stringify(valid), { status: 200 }));
    const suggestion = await requestCopilotSuggestion(
      caseSpec,
      profile,
      [],
      revealedFacts,
      new AbortController().signal,
      fetcher as typeof fetch,
    );
    expect(suggestion.recommendedAction).toBe("reship_part");
  });
});
