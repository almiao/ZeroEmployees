import { appendPageNote, revisePageScope } from "./engine";
import {
  getAuthoredReplyLessonDrafts,
  type ReplyLessonDraft,
} from "./replyTeachingCatalog";
import type {
  CaseReviewTarget,
  CaseSimulation,
  MemoryDraft,
  NotebookBookVersion,
  TeachingProposal,
  TranscriptLine,
} from "./types";

export interface TeachingProposalContext {
  book: NotebookBookVersion;
  runs: readonly CaseSimulation[];
  revisionDraftsByFamily: Readonly<Partial<Record<string, MemoryDraft>>>;
}

export interface ReplyLessonProvider {
  readonly id: string;
  getDrafts(
    target: CaseReviewTarget,
    context: TeachingProposalContext,
  ): readonly ReplyLessonDraft[];
}

export const AUTHORED_REPLY_LESSON_PROVIDER: ReplyLessonProvider = {
  id: "authored-round-one-v1",
  getDrafts: (target) => getAuthoredReplyLessonDrafts(target.transcriptLineId),
};

function requireReviewReply(
  target: CaseReviewTarget,
  runs: readonly CaseSimulation[],
): { run: CaseSimulation; line: TranscriptLine } {
  const run = runs.find((candidate) => candidate.scenarioId === target.scenarioId);
  if (!run) throw new Error(`completed case ${target.scenarioId} does not exist`);

  const line = run.transcript.find((candidate) => candidate.id === target.transcriptLineId);
  if (!line) {
    throw new Error(`completed case ${target.scenarioId} has no transcript line ${target.transcriptLineId}`);
  }
  if (line.speaker !== "vera") throw new Error("review target must be a Vera reply");

  return { run, line };
}

function keepProposal(target: CaseReviewTarget): TeachingProposal {
  return {
    id: `${target.scenarioId}-${target.transcriptLineId}-keep`,
    sourceCaseIds: [target.scenarioId],
    sourceTranscriptLineIds: [target.transcriptLineId],
    label: "这次先不教",
    notebookSentence: null,
    effect: { kind: "keep_book" },
  };
}

function pageDescendsFrom(
  book: NotebookBookVersion,
  pageId: string,
  ancestorPageId: string,
  visited = new Set<string>(),
): boolean {
  if (pageId === ancestorPageId) return true;
  if (visited.has(pageId)) return false;
  visited.add(pageId);
  const page = book.pagesById[pageId];
  return page?.parentPageIds.some((parentId) =>
    pageDescendsFrom(book, parentId, ancestorPageId, visited)) ?? false;
}

function activeDescendant(
  book: NotebookBookVersion,
  recalledPageId: string,
): NotebookBookVersion["pagesById"][string] | undefined {
  const activePageId = book.activePageIds.find((pageId) =>
    pageDescendsFrom(book, pageId, recalledPageId));
  return activePageId ? book.pagesById[activePageId] : undefined;
}

function validReplyLessonDraft(draft: ReplyLessonDraft): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.idSuffix)
    && draft.label.trim().length > 0
    && draft.coachingPoint.trim().length > 0
    && draft.revisedText.trim().length > 0;
}

function replyLessonDrafts(
  target: CaseReviewTarget,
  context: TeachingProposalContext,
  provider: ReplyLessonProvider,
): readonly ReplyLessonDraft[] {
  try {
    const drafts = provider.getDrafts(target, context);
    const ids = drafts.map((draft) => draft.idSuffix);
    if (
      drafts.length > 0
      && drafts.every(validReplyLessonDraft)
      && new Set(ids).size === ids.length
    ) return drafts;
  } catch {
    // An AI-backed provider may fail or return an invalid draft. The authored
    // catalog remains the deterministic fallback for every round-one reply.
  }
  return getAuthoredReplyLessonDrafts(target.transcriptLineId);
}

function rewriteProposals(
  target: CaseReviewTarget,
  context: TeachingProposalContext,
  provider: ReplyLessonProvider,
): readonly TeachingProposal[] {
  return replyLessonDrafts(target, context, provider).map((draft) => ({
    id: `${target.transcriptLineId}-${draft.idSuffix}`,
    sourceCaseIds: [target.scenarioId],
    sourceTranscriptLineIds: [target.transcriptLineId],
    label: draft.label,
    notebookSentence: null,
    effect: {
      kind: "rewrite_reply",
      coachingPoint: draft.coachingPoint,
      revisedText: draft.revisedText,
    },
  }));
}

