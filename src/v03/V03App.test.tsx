// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MockInstance } from "vitest";
import { V03App } from "./V03App";
import { DEADLINE_NOTE, ROUND_ONE_CASES, ROUND_THREE_CASES, ROUND_TWO_CASES, TEACHING_A } from "./scenario";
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

function reachCoachBWithoutReviewTeaching(): void {
  click("开始第一轮实时辅导");
  click("完成这单，听她怎么记");
  click(/把这句话存进本子/);
  expect(screen.getByText("显示 6 / 总计 6")).toBeTruthy();

  click(/彭昊/);
  const runtimeReplies = [...document.querySelectorAll<HTMLButtonElement>(".v03-review-reply")];
  fireEvent.click(runtimeReplies[runtimeReplies.length - 1]);
  click(/这次先不教/);
  click("确认这次教学");
  expect(screen.getByText(/周可/)).toBeTruthy();
}

function reachTwoPageRoundTwoReview(): void {
  reachCoachBWithoutReviewTeaching();
  click("完成这单，听她怎么记");
  click(/把这句话存进本子/);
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
}

function exportedPayload(spy: MockInstance<V03TelemetryRecorder["download"]>): ExportPayload {
  return spy.mock.calls[0][0] as unknown as ExportPayload;
}

describe("V03App automatic rounds", () => {
  beforeEach(() => {
    Object.defineProperty(window, "scrollTo", { configurable: true, value: vi.fn() });
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("launches round one once and immediately opens its complete workbench", () => {
    const recordSpy = vi.spyOn(V03TelemetryRecorder.prototype, "record");
    const view = render(<V03App />);

    click("开始第一轮实时辅导");
    click("完成这单，听她怎么记");
    click(/把这句话存进本子/);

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
    click("算了，仍然保留两页");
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
    click("完成这单，听她怎么记");
    click("这次不教，直接放权");
    expect(screen.getByText("显示 6 / 总计 6")).toBeTruthy();
  });

  it("skipping lesson B keeps the current book through the single-page second review", () => {
    const downloadSpy = vi.spyOn(V03TelemetryRecorder.prototype, "download").mockImplementation(() => undefined);
    render(<V03App />);

    reachCoachBWithoutReviewTeaching();
    click("完成这单，听她怎么记");
    click("这次不教，直接放权");
    expect(screen.getByText("显示 7 / 总计 7")).toBeTruthy();
    click("这次不教，按现在的她继续放权");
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

  it("records the inspected deadline note mutation immediately before review completion", () => {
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
    expect(recordSpy.mock.calls.slice(mutationIndex, mutationIndex + 2)).toEqual([
      ["memory_note_appended", "review-two", {
        pageId: "page-a",
        nextPageId: "page-a-deadline-note",
        noteId: DEADLINE_NOTE.id,
        sourceCaseId: DEADLINE_NOTE.sourceCaseId,
        sourceTranscriptLineIds: DEADLINE_NOTE.sourceTranscriptLineIds,
        sourceFactIds: DEADLINE_NOTE.sourceFactIds,
        nextBookId: "book-deadline-note",
      }],
      ["review_two_completed", "review-two", {
        action: "note-first-page",
        bookVersionId: "book-deadline-note",
      }],
    ]);
  });

  it("records a struck page mutation immediately before review completion", () => {
    const recordSpy = vi.spyOn(V03TelemetryRecorder.prototype, "record");
    render(<V03App />);
    reachTwoPageRoundTwoReview();

    click(new RegExp(`撕下 ${TEACHING_A.customer} 这页`));

    const mutationIndex = recordSpy.mock.calls.findIndex(([type]) => type === "memory_page_struck");
    expect(mutationIndex).toBeGreaterThanOrEqual(0);
    expect(recordSpy.mock.calls.slice(mutationIndex, mutationIndex + 2)).toEqual([
      ["memory_page_struck", "review-two", {
        pageId: "page-a",
        sourceCaseIds: [TEACHING_A.id],
        nextBookId: "book-without-page-a",
      }],
      ["review_two_completed", "review-two", {
        action: "strike-page",
        bookVersionId: "book-without-page-a",
      }],
    ]);
  });
});
