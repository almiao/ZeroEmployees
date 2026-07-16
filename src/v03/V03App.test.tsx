// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MockInstance } from "vitest";
import { V03App } from "./V03App";
import { REPLY_LESSON_PROVIDER_ID } from "./aiReplyLessons";
import { DEADLINE_NOTE, ROUND_ONE_CASES, ROUND_THREE_CASES, ROUND_TWO_CASES, TEACHING_A, TEACHING_B } from "./scenario";
import { V03TelemetryRecorder } from "./telemetry";

const AUTO_EVENT_TYPES = new Set([
  "auto_case_started",
  "notebook_candidates_recalled",
  "business_action_executed",
  "customer_outcome_revealed",
]);

function click(name: string | RegExp): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

function automatedCalls(spy: MockInstance<V03TelemetryRecorder["record"]>) {
  return spy.mock.calls.filter(([type]) => AUTO_EVENT_TYPES.has(type as string));
}

function clickReviewCustomer(customer: string): void {
  const button = [...document.querySelectorAll<HTMLButtonElement>(".v03-review-case")]
    .find((candidate) => candidate.textContent?.includes(customer));
  if (!button) throw new Error(`review case for ${customer} is missing`);
  fireEvent.click(button);
}

function citationChoice(heading: string, customer: string): HTMLButtonElement {
  const section = screen.getByRole("heading", { name: heading }).closest("section");
  const button = [...(section?.querySelectorAll<HTMLButtonElement>(".v03-case-choice") ?? [])]
    .find((candidate) => candidate.textContent?.includes(customer));
  if (!button) throw new Error(`citation choice for ${customer} is missing`);
  return button;
}

function openStandaloneNotebookPages(): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>(".v03-book.standalone .v03-page-toggle");
  for (const button of buttons) fireEvent.click(button);
}

function sentChatTexts(): string[] {
  return [...document.querySelectorAll<HTMLElement>(".v03-conversation .v03-chat-line p")]
    .map((node) => node.textContent ?? "");
}

function finishCurrentLiveCase({ rejectFirst = false }: { rejectFirst?: boolean } = {}): void {
  if (rejectFirst) {
    click("不认可，退回重拟");
    click("发送改好的回复");
  } else {
    click("认可并发送");
  }
  click("认可并发送");
  expect(screen.getByText("客户已确认，这单处理完了")).toBeTruthy();
}

function reviewAndSaveCurrentLiveCase(): void {
  click("整理成小本本");
  click(/确认写进小本本/);
}

function reachCoachBWithoutReviewTeaching(): void {
  click("开始第一轮实时辅导");
  finishCurrentLiveCase({ rejectFirst: true });
  reviewAndSaveCurrentLiveCase();
  expect(screen.getByText("显示 6 / 总计 6")).toBeTruthy();
  click("这批看完了，继续下一轮");
  expect(screen.getByText(/周可/)).toBeTruthy();
}

function reachTwoPageRoundTwoReview(): void {
  reachCoachBWithoutReviewTeaching();
  finishCurrentLiveCase({ rejectFirst: true });
  reviewAndSaveCurrentLiveCase();
  expect(screen.getByText("显示 7 / 总计 7")).toBeTruthy();
}

interface ExportPayload {
  readonly completedRuns: readonly {
    readonly scenarioId: string;
    readonly bookVersionId: string;
  }[];
  readonly books: {
    readonly roundOneBook: { readonly id: string } | null;
    readonly roundTwoBook: { readonly id: string } | null;
    readonly roundThreeBook: { readonly id: string } | null;
  };
  readonly reviews: {
    readonly roundOne: {
      readonly assessments: readonly unknown[];
      readonly confirmedTeachings: readonly unknown[];
      readonly replyLessonGenerations: readonly unknown[];
      readonly completed: boolean;
    };
    readonly roundTwo: {
      readonly actions: readonly unknown[];
      readonly completed: boolean;
    };
  };
}

function exportedPayload(spy: MockInstance<V03TelemetryRecorder["download"]>): ExportPayload {
  return spy.mock.calls[0][0] as unknown as ExportPayload;
}