export function getTeachingProposals(
  target: CaseReviewTarget,
  context: TeachingProposalContext,
  provider: ReplyLessonProvider = AUTHORED_REPLY_LESSON_PROVIDER,
): readonly TeachingProposal[] {
  const { run } = requireReviewReply(target, context.runs);
  const keep = keepProposal(target);
  const rewrites = rewriteProposals(target, context, provider);
  if (target.scenarioId !== "r1-phantom" || target.transcriptLineId !== "r1-phantom-decision") {
    return [...rewrites, keep];
  }

  const recalledPageId = run.decision.trace.recalledPageId;
  const page = recalledPageId ? activeDescendant(context.book, recalledPageId) : undefined;
  if (!page) return [...rewrites, keep];

  const sentence = "但设备已经正常用过，或记录互相冲突时，先确认是真的缺了。";
  const proposals: TeachingProposal[] = [...rewrites, {
    id: "peng-verify-before-dispatch",
    sourceCaseIds: [target.scenarioId],
    sourceTranscriptLineIds: [target.transcriptLineId],
    label: "补一句：先核实再补发",
    notebookSentence: sentence,
    effect: {
      kind: "append_note",
      pageId: page.id,
      note: {
        id: "peng-evidence-note",
        sourceCaseId: "r1-phantom",
        sourceFactIds: ["r1-phantom-2", "r1-phantom-3"],
        sourceTranscriptLineIds: ["r1-phantom-decision"],
        sentence,
        whenAnySignals: ["evidence_conflict", "used_successfully"],
        overrideAction: "hold_and_verify",
      },
    },
  }];

  const draft = context.revisionDraftsByFamily[page.familyId];
  const exactOption = draft?.options.find((option) => option.scope === "exact");
  if (draft?.familyId === page.familyId && exactOption && page.scope !== "exact") {
    proposals.push({
      id: "peng-narrow-confirmed-same-product",
      sourceCaseIds: [target.scenarioId],
      sourceTranscriptLineIds: [target.transcriptLineId],
      label: "把原经验圈窄到同款确认缺件",
      notebookSentence: `${draft.before}${exactOption.phrase}${draft.after}`,
      effect: { kind: "revise_scope", pageId: page.id, scope: "exact" },
    });
  }

  proposals.push(keep);
  return proposals;
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function proposalSourceRuns(
  proposal: TeachingProposal,
  runs: readonly CaseSimulation[],
): readonly CaseSimulation[] {
  if (proposal.sourceCaseIds.length === 0 || proposal.sourceTranscriptLineIds.length === 0) {
    throw new Error("proposal must cite a case and Vera reply");
  }
  if (proposal.sourceCaseIds.length !== 1 || proposal.sourceTranscriptLineIds.length !== 1) {
    throw new Error("reply teaching must cite exactly one case and one Vera reply");
  }

  const sourceRuns = proposal.sourceCaseIds.map((sourceCaseId) => {
    const run = runs.find((candidate) => candidate.scenarioId === sourceCaseId);
    if (!run) throw new Error(`proposal source case ${sourceCaseId} does not exist`);
    return run;
  });

  const sourceLineId = proposal.sourceTranscriptLineIds[0];
  const line = sourceRuns[0].transcript.find((candidate) => candidate.id === sourceLineId);
  if (!line) throw new Error(`proposal source line ${sourceLineId} does not exist`);
  if (line.speaker !== "vera") {
    throw new Error(`proposal source line ${sourceLineId} is not a Vera reply`);
  }

  return sourceRuns;
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function matchesAuthoredProposal(proposal: TeachingProposal, authored: TeachingProposal): boolean {
  if (
    proposal.id !== authored.id
    || !sameStrings(proposal.sourceCaseIds, authored.sourceCaseIds)
    || !sameStrings(proposal.sourceTranscriptLineIds, authored.sourceTranscriptLineIds)
    || proposal.label !== authored.label
    || proposal.notebookSentence !== authored.notebookSentence
    || proposal.effect.kind !== authored.effect.kind
  ) return false;

  if (proposal.effect.kind === "rewrite_reply" && authored.effect.kind === "rewrite_reply") {
    return proposal.effect.coachingPoint === authored.effect.coachingPoint
      && proposal.effect.revisedText === authored.effect.revisedText;
  }
  if (proposal.effect.kind === "keep_book" && authored.effect.kind === "keep_book") return true;
  if (proposal.effect.kind === "revise_scope" && authored.effect.kind === "revise_scope") {
    return proposal.effect.pageId === authored.effect.pageId
      && proposal.effect.scope === authored.effect.scope;
  }
  if (proposal.effect.kind === "append_note" && authored.effect.kind === "append_note") {
    const note = proposal.effect.note;
    const authoredNote = authored.effect.note;
    return proposal.effect.pageId === authored.effect.pageId
      && note.id === authoredNote.id
      && note.sourceCaseId === authoredNote.sourceCaseId
      && sameStrings(note.sourceFactIds, authoredNote.sourceFactIds)
      && sameStrings(note.sourceTranscriptLineIds, authoredNote.sourceTranscriptLineIds)
      && note.sentence === authoredNote.sentence
      && sameStrings(note.whenAnySignals, authoredNote.whenAnySignals)
      && note.overrideAction === authoredNote.overrideAction;
  }
  return false;
}

function requireAuthoredProposal(
  proposal: TeachingProposal,
  context: TeachingProposalContext,
  provider: ReplyLessonProvider,
): TeachingProposal {
  const target: CaseReviewTarget = {
    scenarioId: proposal.sourceCaseIds[0],
    transcriptLineId: proposal.sourceTranscriptLineIds[0],
  };
  const authored = getTeachingProposals(target, context, provider)
    .find((candidate) => candidate.id === proposal.id);
  if (!authored || !matchesAuthoredProposal(proposal, authored)) {
    throw new Error("proposal does not match the authored catalog");
  }
  return authored;
}

export function confirmTeachingProposal(
  proposal: TeachingProposal,
  context: TeachingProposalContext,
  provider: ReplyLessonProvider = AUTHORED_REPLY_LESSON_PROVIDER,
): NotebookBookVersion {
  const sourceRuns = proposalSourceRuns(proposal, context.runs);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(proposal.id)) {
    throw new Error("proposal id must be canonical");
  }
  if (proposal.effect.kind === "keep_book" || proposal.effect.kind === "rewrite_reply") {
    requireAuthoredProposal(proposal, context, provider);
    return context.book;
  }

  const { pageId } = proposal.effect;
  const page = context.book.pagesById[pageId];
  if (!page) throw new Error(`proposal page ${pageId} does not exist`);
  if (!context.book.activePageIds.includes(pageId)) {
    throw new Error(`proposal page ${pageId} is not active`);
  }
  if (!sourceRuns.some((run) => {
    const recalledPageId = run.decision.trace.recalledPageId;
    return recalledPageId ? pageDescendsFrom(context.book, pageId, recalledPageId) : false;
  })) {
    throw new Error(`proposal source cases did not use page ${pageId}`);
  }

  if (proposal.effect.kind === "append_note") {
    const note = proposal.effect.note;
    const noteSourceRun = sourceRuns.find((run) => run.scenarioId === note.sourceCaseId);
    if (!noteSourceRun) {
      throw new Error("page note source must be one of the proposal source cases");
    }
    const revealedFactIds = new Set(noteSourceRun.revealedFacts.map((fact) => fact.id));
    if (!note.sourceFactIds.every((factId) => revealedFactIds.has(factId))) {
      throw new Error("page note facts must come from the source case's later records");
    }
    const authored = requireAuthoredProposal(proposal, context, provider);
    if (authored.effect.kind !== "append_note") {
      throw new Error("proposal does not match the authored catalog");
    }
    const authoredNote = authored.effect.note;
    return appendPageNote(context.book, {
      pageId,
      note: {
        ...authoredNote,
        sourceFactIds: [...authoredNote.sourceFactIds],
        sourceTranscriptLineIds: [...authoredNote.sourceTranscriptLineIds],
        whenAnySignals: [...authoredNote.whenAnySignals],
      },
      sourceRun: noteSourceRun,
      nextPageId: `${page.id}-${authored.id}`,
      nextBookId: `${context.book.id}-${authored.id}`,
      teachingWindowId: `review-one-${authored.id}`,
    });
  }

  const draft = context.revisionDraftsByFamily[page.familyId];
  if (!draft || draft.familyId !== page.familyId) {
    throw new Error(`no revision draft for page family ${page.familyId}`);
  }
  const authored = requireAuthoredProposal(proposal, context, provider);
  if (authored.effect.kind !== "revise_scope") {
    throw new Error("proposal does not match the authored catalog");
  }
  const sourcedDraft: MemoryDraft = {
    ...draft,
    sourceCaseIds: unique([...draft.sourceCaseIds, ...authored.sourceCaseIds]),
    sourceFactIds: unique([
      ...draft.sourceFactIds,
      ...sourceRuns.flatMap((run) => run.revealedFacts.map((fact) => fact.id)),
    ]),
  };
  return revisePageScope(
    context.book,
    pageId,
    sourcedDraft,
    authored.effect.scope,
    `${page.id}-${authored.id}`,
    `${context.book.id}-${authored.id}`,
    `review-one-${authored.id}`,
  );
}
