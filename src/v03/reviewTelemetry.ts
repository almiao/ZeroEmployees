import type { V03TelemetryRecorder } from "./telemetry";
import type { NotebookBookVersion, TeachingProposal } from "./types";

export function recordTeachingProposalConfirmation(
  recorder: V03TelemetryRecorder,
  stage: string,
  proposal: TeachingProposal,
  previousBook: NotebookBookVersion,
  resultingBook: NotebookBookVersion,
): void {
  if (proposal.effect.kind === "rewrite_reply") {
    recorder.record("reply_rewrite_confirmed", stage, {
      proposalId: proposal.id,
      sourceCaseIds: proposal.sourceCaseIds,
      sourceTranscriptLineIds: proposal.sourceTranscriptLineIds,
    });
  } else if (proposal.effect.kind === "append_note") {
    const pageId = proposal.effect.pageId;
    const nextPage = Object.values(resultingBook.pagesById).find((page) =>
      !previousBook.pagesById[page.id] && page.parentPageIds.includes(pageId));
    recorder.record("memory_note_appended", stage, {
      pageId,
      nextPageId: nextPage?.id,
      sourceCaseId: proposal.effect.note.sourceCaseId,
      sourceCaseIds: proposal.sourceCaseIds,
      sourceFactIds: proposal.effect.note.sourceFactIds,
      sourceTranscriptLineIds: proposal.sourceTranscriptLineIds,
    });
  } else if (proposal.effect.kind === "revise_scope") {
    const pageId = proposal.effect.pageId;
    const nextPage = Object.values(resultingBook.pagesById).find((page) =>
      !previousBook.pagesById[page.id] && page.parentPageIds.includes(pageId));
    recorder.record("memory_page_rephrased", stage, {
      pageId,
      oldPageId: pageId,
      nextPageId: nextPage?.id,
      newPageId: nextPage?.id,
      sourceCaseIds: proposal.sourceCaseIds,
      sourceTranscriptLineIds: proposal.sourceTranscriptLineIds,
      scope: proposal.effect.scope,
    });
  } else {
    recorder.record("teaching_skipped", stage, { sourceCaseIds: proposal.sourceCaseIds });
  }

  recorder.record("teaching_proposal_confirmed", stage, {
    proposalId: proposal.id,
    resultingBookId: resultingBook.id,
  });
}
