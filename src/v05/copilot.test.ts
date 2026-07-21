import { describe, expect, it, vi } from "vitest";
import { SHIFT_CASES, SHIFT_PROFILES } from "./content";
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

  it("sends only the revealed facts, current manual clause and playbook pages", () => {
    const request = buildCopilotRequest(scenario, profile, [], revealedFacts);

    expect(request.case).toEqual({
      id: "t01",
      customer: "林妍",
      title: "X7 开箱缺充电套装",
      facts: revealedFacts,
    });
    expect(request.manual).toMatchObject({ version: "2026-B", clause: { id: "3.1" } });
    expect(request.case).not.toHaveProperty("allowedActions");
    expect(JSON.stringify(request)).not.toContain("efficientAction");
    expect(JSON.stringify(request)).not.toContain("outcome");
    expect(JSON.stringify(request)).not.toContain("照片发了");
  });

  it("falls back to a current-turn reply when the provider is unavailable", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ code: "not_configured" }), { status: 503 }));
    const suggestion = await requestCopilotSuggestion(
      scenario,
      profile,
      [],
      revealedFacts,
      new AbortController().signal,
      fetcher as typeof fetch,
    );

    expect(suggestion).toMatchObject({
      source: "local_fallback",
      manualClauseId: "3.1",
      nextCheck: profile.recommendedCheck,
    });
    expect(suggestion.replyDraft).not.toContain("补发");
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
        manualClauseId: "3.1",
        citedFactIds: ["t01-fact-1"],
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
      source: "ai",
      model: "test-model",
      replyDraft: valid.suggestion.replyDraft,
    });
    expect(good).not.toHaveProperty("recommendedAction");

    const badFetcher = vi.fn(async () => new Response(JSON.stringify({ ...valid, inputHash: "deadbeef" }), { status: 200 }));
    const bad = await requestCopilotSuggestion(
      scenario,
      profile,
      [],
      revealedFacts,
      new AbortController().signal,
      badFetcher as typeof fetch,
    );
    expect(bad.source).toBe("local_fallback");
  });
});
