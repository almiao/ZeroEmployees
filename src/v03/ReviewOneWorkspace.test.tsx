// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReviewOneWorkspace } from "./ReviewOneWorkspace";
import { partitionTranscript } from "./batchReview";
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
  TEACHING_A,
  TEACHING_B,
  TEACHING_EPISODE_A,
} from "./scenario";
import type { NotebookBookVersion, PlayerReviewAssessment, TeachingProposal } from "./types";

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

const book = broadBook();
const runs = ROUND_ONE_CASES.map((scenario) => simulateCase({
  scenario,
  notebook: book,
  disposition: DEFAULT_DISPOSITION,
  hardPolicies: DEFAULT_HARD_POLICIES,
}));
const sourceName = (caseId: string) =>
  ROUND_ONE_CASES.find((scenario) => scenario.id === caseId)?.customer ?? caseId;
const proposal: TeachingProposal = {
  id: "interaction-proposal",
  sourceCaseIds: [ROUND_ONE_CASES[0].id],
  sourceTranscriptLineIds: [`${ROUND_ONE_CASES[0].id}-decision`],
  label: "把这条回复带回小本本",
  notebookSentence: "先核对当前事实。",
  effect: { kind: "revise_scope", pageId: "page-a-broad", scope: "exact" },
};

function keepProposal(caseId: string, transcriptLineId: string): TeachingProposal {
  return {
    id: `${caseId}-${transcriptLineId}-keep`,
    sourceCaseIds: [caseId],
    sourceTranscriptLineIds: [transcriptLineId],
    label: "这次先不教",
    notebookSentence: null,
    effect: { kind: "keep_book" },
  };
}

function rewriteProposal(caseId: string, transcriptLineId: string): TeachingProposal {
  return {
    id: `${transcriptLineId}-rewrite-clearly`,
    sourceCaseIds: [caseId],
    sourceTranscriptLineIds: [transcriptLineId],
    label: "把这句说得更清楚",
    notebookSentence: null,
    effect: {
      kind: "rewrite_reply",
      coachingPoint: "说清当前判断和下一步。",
      revisedText: "我先核对当前事实，确认后马上告诉您下一步。",
    },
  };
}

describe("teaching transcript partition", () => {
  it("keeps every authored line in one operational partition", () => {
    for (const [teachingCase, conversationCount, businessRecordCount] of [
      [TEACHING_A, 5, 2],
      [TEACHING_B, 5, 1],
    ] as const) {
      const opening = partitionTranscript(teachingCase.openingTranscript);
      expect(opening.conversation).toHaveLength(conversationCount);
      expect(opening.coaching).toHaveLength(0);
      expect(opening.businessRecords).toHaveLength(businessRecordCount);
      expect([
        ...opening.conversation,
        ...opening.coaching,
        ...opening.businessRecords,
      ]).toHaveLength(teachingCase.openingTranscript.length);
    }
  });
});

function buttonForText(text: string): HTMLButtonElement {
  const button = screen.getAllByText(text)
    .map((element) => element.closest("button"))
    .find((element): element is HTMLButtonElement => element instanceof HTMLButtonElement);
  if (!(button instanceof HTMLButtonElement)) throw new Error(`no button contains ${text}`);
  return button;
}

afterEach(cleanup);