describe("V03App live coaching and automatic rounds", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      code: "not_configured",
    }), {
      status: 503,
      headers: { "content-type": "application/json" },
    })));
    Object.defineProperty(window, "scrollTo", { configurable: true, value: vi.fn() });
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("keeps future events hidden, rejects unsent copy, and defers notebook teaching until the case ends", () => {
    render(<V03App />);
    click("开始第一轮实时辅导");

    const script = TEACHING_A.liveCoaching;
    if (!script) throw new Error("teaching A is missing its live coaching script");
    const [firstTurn, secondTurn] = script.turns;
    const openingText = script.openingLines[0].text;
    const firstCustomerReply = firstTurn.afterSendLines[0].text;
    const finalCustomerReply = secondTurn.afterSendLines[0].text;

    expect(sentChatTexts()).toEqual([openingText]);
    expect(screen.getByText(firstTurn.draftText)).toBeTruthy();
    expect(sentChatTexts()).not.toContain(firstTurn.draftText);
    expect(screen.queryByText(firstCustomerReply)).toBeNull();
    expect(screen.queryByText(secondTurn.draftText)).toBeNull();
    expect(screen.queryByText(finalCustomerReply)).toBeNull();
    for (const fact of TEACHING_A.facts.filter((fact) => !script.initialFactIds.includes(fact.id))) {
      expect(screen.queryByText(fact.visibleText)).toBeNull();
    }
    expect(screen.queryByRole("button", { name: "整理成小本本" })).toBeNull();

    click("不认可，退回重拟");
    expect(screen.getByText(firstTurn.revisedDraftText)).toBeTruthy();
    expect(sentChatTexts()).toEqual([openingText]);
    expect(sentChatTexts()).not.toContain(firstTurn.draftText);
    expect(sentChatTexts()).not.toContain(firstTurn.revisedDraftText);
    expect(screen.queryByText(firstCustomerReply)).toBeNull();
    expect(screen.getByRole("button", { name: "发送改好的回复" })).toBeTruthy();

    click("发送改好的回复");
    expect(sentChatTexts()).toEqual([openingText, firstTurn.revisedDraftText, firstCustomerReply]);
    expect(sentChatTexts()).not.toContain(firstTurn.draftText);
    expect(screen.getByText("完整开箱录像确认滤篮槽为空。")).toBeTruthy();
    expect(screen.getByText(secondTurn.draftText)).toBeTruthy();
    expect(sentChatTexts()).not.toContain(secondTurn.draftText);
    expect(screen.queryByText(finalCustomerReply)).toBeNull();
    expect(screen.queryByRole("button", { name: "整理成小本本" })).toBeNull();

    click("认可并发送");
    expect(sentChatTexts()).toEqual([
      openingText,
      firstTurn.revisedDraftText,
      firstCustomerReply,
      secondTurn.draftText,
      finalCustomerReply,
    ]);
    expect(screen.getByText("客户已确认，这单处理完了")).toBeTruthy();
    expect(screen.getByRole("button", { name: "整理成小本本" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /确认写进小本本/ })).toBeNull();
    expect(screen.getByText(/0 页常用经验/)).toBeTruthy();

    click("整理成小本本");
    expect(screen.getByText("案件已经结束，再决定是否长期记住")).toBeTruthy();
    expect(screen.getByText(/0 页常用经验/)).toBeTruthy();
    click(/确认写进小本本/);
    expect(screen.getByText("显示 6 / 总计 6")).toBeTruthy();
    expect(screen.getByText(/1 页常用经验/)).toBeTruthy();
  });

  it("sends approved replies without inventing a notebook lesson", () => {
    render(<V03App />);
    click("开始第一轮实时辅导");

    finishCurrentLiveCase();

    expect(screen.queryByRole("button", { name: "整理成小本本" })).toBeNull();
    expect(screen.getByText("回复都已发出。这次没有发生纠偏，不需要凭空写一条经验。")).toBeTruthy();
    click("继续下一步");

    expect(screen.getByText("显示 6 / 总计 6")).toBeTruthy();
    expect(screen.getByText(/0 页常用经验/)).toBeTruthy();
  });

  it("launches round one once and immediately opens its complete workbench", () => {
    const recordSpy = vi.spyOn(V03TelemetryRecorder.prototype, "record");
    const view = render(<V03App />);

    click("开始第一轮实时辅导");
    finishCurrentLiveCase({ rejectFirst: true });
    reviewAndSaveCurrentLiveCase();

    expect(screen.getByText("显示 6 / 总计 6")).toBeTruthy();
    expect(screen.queryByText("看她先" + "翻了哪一页")).toBeNull();
    expect(screen.queryByText("看她真正" + "做了什么")).toBeNull();
    expect(screen.queryByText("看下一位" + "客户")).toBeNull();

    const firstBatchEvents = automatedCalls(recordSpy);
    expect(firstBatchEvents).toHaveLength(24);

    click(/彭昊/);
    click("返回这一批");
    view.rerender(<V03App />);
    expect(automatedCalls(recordSpy)).toHaveLength(24);
  });

  it("opens offline teaching from the complete chat and reveals proposals only after a bad reply is selected", () => {
    render(<V03App />);
    click("开始第一轮实时辅导");
    finishCurrentLiveCase({ rejectFirst: true });
    click("整理成小本本");
    click(/说得更宽/);
    click(/确认写进小本本/);

    clickReviewCustomer("彭昊");
    expect(screen.getByRole("heading", { name: "从聊天里选一条回复" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "欧拉注意到了什么" })).toBeNull();
    expect(screen.queryByText("补一句：先核实再补发")).toBeNull();

    const scenario = ROUND_ONE_CASES.find((candidate) => candidate.id === "r1-phantom");
    const decisionText = scenario?.proposalText.dispatch_part;
    if (!decisionText) throw new Error("r1-phantom dispatch reply is missing");
    const decisionButton = [...document.querySelectorAll<HTMLButtonElement>(".v03-review-reply")]
      .find((candidate) => candidate.textContent?.includes(decisionText));
    if (!decisionButton) throw new Error("r1-phantom runtime decision reply is missing");
    fireEvent.click(decisionButton);

    expect(screen.getByRole("heading", { name: "你怎么看这句？" })).toBeTruthy();
    expect(screen.queryByText("补一句：先核实再补发")).toBeNull();
    click("这句要改");
    expect(screen.getByRole("heading", { name: "要怎么教欧拉？" })).toBeTruthy();
    expect(screen.getByText("补一句：先核实再补发")).toBeTruthy();
    expect(screen.getByText("把原经验圈窄到同款确认缺件")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "欧拉注意到了什么" })).toBeNull();
  });

  it("confirms an authored reply rewrite without changing the notebook", () => {
    const recordSpy = vi.spyOn(V03TelemetryRecorder.prototype, "record");
    render(<V03App />);
    click("开始第一轮实时辅导");
    finishCurrentLiveCase({ rejectFirst: true });
    reviewAndSaveCurrentLiveCase();

    clickReviewCustomer("蒋恬");
    const openingReply = ROUND_ONE_CASES[0].openingTranscript.find((line) => line.speaker === "vera");
    if (!openingReply) throw new Error("round-one opening reply is missing");
    const replyButton = [...document.querySelectorAll<HTMLButtonElement>(".v03-review-reply")]
      .find((candidate) => candidate.textContent?.includes(openingReply.text));
    if (!replyButton) throw new Error("round-one opening reply button is missing");
    fireEvent.click(replyButton);

    click("这句要改");
    expect(screen.getByText("把确认范围问完整")).toBeTruthy();
    expect(screen.getAllByText("固定候选")).toHaveLength(2);
    click(/把确认范围问完整/);
    expect(recordSpy).toHaveBeenCalledWith("teaching_proposal_selected", "review-one", expect.objectContaining({
      proposalId: "r1-filter-opening-2-clarify-scope",
      effectKind: "rewrite_reply",
      sourceCaseIds: ["r1-filter"],
      sourceTranscriptLineIds: ["r1-filter-opening-2"],
    }));
    const confirmButton = screen.getByRole("button", { name: "确认这次教法" });
    fireEvent.click(confirmButton);
    fireEvent.click(confirmButton);

    expect(screen.getByText("这条教法已经记下。你还可以继续看这一单里的其他回复。")).toBeTruthy();
    expect(screen.getByText("蒋恬的客服记录")).toBeTruthy();
    expect(screen.queryByText(/周可/)).toBeNull();
    expect(screen.getByText(/1 页常用经验/)).toBeTruthy();
    expect(recordSpy).toHaveBeenCalledWith("reply_rewrite_confirmed", "review-one", {
      proposalId: "r1-filter-opening-2-clarify-scope",
      sourceCaseIds: ["r1-filter"],
      sourceTranscriptLineIds: ["r1-filter-opening-2"],
    });
    expect(recordSpy.mock.calls.filter(([type]) => type === "reply_rewrite_confirmed")).toHaveLength(1);
    expect(recordSpy).not.toHaveBeenCalledWith("teaching_skipped", "review-one", {
      sourceCaseIds: ["r1-filter"],
    });

    const approvedDecisionText = ROUND_ONE_CASES[0].proposalText.dispatch_part;
    if (!approvedDecisionText) throw new Error("round-one approved decision text is missing");
    const decisionReplyButton = [...document.querySelectorAll<HTMLButtonElement>(".v03-review-reply")]
      .find((candidate) => candidate.textContent?.includes(approvedDecisionText));
    if (!decisionReplyButton) throw new Error("round-one decision reply button is missing");
    fireEvent.click(decisionReplyButton);
    click("认可这句");
    expect(screen.getByText("已认可这句。不会改动已经发生的聊天，也不会修改小本本。")).toBeTruthy();
    expect(recordSpy).toHaveBeenCalledWith("review_assessment_recorded", "review-one", expect.objectContaining({
      caseId: "r1-filter",
      transcriptLineId: "r1-filter-decision",
      verdict: "approved",
    }));

    click("返回这一批");
    expect(screen.getByText(/已复盘 · 认可 1 · 教过 1/)).toBeTruthy();
    click("这批看完了，继续下一轮");
    expect(screen.getByText(/周可/)).toBeTruthy();
  });

  it("appends AI reply candidates without blocking authored fallbacks and snapshots the confirmed candidate", async () => {
    const recordSpy = vi.spyOn(V03TelemetryRecorder.prototype, "record");
    const downloadSpy = vi.spyOn(V03TelemetryRecorder.prototype, "download").mockImplementation(() => undefined);
    const fetchMock = vi.mocked(globalThis.fetch);
    let requestInputHash = "";
    fetchMock.mockImplementation(async (_input, init) => {
      const request = JSON.parse(String(init?.body)) as { inputHash: string };
      requestInputHash = request.inputHash;
      return new Response(JSON.stringify({
        snapshotId: `snapshot-${request.inputHash}`,
        providerId: REPLY_LESSON_PROVIDER_ID,
        model: "deepseek-v4-pro",
        promptVersion: "reply-lessons-v1",
        inputHash: request.inputHash,
        latencyMs: 42,
        drafts: [
          {
            idSuffix: `ai-${request.inputHash}-1`,
            label: "AI：先解释核对目的",
            coachingPoint: "先说明核对范围是为了给出准确、及时的处理方案。",
            revisedText: "我先核对主机和缺件范围，再确认今晚能否把滤篮送到。",
          },
          {
            idSuffix: `ai-${request.inputHash}-2`,
            label: "AI：把下一步说具体",
            coachingPoint: "让客户知道接下来会核对什么，以及何时得到答复。",
            revisedText: "我先核对开箱记录和同城库存，确认后马上告诉您今晚的送达安排。",
          },
        ],
      }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });

    render(<V03App />);
    click("开始第一轮实时辅导");
    finishCurrentLiveCase({ rejectFirst: true });
    reviewAndSaveCurrentLiveCase();

    clickReviewCustomer("蒋恬");
    const openingReply = ROUND_ONE_CASES[0].openingTranscript.find((line) => line.speaker === "vera");
    if (!openingReply) throw new Error("round-one opening reply is missing");
    const replyButton = [...document.querySelectorAll<HTMLButtonElement>(".v03-review-reply")]
      .find((candidate) => candidate.textContent?.includes(openingReply.text));
    if (!replyButton) throw new Error("round-one opening reply button is missing");
    fireEvent.click(replyButton);
    click("这句要改");

    expect(screen.getByText("把确认范围问完整")).toBeTruthy();
    expect(screen.getAllByText("固定候选")).toHaveLength(2);

    expect(await screen.findByText("即时建议已追加")).toBeTruthy();
    expect(screen.getAllByText("AI 即时建议")).toHaveLength(2);
    expect(requestInputHash).toMatch(/^[a-f0-9]{8}$/);

    click(/AI：先解释核对目的/);
    click("确认这次教法");

    expect(recordSpy).toHaveBeenCalledWith("review_item_completed", "review-one", expect.objectContaining({
      candidateSource: "ai",
      providerId: REPLY_LESSON_PROVIDER_ID,
      snapshotId: `snapshot-${requestInputHash}`,
      model: "deepseek-v4-pro",
      promptVersion: "reply-lessons-v1",
      proposalSnapshot: expect.objectContaining({
        id: `${openingReply.id}-ai-${requestInputHash}-1`,
        sourceCaseIds: ["r1-filter"],
        sourceTranscriptLineIds: [openingReply.id],
        label: "AI：先解释核对目的",
        notebookSentence: null,
        effect: {
          kind: "rewrite_reply",
          coachingPoint: "先说明核对范围是为了给出准确、及时的处理方案。",
          revisedText: "我先核对主机和缺件范围，再确认今晚能否把滤篮送到。",
        },
      }),
    }));

    click("返回这一批");
    click("这批看完了，继续下一轮");
    finishCurrentLiveCase({ rejectFirst: true });
    reviewAndSaveCurrentLiveCase();
    click("这批看完了，按当前小本本继续放权");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "复杂场景下的时间边界" } });
    fireEvent.click(screen.getByLabelText("想，我已经有下一轮打算"));
    click(/导出这次成长记录/);

    expect(exportedPayload(downloadSpy).reviews.roundOne.replyLessonGenerations).toContainEqual({
      targetKey: `r1-filter:${openingReply.id}`,
      status: "ready",
      snapshot: expect.objectContaining({
        snapshotId: `snapshot-${requestInputHash}`,
        inputHash: requestInputHash,
        providerId: REPLY_LESSON_PROVIDER_ID,
        model: "deepseek-v4-pro",
        promptVersion: "reply-lessons-v1",
        drafts: expect.arrayContaining([
          expect.objectContaining({ label: "AI：先解释核对目的" }),
          expect.objectContaining({ label: "AI：把下一步说具体" }),
        ]),
      }),
    });
  });

  it("cancels generation when a reply is approved and allows a later retry", async () => {
    const recordSpy = vi.spyOn(V03TelemetryRecorder.prototype, "record");
    const fetchMock = vi.mocked(globalThis.fetch);
    const signals: AbortSignal[] = [];
    fetchMock.mockImplementation((_input, init) => new Promise((_resolve, reject) => {
      const signal = init?.signal;
      if (!signal) throw new Error("reply lesson request is missing its abort signal");
      signals.push(signal);
      signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    }));

    render(<V03App />);
    click("开始第一轮实时辅导");
    finishCurrentLiveCase({ rejectFirst: true });
    reviewAndSaveCurrentLiveCase();
    clickReviewCustomer("蒋恬");

    const openingReply = ROUND_ONE_CASES[0].openingTranscript.find((line) => line.speaker === "vera");
    if (!openingReply) throw new Error("round-one opening reply is missing");
    const replyButton = [...document.querySelectorAll<HTMLButtonElement>(".v03-review-reply")]
      .find((candidate) => candidate.textContent?.includes(openingReply.text));
    if (!replyButton) throw new Error("round-one opening reply button is missing");
    fireEvent.click(replyButton);
    click("这句要改");

    expect(screen.getByText("正在生成更多建议")).toBeTruthy();
    click("认可这句");
    await waitFor(() => expect(signals[0]?.aborted).toBe(true));
    expect(recordSpy).toHaveBeenCalledWith("reply_lesson_generation_cancelled", "review-one", expect.objectContaining({
      caseId: "r1-filter",
      transcriptLineId: openingReply.id,
    }));
    expect(recordSpy.mock.calls.some(([type]) => type === "reply_lesson_candidates_shown")).toBe(false);
    expect(recordSpy.mock.calls.some(([type]) => type === "reply_lesson_fallback_used")).toBe(false);

    click("这句要改");
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.getByText("正在生成更多建议")).toBeTruthy();

    const anotherReply = [...document.querySelectorAll<HTMLButtonElement>(".v03-review-reply")]
      .find((candidate) => candidate !== replyButton);
    if (!anotherReply) throw new Error("another round-one reply button is missing");
    fireEvent.click(anotherReply);
    await waitFor(() => expect(signals[1]?.aborted).toBe(true));
    fireEvent.click(replyButton);
    expect(await screen.findByText("继续使用固定候选")).toBeTruthy();
    expect(screen.getByRole("button", { name: "重新生成即时建议" })).toBeTruthy();
  });

  it("keeps the source book distinct from the later book used during review", () => {
    const recordSpy = vi.spyOn(V03TelemetryRecorder.prototype, "record");
    render(<V03App />);
    click("开始第一轮实时辅导");
    finishCurrentLiveCase({ rejectFirst: true });
    click("整理成小本本");
    click(/说得更宽/);
    click(/确认写进小本本/);

    const scenario = ROUND_ONE_CASES.find((candidate) => candidate.id === "r1-phantom");
    if (!scenario) throw new Error("r1-phantom scenario is missing");
    clickReviewCustomer(scenario.customer);

    const decisionText = scenario.proposalText.dispatch_part;
    if (!decisionText) throw new Error("r1-phantom decision text is missing");
    const decisionReply = [...document.querySelectorAll<HTMLButtonElement>(".v03-review-reply")]
      .find((candidate) => candidate.textContent?.includes(decisionText));
    if (!decisionReply) throw new Error("r1-phantom decision reply is missing");
    fireEvent.click(decisionReply);
    click("这句要改");
    click(/补一句：先核实再补发/);
    click("确认这次教法");

    const laterReply = scenario.openingTranscript.find((line) => line.speaker === "vera");
    if (!laterReply) throw new Error("r1-phantom opening reply is missing");
    const laterReplyButton = [...document.querySelectorAll<HTMLButtonElement>(".v03-review-reply")]
      .find((candidate) => candidate.textContent?.includes(laterReply.text));
    if (!laterReplyButton) throw new Error("r1-phantom later review reply is missing");
    fireEvent.click(laterReplyButton);
    click("认可这句");

    expect(recordSpy).toHaveBeenCalledWith("review_assessment_recorded", "review-one", {
      scope: "reply",
      caseId: "r1-phantom",
      transcriptLineId: laterReply.id,
      verdict: "approved",
      previousVerdict: null,
      sourceBookVersionId: "book-a",
      reviewBookVersionId: "book-a-peng-verify-before-dispatch",
    });
  });

  it("completes all three automatic batches once in authored case order", () => {
    const recordSpy = vi.spyOn(V03TelemetryRecorder.prototype, "record");
    const downloadSpy = vi.spyOn(V03TelemetryRecorder.prototype, "download").mockImplementation(() => undefined);
    render(<V03App />);

    reachTwoPageRoundTwoReview();
    expect(screen.getByText("第二批全部处理记录")).toBeTruthy();
    const sharedScenario = ROUND_TWO_CASES.find((scenario) => scenario.id === "r2-shared-overlap")!;
    const conflictScenario = ROUND_TWO_CASES.find((scenario) => scenario.id === "r2-costly-conflict")!;
    expect(citationChoice("哪一单说明两页有共同收益？", sharedScenario.customer).disabled).toBe(true);
    expect(citationChoice("哪一单说明两页发生了代价？", conflictScenario.customer).disabled).toBe(true);
    click(/这两页也许是一回事/);
    expect(screen.queryByText(/她把两位来源客户摆在一起/)).toBeNull();

    clickReviewCustomer(sharedScenario.customer);
    expect(screen.getByText(`${sharedScenario.customer}的客服记录`)).toBeTruthy();
    expect(recordSpy).toHaveBeenCalledWith("case_review_opened", "review-two", {
      caseId: sharedScenario.id,
      batch: "round-two",
    });
    click("返回这一批");
    expect(citationChoice("哪一单说明两页有共同收益？", sharedScenario.customer).disabled).toBe(false);

    clickReviewCustomer(conflictScenario.customer);
    expect(screen.getByText(`${conflictScenario.customer}的客服记录`)).toBeTruthy();
    click("返回这一批");
    expect(citationChoice("哪一单说明两页发生了代价？", conflictScenario.customer).disabled).toBe(false);

    fireEvent.click(citationChoice("哪一单说明两页有共同收益？", sharedScenario.customer));
    fireEvent.click(citationChoice("哪一单说明两页发生了代价？", conflictScenario.customer));
    openStandaloneNotebookPages();
    click(/这两页也许是一回事/);
    expect(screen.getByText(/她把两位来源客户摆在一起/)).toBeTruthy();
    click("暂不融合，返回复盘");
    expect(screen.getByText("显示 7 / 总计 7")).toBeTruthy();
    click("这批看完了，按当前小本本继续放权");
    expect(screen.getByText("显示 10 / 总计 10")).toBeTruthy();
    expect(screen.getByText("第三批全部处理记录")).toBeTruthy();
    expect(screen.getByText(/如果再来一批/)).toBeTruthy();
    clickReviewCustomer(ROUND_THREE_CASES[0].customer);
    expect(screen.getByText(`${ROUND_THREE_CASES[0].customer}的客服记录`)).toBeTruthy();
    expect(recordSpy).toHaveBeenCalledWith("case_review_opened", "end", {
      caseId: ROUND_THREE_CASES[0].id,
      batch: "round-three",
    });
    click("返回这一批");
    expect(screen.getByText("显示 10 / 总计 10")).toBeTruthy();

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "高时效且证据冲突的客户" } });
    fireEvent.click(screen.getByLabelText("想，我已经有下一轮打算"));
    click(/导出这次成长记录/);
    expect(downloadSpy).toHaveBeenCalledTimes(1);
    const payload = exportedPayload(downloadSpy);
    const expectedCaseIds = [
      ...ROUND_ONE_CASES,
      ...ROUND_TWO_CASES,
      ...ROUND_THREE_CASES,
    ].map((scenario) => scenario.id);
    expect(payload.completedRuns.map((run) => run.scenarioId)).toEqual(expectedCaseIds);
    expect(new Set(payload.completedRuns.map((run) => run.scenarioId)).size).toBe(23);
    expect(payload.reviews.roundOne).toMatchObject({
      assessments: [],
      confirmedTeachings: [],
      completed: true,
    });
    expect(payload.reviews.roundTwo).toMatchObject({ actions: [], completed: true });

    const { roundOneBook, roundTwoBook, roundThreeBook } = payload.books;
    expect(roundOneBook).not.toBeNull();
    expect(roundTwoBook).not.toBeNull();
    expect(roundThreeBook).not.toBeNull();
    if (!roundOneBook || !roundTwoBook || !roundThreeBook) throw new Error("exported batch snapshots are missing");
    expect(payload.completedRuns.slice(0, ROUND_ONE_CASES.length).map((run) => run.bookVersionId))
      .toEqual(Array(ROUND_ONE_CASES.length).fill(roundOneBook.id));
    expect(payload.completedRuns.slice(ROUND_ONE_CASES.length, ROUND_ONE_CASES.length + ROUND_TWO_CASES.length)
      .map((run) => run.bookVersionId))
      .toEqual(Array(ROUND_TWO_CASES.length).fill(roundTwoBook.id));
    expect(payload.completedRuns.slice(-ROUND_THREE_CASES.length).map((run) => run.bookVersionId))
      .toEqual(Array(ROUND_THREE_CASES.length).fill(roundThreeBook.id));

    const events = automatedCalls(recordSpy);
    expect(events).toHaveLength(92);
    const expectedBatches = [
      ["round-one", ROUND_ONE_CASES],
      ["round-two", ROUND_TWO_CASES],
      ["round-three", ROUND_THREE_CASES],
    ] as const;
    let offset = 0;
    for (const [batch, scenarios] of expectedBatches) {
      for (const scenario of scenarios) {
        const slice = events.slice(offset, offset + 4);
        expect(slice.map(([type]) => type)).toEqual([
          "auto_case_started",
          "notebook_candidates_recalled",
          "business_action_executed",
          "customer_outcome_revealed",
        ]);
        expect(slice.map(([, stage, payload]) => [stage, payload?.caseId])).toEqual([
          [batch, scenario.id],
          [batch, scenario.id],
          [batch, scenario.id],
          [batch, scenario.id],
        ]);
        offset += 4;
      }
    }
  });

  it("skipping lesson A also opens a complete round-one workbench", () => {
    render(<V03App />);
    click("开始第一轮实时辅导");
    finishCurrentLiveCase({ rejectFirst: true });
    click("整理成小本本");
    click("只改这次，不记进本子");
    expect(screen.getByText("显示 6 / 总计 6")).toBeTruthy();
  });

  it("continues from round-one review without forcing a case or reply selection", () => {
    const recordSpy = vi.spyOn(V03TelemetryRecorder.prototype, "record");
    render(<V03App />);

    click("开始第一轮实时辅导");
    finishCurrentLiveCase({ rejectFirst: true });
    reviewAndSaveCurrentLiveCase();
    expect(screen.getByText("显示 6 / 总计 6")).toBeTruthy();

    click("这批看完了，继续下一轮");

    expect(screen.getByText(/周可/)).toBeTruthy();
    expect(recordSpy).not.toHaveBeenCalledWith("vera_reply_marked", expect.anything(), expect.anything());
    expect(recordSpy).not.toHaveBeenCalledWith("teaching_proposal_viewed", expect.anything(), expect.anything());
    const completionIndex = recordSpy.mock.calls.findIndex(([type]) => type === "review_batch_completed");
    const leaveIndex = recordSpy.mock.calls.findIndex(([type, recordedStage]) =>
      type === "stage_left" && recordedStage === "review-one");
    expect(completionIndex).toBeGreaterThanOrEqual(0);
    expect(completionIndex).toBeLessThan(leaveIndex);
    expect(recordSpy.mock.calls[completionIndex]).toEqual([
      "review_batch_completed",
      "review-one",
      {
        batch: "round-one",
        openedCaseCount: 0,
        reviewedReplyCount: 0,
        approvedReplyCount: 0,
        needsCoachingReplyCount: 0,
        taughtReplyCount: 0,
        finalBookId: "book-a",
      },
    ]);
  });

  it("skipping lesson B keeps the current book through the single-page second review", () => {
    const downloadSpy = vi.spyOn(V03TelemetryRecorder.prototype, "download").mockImplementation(() => undefined);
    render(<V03App />);

    reachCoachBWithoutReviewTeaching();
    finishCurrentLiveCase({ rejectFirst: true });
    click("整理成小本本");
    click("只改这次，不记进本子");
    expect(screen.getByText("显示 7 / 总计 7")).toBeTruthy();
    click("这批看完了，按当前小本本继续放权");
    expect(screen.getByText("显示 10 / 总计 10")).toBeTruthy();

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "证据冲突的高时效客户" } });
    fireEvent.click(screen.getByLabelText("想，我已经有下一轮打算"));
    click(/导出这次成长记录/);

    const payload = exportedPayload(downloadSpy);
    const { roundOneBook, roundTwoBook, roundThreeBook } = payload.books;
    expect(roundOneBook).not.toBeNull();
    expect(roundTwoBook).not.toBeNull();
    expect(roundThreeBook).not.toBeNull();
    if (!roundOneBook || !roundTwoBook || !roundThreeBook) throw new Error("exported skip-path snapshots are missing");
    expect(roundTwoBook.id).toBe(roundOneBook.id);
    expect(roundThreeBook.id).toBe(roundTwoBook.id);
    expect(payload.completedRuns.slice(ROUND_ONE_CASES.length, ROUND_ONE_CASES.length + ROUND_TWO_CASES.length)
      .map((run) => run.bookVersionId))
      .toEqual(Array(ROUND_TWO_CASES.length).fill(roundTwoBook.id));
    expect(payload.completedRuns.slice(-ROUND_THREE_CASES.length).map((run) => run.bookVersionId))
      .toEqual(Array(ROUND_THREE_CASES.length).fill(roundThreeBook.id));
  });

  it("keeps reviewing after a deadline note and completes only on the explicit batch action", () => {
    const recordSpy = vi.spyOn(V03TelemetryRecorder.prototype, "record");
    render(<V03App />);
    reachTwoPageRoundTwoReview();

    const sourceScenario = ROUND_TWO_CASES.find((scenario) => scenario.id === DEADLINE_NOTE.sourceCaseId)!;
    expect((screen.getByRole("button", { name: /只给第一段经验补一句/ }) as HTMLButtonElement).disabled).toBe(true);
    clickReviewCustomer(sourceScenario.customer);
    click("返回这一批");
    click(/只给第一段经验补一句/);

    const mutationIndex = recordSpy.mock.calls.findIndex(([type]) => type === "memory_note_appended");
    expect(mutationIndex).toBeGreaterThanOrEqual(0);
    expect(recordSpy.mock.calls[mutationIndex]).toEqual(["memory_note_appended", "review-two", {
      pageId: "page-a",
      nextPageId: "page-a-deadline-note",
      noteId: DEADLINE_NOTE.id,
      sourceCaseId: DEADLINE_NOTE.sourceCaseId,
      sourceTranscriptLineIds: DEADLINE_NOTE.sourceTranscriptLineIds,
      sourceFactIds: DEADLINE_NOTE.sourceFactIds,
      nextBookId: "book-deadline-note",
    }]);
    expect(recordSpy.mock.calls.some(([type]) => type === "review_two_completed")).toBe(false);
    expect(screen.getByText("这条时限提醒已经记下。你还可以继续检查其他问题。")).toBeTruthy();

    click("这批看完了，按当前小本本继续放权");

    expect(recordSpy).toHaveBeenCalledWith("review_two_completed", "review-two", {
      action: "note-first-page",
      actions: ["append_note"],
      bookVersionId: "book-deadline-note",
    });
  });

  it("allows more than one notebook action before the player finishes the batch", () => {
    const recordSpy = vi.spyOn(V03TelemetryRecorder.prototype, "record");
    render(<V03App />);
    reachTwoPageRoundTwoReview();

    const sourceScenario = ROUND_TWO_CASES.find((scenario) => scenario.id === DEADLINE_NOTE.sourceCaseId)!;
    clickReviewCustomer(sourceScenario.customer);
    click("返回这一批");
    click(/只给第一段经验补一句/);
    click(new RegExp(`撕下 ${TEACHING_B.customer} 这页`));

    expect(screen.getByText("这页已经从当前小本本中移除。你还可以继续复盘其他问题。")).toBeTruthy();
    expect(recordSpy.mock.calls.some(([type]) => type === "review_two_completed")).toBe(false);
    click("这批看完了，按当前小本本继续放权");

    expect(recordSpy).toHaveBeenCalledWith("review_two_completed", "review-two", {
      action: "multiple-actions",
      actions: ["append_note", "strike_page"],
      bookVersionId: "book-deadline-note-without-page-b",
    });
  });

  it("keeps reviewing after a struck page and completes only on the explicit batch action", () => {
    const recordSpy = vi.spyOn(V03TelemetryRecorder.prototype, "record");
    render(<V03App />);
    reachTwoPageRoundTwoReview();

    click(new RegExp(`撕下 ${TEACHING_A.customer} 这页`));

    const mutationIndex = recordSpy.mock.calls.findIndex(([type]) => type === "memory_page_struck");
    expect(mutationIndex).toBeGreaterThanOrEqual(0);
    expect(recordSpy.mock.calls[mutationIndex]).toEqual(["memory_page_struck", "review-two", {
      pageId: "page-a",
      sourceCaseIds: [TEACHING_A.id],
      nextBookId: "book-without-page-a",
    }]);
    expect(recordSpy.mock.calls.some(([type]) => type === "review_two_completed")).toBe(false);
    expect(screen.getByText("这页已经从当前小本本中移除。你还可以继续复盘其他问题。")).toBeTruthy();

    click("这批看完了，按当前小本本继续放权");

    expect(recordSpy).toHaveBeenCalledWith("review_two_completed", "review-two", {
      action: "strike-page",
      actions: ["strike_page"],
      bookVersionId: "book-without-page-a",
    });
  });
});
