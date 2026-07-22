import { describe, expect, it, vi } from "vitest";
import { SHIFT_CASES, SHIFT_PROFILES } from "./content";
import { buildCustomerAiRequest, requestCustomerAiReply } from "./customerAi";

describe("V0.5 customer AI client", () => {
  const scenario = SHIFT_CASES[0];
  const profile = SHIFT_PROFILES[0];
  const conversation = [
    scenario.transcript[0],
    { speaker: "owner" as const, text: "包装上下两层都找过了吗？" },
  ];

  it("sends only the environment, customer role and visible chat context", () => {
    const request = buildCustomerAiRequest(scenario, profile, conversation);

    expect(request.environment).toEqual({
      service: "澜川科技售后",
      channel: "在线会话",
      subject: scenario.title,
    });
    expect(request.customer).toEqual({
      name: scenario.customer,
      role: profile.customerRole,
      goal: profile.customerGoal,
    });
    expect(request.conversation).toEqual(conversation.map(({ speaker, text }) => ({ speaker, text })));
    expect(JSON.stringify(request)).not.toContain("attachments");
    expect(request).not.toHaveProperty("manual");
    expect(request).not.toHaveProperty("playbook");
    expect(JSON.stringify(request)).not.toContain("efficientAction");
  });

  it("accepts a bound AI reply and rejects a mismatched snapshot", async () => {
    const request = buildCustomerAiRequest(scenario, profile, conversation);
    const validFetcher = vi.fn(async () => new Response(JSON.stringify({
      inputHash: request.inputHash,
      model: "deepseek-test",
      reply: { text: "都找过了，附件袋也翻过，目前确实没看到充电头和线。" },
    }), { status: 200 }));
    const valid = await requestCustomerAiReply(
      scenario,
      profile,
      conversation,
      new AbortController().signal,
      validFetcher as typeof fetch,
    );
    expect(valid).toEqual({
      text: "都找过了，附件袋也翻过，目前确实没看到充电头和线。",
      source: "deepseek",
      model: "deepseek-test",
    });

    const staleFetcher = vi.fn(async () => new Response(JSON.stringify({
      inputHash: "deadbeef",
      model: "deepseek-test",
      reply: { text: "不应采用" },
    }), { status: 200 }));
    await expect(requestCustomerAiReply(
      scenario,
      profile,
      conversation,
      new AbortController().signal,
      staleFetcher as typeof fetch,
    )).rejects.toMatchObject({ code: "invalid_model_output", retryable: true });
  });
});
