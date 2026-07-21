import { describe, expect, it, vi } from "vitest";
import { SHIFT_PROFILES } from "./content";
import { SHIFT_CASES } from "./content";
import { buildCopilotRequest, requestCopilotPlan } from "./copilot";

describe("V0.5 AI copilot client", () => {
  const scenario = SHIFT_CASES[0];
  const profile = SHIFT_PROFILES[0];

  it("sends only current case facts, current manual clause and playbook pages", () => {
    const request = buildCopilotRequest(scenario, profile, []);
    expect(request.case.id).toBe("t01");
    expect(request.manual).toMatchObject({ version: "2026-B", clause: { id: "3.1" } });
    expect(request.case).not.toHaveProperty("efficientAction");
    expect(request.case.facts.every((fact) => fact.id.startsWith("t01-fact-"))).toBe(true);
  });

  it("falls back locally when the provider is unavailable", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ code: "not_configured" }), { status: 503 }));
    const plan = await requestCopilotPlan(scenario, profile, [], new AbortController().signal, fetcher as typeof fetch);
    expect(plan.source).toBe("local_fallback");
    expect(plan.manualClauseId).toBe("3.1");
  });

  it("accepts a valid cited plan and rejects a mismatched snapshot", async () => {
    const request = buildCopilotRequest(scenario, profile, []);
    const valid = {
      inputHash: request.inputHash,
      model: "test-model",
      plan: {
        summary: "客户反馈标准版 X7 缺少充电套装。",
        urgency: "urgent",
        nextCheck: "核对签收后的全箱照片与标配清单。",
        recommendedAction: "reship_part",
        manualClauseId: "3.1",
        rationale: "事实与缺件补发条款一致。",
        citedFactIds: ["t01-fact-1", "t01-fact-4"],
      },
    };
    const goodFetcher = vi.fn(async () => new Response(JSON.stringify(valid), { status: 200 }));
    const good = await requestCopilotPlan(scenario, profile, [], new AbortController().signal, goodFetcher as typeof fetch);
    expect(good).toMatchObject({ source: "ai", model: "test-model", recommendedAction: "reship_part" });

    const badFetcher = vi.fn(async () => new Response(JSON.stringify({ ...valid, inputHash: "deadbeef" }), { status: 200 }));
    const bad = await requestCopilotPlan(scenario, profile, [], new AbortController().signal, badFetcher as typeof fetch);
    expect(bad.source).toBe("local_fallback");
  });
});

