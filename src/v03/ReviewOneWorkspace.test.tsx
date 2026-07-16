// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReviewOneWorkspace } from "./ReviewOneWorkspace";
import { conversationCountLabel } from "./V03App";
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
import type { NotebookBookVersion, TeachingProposal } from "./types";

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
  effect: { kind: "keep_book" },
};

describe("coach conversation count", () => {
  it("counts only customer and Vera conversation lines", () => {
    for (const teachingCase of [TEACHING_A, TEACHING_B]) {
      const opening = partitionTranscript(teachingCase.openingTranscript);
      expect(opening.conversation).toHaveLength(6);
      expect(teachingCase.openingTranscript).toHaveLength(9);
      expect(conversationCountLabel(opening.conversation.length)).toBe("6 条对话");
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
}: {
  onOpen: (caseId: string) => void;
  onConfirm: (proposalId: string | undefined) => void;
}) {
  const [selectedCaseId, setSelectedCaseId] = useState<string>();
  const [selectedLineId, setSelectedLineId] = useState<string>();
  const [selectedProposalId, setSelectedProposalId] = useState<string>();
  const availableProposals = selectedLineId === `${selectedCaseId}-decision` ? [proposal] : [];

  return <ReviewOneWorkspace
    scenarios={ROUND_ONE_CASES}
    runs={runs}
    book={book}
    sourceName={sourceName}
    selectedCaseId={selectedCaseId}
    selectedTranscriptLineId={selectedLineId}
    selectedProposalId={selectedProposalId}
    proposals={availableProposals}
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
      setSelectedLineId(lineId);
      setSelectedProposalId(undefined);
    }}
    onSelectProposal={setSelectedProposalId}
    onConfirmProposal={() => onConfirm(selectedProposalId)}
  />;
}

describe("ReviewOneWorkspace interactions", () => {
  it("opens a case, teaches its runtime decision, and clears selection when context changes", () => {
    const onOpen = vi.fn();
    const onConfirm = vi.fn();
    render(<StatefulReview onOpen={onOpen} onConfirm={onConfirm} />);

    expect(screen.getByText("显示 6 / 总计 6")).toBeTruthy();
    fireEvent.click(buttonForText(runs[0].customer));
    expect(onOpen).toHaveBeenCalledWith(runs[0].scenarioId);
    expect(screen.getByText(`${runs[0].customer}的客服记录`)).toBeTruthy();

    fireEvent.click(buttonForText(runs[0].decision.text));
    expect(screen.getByText(proposal.label)).toBeTruthy();
    const confirm = screen.getByRole("button", { name: "确认这次教学" });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(proposal.label) }));
    expect((confirm as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith(proposal.id);

    const openingReply = runs[0].transcript.find((line) =>
      line.speaker === "vera" && line.id !== `${runs[0].scenarioId}-decision`)!;
    fireEvent.click(buttonForText(openingReply.text));
    expect(screen.queryByText(proposal.label)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "返回这一批" }));
    fireEvent.click(buttonForText(runs[1].customer));
    expect(screen.getByText(`${runs[1].customer}的客服记录`)).toBeTruthy();
    expect(screen.queryByText(proposal.label)).toBeNull();
    expect(screen.queryByRole("button", { name: "确认这次教学" })).toBeNull();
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
    onOpenCase: vi.fn(),
    onBackToBatch: vi.fn(),
    onMarkReply: vi.fn(),
    onSelectProposal: vi.fn(),
    onConfirmProposal: vi.fn(),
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