function StatefulReview({
  onOpen,
  onConfirm,
  onSkip,
}: {
  onOpen: (caseId: string) => void;
  onConfirm: (proposalId: string | undefined) => void;
  onSkip: () => void;
}) {
  const [selectedCaseId, setSelectedCaseId] = useState<string>();
  const [selectedLineId, setSelectedLineId] = useState<string>();
  const [selectedProposalId, setSelectedProposalId] = useState<string>();
  const [assessments, setAssessments] = useState<PlayerReviewAssessment[]>([]);
  const availableProposals = !selectedCaseId || !selectedLineId
    ? []
    : selectedLineId === `${selectedCaseId}-decision`
      ? [proposal, keepProposal(selectedCaseId, selectedLineId)]
      : [rewriteProposal(selectedCaseId, selectedLineId), keepProposal(selectedCaseId, selectedLineId)];

  return <ReviewOneWorkspace
    scenarios={ROUND_ONE_CASES}
    runs={runs}
    book={book}
    sourceName={sourceName}
    selectedCaseId={selectedCaseId}
    selectedTranscriptLineId={selectedLineId}
    selectedProposalId={selectedProposalId}
    proposals={availableProposals}
    assessments={assessments}
    confirmedTeachings={[]}
    onOpenCase={(caseId) => {
      onOpen(caseId);
      setSelectedCaseId(caseId);
      setSelectedLineId(undefined);
      setSelectedProposalId(undefined);
    }}
    onBackToBatch={() => {
      setSelectedCaseId(undefined);
      setSelectedLineId(undefined);
      setSelectedProposalId(undefined);
    }}
    onMarkReply={(lineId) => {
      setSelectedLineId((current) => current === lineId ? undefined : lineId);
      setSelectedProposalId(undefined);
    }}
    onApproveReply={() => {
      if (!selectedCaseId || !selectedLineId) return;
      setAssessments((current) => [
        ...current.filter((assessment) => assessment.transcriptLineId !== selectedLineId),
        {
          scope: "reply",
          caseId: selectedCaseId,
          transcriptLineId: selectedLineId,
          verdict: "approved",
          sourceBookVersionId: book.id,
          reviewBookVersionId: book.id,
        },
      ]);
    }}
    onRequestCoaching={() => {
      if (!selectedCaseId || !selectedLineId) return;
      setAssessments((current) => [
        ...current.filter((assessment) => assessment.transcriptLineId !== selectedLineId),
        {
          scope: "reply",
          caseId: selectedCaseId,
          transcriptLineId: selectedLineId,
          verdict: "needs_coaching",
          sourceBookVersionId: book.id,
          reviewBookVersionId: book.id,
        },
      ]);
    }}
    onSelectProposal={setSelectedProposalId}
    onConfirmProposal={() => onConfirm(selectedProposalId)}
    onFinishReview={onSkip}
  />;
}

describe("ReviewOneWorkspace interactions", () => {
  it("starts with only a reply-selection prompt, then teaches the selected runtime decision", () => {
    const onOpen = vi.fn();
    const onConfirm = vi.fn();
    const onSkip = vi.fn();
    render(<StatefulReview onOpen={onOpen} onConfirm={onConfirm} onSkip={onSkip} />);

    expect(screen.getByText("显示 6 / 总计 6")).toBeTruthy();
    fireEvent.click(buttonForText(runs[0].customer));
    expect(onOpen).toHaveBeenCalledWith(runs[0].scenarioId);
    expect(screen.getByText(`${runs[0].customer}的客服记录`)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "从聊天里选一条回复" })).toBeTruthy();
    expect(screen.getByText(/认可处理得好的回复/)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "要怎么教欧拉？" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "欧拉注意到了什么" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "欧拉想起了哪位客户" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "后来发生了什么" })).toBeNull();

    fireEvent.click(buttonForText(runs[0].decision.text));
    expect(screen.queryByRole("heading", { name: "从聊天里选一条回复" })).toBeNull();
    expect(screen.getByText("你选中的回复")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "你怎么看这句？" })).toBeTruthy();
    expect(screen.queryByText(proposal.label)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "这句要改" }));
    expect(screen.getByRole("heading", { name: "要怎么教欧拉？" })).toBeTruthy();
    expect(screen.getByText(proposal.label)).toBeTruthy();
    expect(screen.queryByText("这次先不教")).toBeNull();
    const confirm = screen.getByRole("button", { name: "确认这次教法" });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(proposal.label) }));
    expect((confirm as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith(proposal.id);

    fireEvent.click(screen.getByRole("button", { name: "返回这一批" }));
    fireEvent.click(buttonForText(runs[1].customer));
    expect(screen.getByText(`${runs[1].customer}的客服记录`)).toBeTruthy();
    expect(screen.queryByText(proposal.label)).toBeNull();
    expect(screen.queryByRole("button", { name: "确认这次教法" })).toBeNull();
  });

  it("offers a reply-only rewrite for an authored opening reply", () => {
    render(<StatefulReview onOpen={vi.fn()} onConfirm={vi.fn()} onSkip={vi.fn()} />);
    fireEvent.click(buttonForText(runs[0].customer));

    const openingReply = runs[0].transcript.find((line) =>
      line.speaker === "vera" && line.id !== `${runs[0].scenarioId}-decision`)!;
    fireEvent.click(buttonForText(openingReply.text));

    expect(screen.queryByText(proposal.label)).toBeNull();
    expect(screen.queryByText("这次先不教")).toBeNull();
    expect(screen.queryByText("把这句说得更清楚")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "这句要改" }));
    expect(screen.getByText("把这句说得更清楚")).toBeTruthy();
    expect(screen.getByText("固定候选")).toBeTruthy();
    expect(screen.getByText("建议改成：我先核对当前事实，确认后马上告诉您下一步。")).toBeTruthy();
    const confirm = screen.getByRole("button", { name: "确认这次教法" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /把这句说得更清楚/ }));
    expect(confirm.disabled).toBe(false);
    expect(screen.getByText("会记录这次回复应该怎么改，不改已经发生的聊天，也不动小本本。")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "换一条回复" }));
    expect(screen.getByRole("heading", { name: "从聊天里选一条回复" })).toBeTruthy();
    expect(screen.queryByText("把这句说得更清楚")).toBeNull();
  });

  it("records approval without exposing teaching proposals", () => {
    render(<StatefulReview onOpen={vi.fn()} onConfirm={vi.fn()} onSkip={vi.fn()} />);
    fireEvent.click(buttonForText(runs[0].customer));
    fireEvent.click(buttonForText(runs[0].decision.text));

    fireEvent.click(screen.getByRole("button", { name: "认可这句" }));

    expect(screen.getByText("已认可这句。不会改动已经发生的聊天，也不会修改小本本。")).toBeTruthy();
    expect(screen.queryByText(proposal.label)).toBeNull();
    expect(buttonForText(runs[0].decision.text).textContent).toContain("已认可");
  });

  it("can leave the batch without selecting a case or marking a reply", () => {
    const onSkip = vi.fn();
    render(<StatefulReview onOpen={vi.fn()} onConfirm={vi.fn()} onSkip={onSkip} />);

    fireEvent.click(screen.getByRole("button", { name: "这批看完了，继续下一轮" }));

    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/的客服记录$/)).toBeNull();
  });
});

