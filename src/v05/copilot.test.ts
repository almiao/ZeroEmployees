import { describe, expect, it, vi } from "vitest";
import { makePlaybookPage, SHIFT_CASES, SHIFT_PROFILES } from "./content";
import { buildCopilotRequest, requestCopilotSuggestion } from "./copilot";
import type { CopilotFact } from "./types";

describe("V0.5 AI copilot client", () => {
  const scenario = SHIFT_CASES[0];
  const profile = SHIFT_PROFILES[0];
  const revealedFacts: readonly CopilotFact[] = [{
    id: "t01-fact-1",
    source: "customer",
    text: scenario.transcript[0].text,
  }];

  it("sends only revealed facts plus current operations, manual and full playbook boundaries", () => {
    const page = makePlaybookPage("t01", profile.teachablePage!);
    const request = buildCopilotRequest(scenario, profile, [page], revealedFacts);

    expect(request.case).toEqual({
      id: "t01",
      customer: "林妍",
      title: "X7 开箱缺充电套装",
      facts: revealedFacts,
    });
    expect(request.manual).toMatchObject({ version: "2026-B", clause: { id: "3.1" } });
    expect(request.operations).toHaveLength(8);
    expect(request.operations[0]).toMatchObject({ id: "remote", cost: 30 });
    expect(request.operations[0]).not.toHaveProperty("action");
    expect(request.playbook[0]).toMatchObject({
      id: "page-t01",
      action: "reship_part",
      requiredEvidence: ["订单版本", "签收后照片", "标配清单"],
      autonomousSpendCap: 100,
    });
    expect(request.case).not.toHaveProperty("allowedActions");
    expect(JSON.stringify(request)).not.toContain("efficientAction");
    expect(JSON.stringify(request)).not.toContain("outcome");
    expect(JSON.stringify(request)).not.toContain("照片发了");
  });

  it("fails closed when DeepSeek is unavailable", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ code: "not_configured" }), { status: 503 }));
    await expect(requestCopilotSuggestion(
      scenario,
      profile,
      [],
      revealedFacts,
      new AbortController().signal,
      fetcher as typeof fetch,
    )).rejects.toMatchObject({ code: "not_configured", retryable: false });
  });

  it("accepts a valid current-turn suggestion and rejects a mismatched snapshot", async () => {
    const request = buildCopilotRequest(scenario, profile, [], revealedFacts);
    const valid = {
      inputHash: request.inputHash,
      model: "test-model",
      suggestion: {
        replyDraft: "收到，我先核对本单订单版本和现有开箱材料。",
        replyPurpose: "先确认已受理，并说明当前核验范围。",
        nextCheck: "核对订单版本与当前已提交照片。",
        recommendedOperationId: "dispatch",
        actionReason: "现有事实支持缺件方向，可将补件作为当前候选动作。",
        manualClauseId: "3.1",
        citedFactIds: ["t01-fact-1"],
        citedPlaybookPageIds: [],
      },
    };
    const goodFetcher = vi.fn(async () => new Response(JSON.stringify(valid), { status: 200 }));
    const good = await requestCopilotSuggestion(
      scenario,
      profile,
      [],
      revealedFacts,
      new AbortController().signal,
      goodFetcher as typeof fetch,
    );

    expect(good).toMatchObject({
      source: "deepseek",
      model: "test-model",
      replyDraft: valid.suggestion.replyDraft,
    });
    expect(good.recommendedAction).toBe("reship_part");

    const badFetcher = vi.fn(async () => new Response(JSON.stringify({ ...valid, inputHash: "deadbeef" }), { status: 200 }));
    await expect(requestCopilotSuggestion(
      scenario,
      profile,
      [],
      revealedFacts,
      new AbortController().signal,
      badFetcher as typeof fetch,
    )).rejects.toMatchObject({ code: "invalid_model_output", retryable: true });
  });

  it("rejects an internal action name where the API requires an operation id", async () => {
    const request = buildCopilotRequest(scenario, profile, [], revealedFacts);
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      inputHash: request.inputHash,
      model: "test-model",
      suggestion: {
        replyDraft: "收到，我先核对本单材料。",
        replyPurpose: "继续核验。",
        nextCheck: "核对现有照片。",
        recommendedOperationId: "reship_part",
        actionReason: "缺件方向仍需核验。",
        manualClauseId: "3.1",
        citedFactIds: ["t01-fact-1"],
        citedPlaybookPageIds: [],
      },
    }), { status: 200 }));

    await expect(requestCopilotSuggestion(
      scenario,
      profile,
      [],
      revealedFacts,
      new AbortController().signal,
      fetcher as typeof fetch,
    )).rejects.toMatchObject({ code: "invalid_model_output", retryable: true });
  });
});
