import { describe, expect, it } from "vitest";
import {
  compileMemoryDraft,
  createNotebookBook,
  saveMemoryDraft,
  simulateCase,
} from "./engine";
import {
  confirmTeachingProposal,
  getTeachingProposals,
  type TeachingProposalContext,
} from "./review";
import { recordTeachingProposalConfirmation } from "./reviewTelemetry";
import {
  DEFAULT_DISPOSITION,
  DEFAULT_HARD_POLICIES,
  ROUND_ONE_CASES,
  TEACHING_A,
  TEACHING_EPISODE_A,
} from "./scenario";
import { V03TelemetryRecorder } from "./telemetry";

const draft = compileMemoryDraft(TEACHING_EPISODE_A, TEACHING_A);

function proposalFixture() {
  const book = saveMemoryDraft(
    createNotebookBook("book-0"),
    draft,
    [TEACHING_A],
    "broad",
    "page-a-broad",
    "book-a-broad",
    "lesson-a-broad",
  );
  const context: TeachingProposalContext = {
    book,
    runs: ROUND_ONE_CASES.map((scenario) => simulateCase({
      scenario,
      notebook: book,
      disposition: DEFAULT_DISPOSITION,
      hardPolicies: DEFAULT_HARD_POLICIES,
    })),
    revisionDraftsByFamily: { [draft.familyId]: draft },
  };
  const proposals = getTeachingProposals({
    scenarioId: "r1-phantom",
    transcriptLineId: "r1-phantom-decision",
  }, context);
  return { book, context, proposals };
}

function eventData(recorder: V03TelemetryRecorder) {
  return recorder.snapshot().events.map(({ type, payload }) => ({ type, payload }));
}

describe("recordTeachingProposalConfirmation", () => {
  it("records an appended note before its proposal confirmation", () => {
    const { book, context, proposals } = proposalFixture();
    const proposal = proposals[0];
    const resultingBook = confirmTeachingProposal(proposal, context);
    const recorder = new V03TelemetryRecorder(() => 10, undefined, "session-review");

    recordTeachingProposalConfirmation(recorder, "review-one", proposal, book, resultingBook);

    expect(eventData(recorder)).toEqual([
      {
        type: "memory_note_appended",
        payload: {
          pageId: "page-a-broad",
          nextPageId: "page-a-broad-peng-verify-before-dispatch",
          sourceCaseId: "r1-phantom",
          sourceCaseIds: ["r1-phantom"],
          sourceFactIds: ["r1-phantom-2", "r1-phantom-3"],
          sourceTranscriptLineIds: ["r1-phantom-decision"],
        },
      },
      {
        type: "teaching_proposal_confirmed",
        payload: {
          proposalId: "peng-verify-before-dispatch",
          resultingBookId: "book-a-broad-peng-verify-before-dispatch",
        },
      },
    ]);
  });

  it("records a scope revision before its proposal confirmation", () => {
    const { book, context, proposals } = proposalFixture();
    const proposal = proposals[1];
    const resultingBook = confirmTeachingProposal(proposal, context);
    const recorder = new V03TelemetryRecorder(() => 10, undefined, "session-review");

    recordTeachingProposalConfirmation(recorder, "review-one", proposal, book, resultingBook);

    expect(eventData(recorder)).toEqual([
      {
        type: "memory_page_rephrased",
        payload: {
          pageId: "page-a-broad",
          oldPageId: "page-a-broad",
          nextPageId: "page-a-broad-peng-narrow-confirmed-same-product",
          newPageId: "page-a-broad-peng-narrow-confirmed-same-product",
          sourceCaseIds: ["r1-phantom"],
          sourceTranscriptLineIds: ["r1-phantom-decision"],
          scope: "exact",
        },
      },
      {
        type: "teaching_proposal_confirmed",
        payload: {
          proposalId: "peng-narrow-confirmed-same-product",
          resultingBookId: "book-a-broad-peng-narrow-confirmed-same-product",
        },
      },
    ]);
  });

  it("records keeping the book before its proposal confirmation", () => {
    const { book, context, proposals } = proposalFixture();
    const proposal = proposals[2];
    const resultingBook = confirmTeachingProposal(proposal, context);
    const recorder = new V03TelemetryRecorder(() => 10, undefined, "session-review");

    recordTeachingProposalConfirmation(recorder, "review-one", proposal, book, resultingBook);

    expect(eventData(recorder)).toEqual([
      {
        type: "teaching_skipped",
        payload: { sourceCaseIds: ["r1-phantom"] },
      },
      {
        type: "teaching_proposal_confirmed",
        payload: {
          proposalId: "r1-phantom-r1-phantom-decision-keep",
          resultingBookId: "book-a-broad",
        },
      },
    ]);
  });
});
