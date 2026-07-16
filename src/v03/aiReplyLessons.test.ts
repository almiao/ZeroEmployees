import { describe, expect, it, vi } from "vitest";
import { createNotebookBook, simulateCase } from "./engine";
import {
  buildReplyLessonGenerationRequest,
  createReplyLessonSnapshotProvider,
  REPLY_LESSON_PROVIDER_ID,
  ReplyLessonGenerationError,
  requestReplyLessonSnapshot,
} from "./aiReplyLessons";
import { DEFAULT_DISPOSITION, DEFAULT_HARD_POLICIES, ROUND_ONE_CASES } from "./scenario";

function completedRun() {
  const scenario = ROUND_ONE_CASES.find((candidate) => candidate.id === "r1-phantom")!;
  const run = simulateCase({
    scenario,
    notebook: createNotebookBook("book-empty"),
    disposition: DEFAULT_DISPOSITION,
    hardPolicies: DEFAULT_HARD_POLICIES,
  });
  return { run, scenario };
}

describe("AI reply lesson snapshots", () => {
  it("separates information available at the reply from later review evidence", () => {
    const { run, scenario } = completedRun();
    const request = buildReplyLessonGenerationRequest(run, scenario, "r1-phantom-decision");
    const openingReply = run.transcript.find((line) =>
      line.speaker === "vera" && line.id !== "r1-phantom-decision")!;
    const openingRequest = buildReplyLessonGenerationRequest(run, scenario, openingReply.id);

    expect(request.selectedReply).toBe(run.decision.text);
    expect(request.conversationAvailableAtReply.at(-1)).toMatchObject({
      id: "r1-phantom-decision",
      speaker: "vera",
    });
    expect(request.conversationAvailableAtReply).not.toContainEqual(expect.objectContaining({
      text: run.outcome.customerReply,
    }));
    expect(request.laterReviewEvidence.facts.map((fact) => fact.id))
      .toEqual(["r1-phantom-2", "r1-phantom-3"]);
    expect(request.factsKnownAtReply).toHaveLength(run.knownFacts.length);
    expect(openingRequest.conversationAvailableAtReply.at(-1)?.id).toBe(openingReply.id);
    expect(openingRequest.conversationAvailableAtReply).not.toContainEqual(expect.objectContaining({
      id: "r1-phantom-decision",
    }));
    expect(openingRequest.factsKnownAtReply).toEqual([]);
    expect(request.inputHash).toMatch(/^[a-f0-9]{8}$/);
  });

  it("accepts a strict two-candidate response and freezes it as a target-bound provider", async () => {
    const { run, scenario } = completedRun();
    const request = buildReplyLessonGenerationRequest(run, scenario, "r1-phantom-decision");
    const payload = {
      snapshotId: "resp_test",
      providerId: REPLY_LESSON_PROVIDER_ID,
      model: "deepseek-v4-pro",
      promptVersion: "reply-lessons-v1",
      inputHash: request.inputHash,
      latencyMs: 220,
      drafts: [{
        idSuffix: `ai-${request.inputHash}-1`,
        label: "先说明记录冲突",
        coachingPoint: "先说明已经发现的信息矛盾，再暂停补发。",
        revisedText: "使用记录和缺件说法还没有对上，我先暂停补发并核实包装位置。",
      }, {
        idSuffix: `ai-${request.inputHash}-2`,
        label: "减少客户重复查找",
        coachingPoint: "由客服承担记录核对，只请客户完成最小确认。",
        revisedText: "您不用继续反复翻找，我来核对记录，只麻烦您确认一下上盖内侧。",
      }],
    };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "content-type": "application/json" },
    }));

    const snapshot = await requestReplyLessonSnapshot(request, new AbortController().signal, fetcher);
    const provider = createReplyLessonSnapshotProvider(snapshot);
    const context = {
      book: createNotebookBook("book-review"),
      runs: [run],
      revisionDraftsByFamily: {},
    };

    expect(fetcher).toHaveBeenCalledWith("/api/v03/reply-lessons", expect.objectContaining({ method: "POST" }));
    expect(snapshot.drafts).toHaveLength(2);
    expect(provider.getDrafts(request.target, context)).toEqual(snapshot.drafts);
    expect(provider.getDrafts(
      { scenarioId: "r1-filter", transcriptLineId: "r1-filter-decision" },
      context,
    ))
      .toEqual([]);
  });

  it("rejects a mismatched or unsafe response without exposing its body", async () => {
    const { run, scenario } = completedRun();
    const request = buildReplyLessonGenerationRequest(run, scenario, "r1-phantom-decision");
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      snapshotId: "resp_test",
      providerId: REPLY_LESSON_PROVIDER_ID,
      model: "deepseek-v4-pro",
      promptVersion: "reply-lessons-v1",
      inputHash: "wrong",
      latencyMs: 10,
      drafts: [],
    }), { status: 200 }));

    await expect(requestReplyLessonSnapshot(request, new AbortController().signal, fetcher))
      .rejects.toEqual(expect.objectContaining<Partial<ReplyLessonGenerationError>>({
        category: "invalid_response",
        message: "invalid_response",
      }));
  });

  it("maps an unconfigured server to a safe fallback category", async () => {
    const { run, scenario } = completedRun();
    const request = buildReplyLessonGenerationRequest(run, scenario, "r1-phantom-decision");
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      code: "not_configured",
      detail: "must not be surfaced",
    }), { status: 503 }));

    await expect(requestReplyLessonSnapshot(request, new AbortController().signal, fetcher))
      .rejects.toMatchObject({ category: "not_configured", message: "not_configured" });
  });
});
