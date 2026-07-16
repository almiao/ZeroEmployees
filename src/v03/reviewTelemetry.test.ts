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
import type { TeachingProposal } from "./types";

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

function proposalOfKind(
  proposals: readonly TeachingProposal[],
  kind: TeachingProposal["effect"]["kind"],
): TeachingProposal {
  const proposal = proposals.find((candidate) => candidate.effect.kind === kind);
  if (!proposal) throw new Error(`expected ${kind} proposal`);
  return proposal;
}

describe("recordTeachingProposalConfirmation", () => {
  it("records an appended note before its proposal confirmation", () => {
    const { book, context, proposals } = proposalFixture();
    const proposal = proposalOfKind(proposals, "append_note");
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
    const proposal = proposalOfKind(proposals, "revise_scope");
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
    const proposal = proposalOfKind(proposals, "keep_book");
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

  it("records a reply rewrite as teaching without pretending the notebook changed", () => {
    const { book, context, proposals } = proposalFixture();
    const proposal = proposalOfKind(proposals, "rewrite_reply");
    const resultingBook = confirmTeachingProposal(proposal, context);
    const recorder = new V03TelemetryRecorder(() => 10, undefined, "session-review");

    recordTeachingProposalConfirmation(recorder, "review-one", proposal, book, resultingBook);

    expect(resultingBook).toBe(book);
    expect(eventData(recorder)).toEqual([
      {
        type: "reply_rewrite_confirmed",
        payload: {
          proposalId: "r1-phantom-decision-pause-and-verify",
          sourceCaseIds: ["r1-phantom"],
          sourceTranscriptLineIds: ["r1-phantom-decision"],
        },
      },
      {
        type: "teaching_proposal_confirmed",
        payload: {
          proposalId: "r1-phantom-decision-pause-and-verify",
          resultingBookId: "book-a-broad",
        },
      },
    ]);
    expect(eventData(recorder).some(({ type }) => type === "teaching_skipped")).toBe(false);
  });
});