describe("ReviewOneWorkspace stale selection guard", () => {
  const baseProps = {
    scenarios: ROUND_ONE_CASES,
    runs,
    book,
    sourceName,
    selectedProposalId: proposal.id,
    proposals: [proposal],
    assessments: [],
    confirmedTeachings: [],
    onOpenCase: vi.fn(),
    onBackToBatch: vi.fn(),
    onMarkReply: vi.fn(),
    onApproveReply: vi.fn(),
    onRequestCoaching: vi.fn(),
    onSelectProposal: vi.fn(),
    onConfirmProposal: vi.fn(),
    onFinishReview: vi.fn(),
  };

  it("hides proposals for another case's line and for a customer line", () => {
    const { rerender } = render(<ReviewOneWorkspace
      {...baseProps}
      selectedCaseId={runs[1].scenarioId}
      selectedTranscriptLineId={`${runs[0].scenarioId}-decision`}
    />);
    expect(screen.queryByText(proposal.label)).toBeNull();

    const customerLine = runs[1].transcript.find((line) => line.speaker === "customer")!;
    rerender(<ReviewOneWorkspace
      {...baseProps}
      selectedCaseId={runs[1].scenarioId}
      selectedTranscriptLineId={customerLine.id}
    />);
    expect(screen.queryByText(proposal.label)).toBeNull();
  });

  it("falls back to the list without stale proposals when the case or run is missing", () => {
    const { rerender } = render(<ReviewOneWorkspace
      {...baseProps}
      selectedCaseId="missing-case"
      selectedTranscriptLineId={`${runs[0].scenarioId}-decision`}
    />);
    expect(screen.getByText("显示 6 / 总计 6")).toBeTruthy();
    expect(screen.queryByText(proposal.label)).toBeNull();

    rerender(<ReviewOneWorkspace
      {...baseProps}
      runs={runs.slice(1)}
      selectedCaseId={runs[0].scenarioId}
      selectedTranscriptLineId={`${runs[0].scenarioId}-decision`}
    />);
    expect(screen.getByText("显示 5 / 总计 5")).toBeTruthy();
    expect(screen.queryByText(proposal.label)).toBeNull();
  });
});
