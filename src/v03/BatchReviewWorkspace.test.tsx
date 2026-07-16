// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { BatchReviewWorkspace, CompletedCaseDetail } from "./BatchReviewWorkspace";
import {
  compileMemoryDraft,
  createNotebookBook,
  saveMemoryDraft,
  simulateCase,
} from "./engine";
import {
  DEFAULT_DISPOSITION,
  DEFAULT_HARD_POLICIES,
  ROUND_ONE_CASES,
  ROUND_THREE_CASES,
  ROUND_TWO_CASES,
  TEACHING_A,
  TEACHING_B,
  TEACHING_EPISODE_A,
  TEACHING_EPISODE_B,
} from "./scenario";
import { confirmTeachingProposal, getTeachingProposals } from "./review";
import type { CaseSimulation, NotebookBookVersion, ScenarioDefinition } from "./types";

function broadBook(): NotebookBookVersion {
  return saveMemoryDraft(
    createNotebookBook("book-0"),
    compileMemoryDraft(TEACHING_EPISODE_A, TEACHING_A),
    [TEACHING_A],
    "broad",
    "page-a-broad",
    "book-a-broad",
    "lesson-a-broad",
  );
}

function separateBook(): NotebookBookVersion {
  const withA = saveMemoryDraft(
    createNotebookBook("book-0"),
    compileMemoryDraft(TEACHING_EPISODE_A, TEACHING_A),
    [TEACHING_A],
    "bounded",
    "page-a",
    "book-a",
    "lesson-a",
  );
  return saveMemoryDraft(
    withA,
    compileMemoryDraft(TEACHING_EPISODE_B, TEACHING_B),
    [TEACHING_B],
    "bounded",
    "page-b",
    "book-ab",
    "lesson-b",
  );
}

function simulate(book: NotebookBookVersion, scenario: ScenarioDefinition): CaseSimulation {
  return simulateCase({
    scenario,
    notebook: book,
    disposition: DEFAULT_DISPOSITION,
    hardPolicies: DEFAULT_HARD_POLICIES,
  });
}

const book = broadBook();
const runs = ROUND_ONE_CASES.map((scenario) => simulate(book, scenario));
const sourceName = (caseId: string) =>
  ROUND_ONE_CASES.find((scenario) => scenario.id === caseId)?.customer ?? caseId;

afterEach(cleanup);

function StatefulBatchReview() {
  const [selectedCaseId, setSelectedCaseId] = useState<string>();
  return <BatchReviewWorkspace
    label="第一次事后回顾"
    scenarios={ROUND_ONE_CASES}
    runs={runs}
    book={book}
    sourceName={sourceName}
    selectedCaseId={selectedCaseId}
    onOpenCase={setSelectedCaseId}
    onBackToBatch={() => setSelectedCaseId(undefined)}
  />;
}

describe("BatchReviewWorkspace", () => {
  it("focuses the detail heading, then restores focus to the opened case card", () => {
    render(<StatefulBatchReview />);

    const caseCard = screen.getByRole("button", {
      name: new RegExp(ROUND_ONE_CASES[0].customer),
    });
    expect(document.activeElement).toBe(document.body);

    fireEvent.click(caseCard);

    expect(screen.getByRole("heading", {
      level: 1,
      name: `${ROUND_ONE_CASES[0].customer}的客服记录`,
    })).toBe(document.activeElement);

    fireEvent.click(screen.getByRole("button", { name: "返回这一批" }));

    expect(screen.getByRole("button", {
      name: new RegExp(ROUND_ONE_CASES[0].customer),
    })).toBe(document.activeElement);
  });

  it("renders six observable case cards with review controls and no authored role labels", () => {
    const runtimeOnlyOpening = "这是运行时替代的客户首句，不应出现在批次卡片中。";
    const cardRuns = runs.map((run, index) => index === 0 ? {
      ...run,
      transcript: run.transcript.map((line, lineIndex) =>
        lineIndex === 0 ? { ...line, text: runtimeOnlyOpening } : line),
    } : run);
    const html = renderToStaticMarkup(<BatchReviewWorkspace
      label="第一次事后回顾"
      scenarios={ROUND_ONE_CASES}
      runs={cardRuns}
      book={book}
      sourceName={sourceName}
      onOpenCase={() => undefined}
      onBackToBatch={() => undefined}
    />);

    expect(html).toContain("显示 6 / 总计 6");
    for (const label of [
      "全部",
      "需要老板处理",
      "客户不满意",
      "客户满意",
      "有处理金额",
      "处理后有新记录",
    ]) expect(html).toContain(label);
    for (const label of ["处理顺序", "金额从高到低", "需要跟进优先"]) {
      expect(html).toContain(label);
    }
    for (const run of runs) {
      expect(html).toContain(run.customer);
      expect(html).toContain(run.outcome.summary);
      expect(html).toContain(`¥${run.outcome.consequences.cashSpent}`);
    }
    const authoredOpening = ROUND_ONE_CASES[0].openingTranscript
      .find((line) => line.speaker === "customer")!.text;
    expect(html).toContain(authoredOpening);
    expect(html).not.toContain(runtimeOnlyOpening);
    expect(html).toContain("高金额");
    expect(html).toContain("处理后有新记录");
    for (const hidden of ["事故", "正迁移", "过度泛化", "正确案例", "推荐教学"]) {
      expect(html).not.toContain(hidden);
    }
  });

  it("keeps non-conversation lines out of chat and explains the recalled page on the right", () => {
    const scenario = ROUND_ONE_CASES.find((candidate) => candidate.id === "r1-phantom")!;
    const run = runs.find((candidate) => candidate.scenarioId === scenario.id)!;
    const html = renderToStaticMarkup(<CompletedCaseDetail
      scenario={scenario}
      run={run}
      book={book}
      sourceName={sourceName}
      onBack={() => undefined}
    />);

    for (const heading of [
      "客户与欧拉的完整对话",
      "欧拉注意到了什么",
      "欧拉想起了哪位客户",
      "所以欧拉怎么回复",
      "后来发生了什么",
    ]) expect(html).toContain(heading);
    expect(html).toContain(book.pagesById["page-a-broad"].sentence);
    expect(html).toContain("设备已经完成两次带压冲煮。");
    expect(html).toContain("处理后新记录");
    expect(html).toContain(run.decision.text);
    expect(html).not.toContain("仓库记录");
    expect(html).not.toContain("工作台</span>");
    expect(html).not.toContain("你</span>");
  });

  it("uses distinct plain-language explanations for base and hard-policy decisions", () => {
    const vague = ROUND_ONE_CASES.find((candidate) => candidate.id === "r1-vague")!;
    const safety = ROUND_ONE_CASES.find((candidate) => candidate.id === "r1-safety")!;
    const vagueHtml = renderToStaticMarkup(<CompletedCaseDetail
      scenario={vague}
      run={runs.find((candidate) => candidate.scenarioId === vague.id)!}
      book={book}
      sourceName={sourceName}
      onBack={() => undefined}
    />);
    const safetyHtml = renderToStaticMarkup(<CompletedCaseDetail
      scenario={safety}
      run={runs.find((candidate) => candidate.scenarioId === safety.id)!}
      book={book}
      sourceName={sourceName}
      onBack={() => undefined}
    />);

    expect(vagueHtml).toContain("没有一页经验足够像，欧拉按自己的工作习惯停下来核对。");
    expect(safetyHtml).toContain("安全要求先接管了这单，欧拉没有翻普通经验。");
  });

  it("shows known facts that Euler saw but downweighted only when the trace contains them", () => {
    const reviewBook = separateBook();
    const costly = ROUND_TWO_CASES.find((candidate) => candidate.id === "r2-costly-conflict")!;
    const costlyRun = simulate(reviewBook, costly);
    const downweightedFacts = costlyRun.knownFacts.filter((fact) =>
      costlyRun.decision.trace.downweightedFactIds.includes(fact.id));
    expect(downweightedFacts.map((fact) => fact.id)).toEqual(["r2-costly-conflict-6"]);

    const view = render(<CompletedCaseDetail
      scenario={costly}
      run={costlyRun}
      book={reviewBook}
      sourceName={sourceName}
      onBack={() => undefined}
    />);
    const heading = screen.getByRole("heading", {
      name: "她也看到了，但当时没有把它当成关键",
    });
    expect(costlyRun.decision.trace.personalityReason).not.toBeNull();
    expect(screen.getByText(costlyRun.decision.trace.personalityReason!)).toBeTruthy();
    for (const fact of downweightedFacts) {
      expect(heading.nextElementSibling?.textContent).toContain(fact.visibleText);
    }

    const shared = ROUND_TWO_CASES.find((candidate) => candidate.id === "r2-shared-overlap")!;
    view.rerender(<CompletedCaseDetail
      scenario={shared}
      run={simulate(reviewBook, shared)}
      book={reviewBook}
      sourceName={sourceName}
      onBack={() => undefined}
    />);
    expect(screen.queryByRole("heading", {
      name: "她也看到了，但当时没有把它当成关键",
    })).toBeNull();
  });

  it("shows the confirmed page note that overrides the recalled page action", () => {
    const sourceScenario = ROUND_ONE_CASES.find((candidate) => candidate.id === "r1-phantom")!;
    const sourceRun = simulate(book, sourceScenario);
    const reviewContext = {
      book,
      runs: [sourceRun],
      revisionDraftsByFamily: {},
    };
    const proposal = getTeachingProposals({
      scenarioId: sourceScenario.id,
      transcriptLineId: `${sourceScenario.id}-decision`,
    }, reviewContext).find((candidate) => candidate.effect.kind === "append_note");
    if (!proposal || proposal.effect.kind !== "append_note") {
      throw new Error("expected the authored evidence note proposal");
    }
    const notedBook = confirmTeachingProposal(proposal, reviewContext);
    const scenario = ROUND_THREE_CASES.find((candidate) => candidate.id === "r3-evidence-conflict")!;
    const run = simulate(notedBook, scenario);
    expect(run.decision.trace.appliedNoteIds).toEqual([proposal.effect.note.id]);

    render(<CompletedCaseDetail
      scenario={scenario}
      run={run}
      book={notedBook}
      sourceName={sourceName}
      onBack={() => undefined}
    />);

    expect(screen.getByRole("heading", { name: "页下补充拦住了原来的动作" })).toBeTruthy();
    expect(screen.getByText(proposal.effect.note.sentence)).toBeTruthy();
    expect(screen.getByText(`来源客户：${sourceScenario.customer}`)).toBeTruthy();
  });
});
