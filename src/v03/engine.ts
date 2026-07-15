import type {
  MemoryDraft,
  MemoryScope,
  NotebookBookVersion,
  NotebookPageVersion,
  ScenarioDefinition,
  TeachingEpisode,
} from "./types";

function requireText(value: string, field: string): void {
  if (!value.trim()) throw new Error(`${field} must not be empty`);
}

function assertTeachingWindowAvailable(book: NotebookBookVersion, windowId: string): void {
  requireText(windowId, "teaching window id");
  if (book.lastTeachingWindowId === windowId) {
    throw new Error(`teaching window ${windowId} is already used`);
  }
}

export function createNotebookBook(id: string): NotebookBookVersion {
  requireText(id, "book id");
  return {
    id,
    parentId: null,
    activePageIds: [],
    pagesById: {},
    lastTeachingWindowId: null,
  };
}

export function compileMemoryDraft(
  episode: TeachingEpisode,
  scenario: ScenarioDefinition,
): MemoryDraft {
  if (episode.caseId !== scenario.id) throw new Error("teaching episode does not match its source case");
  if (!episode.actionSequence.includes("rewrite") || !episode.actionSequence.includes("approve")) {
    throw new Error("teaching episode must be rewritten and approved");
  }
  if (!Number.isFinite(episode.managerMinutes) || episode.managerMinutes < 0) {
    throw new Error("managerMinutes must be finite and non-negative");
  }
  const source = scenario.teachingSource;
  if (!source) throw new Error(`${scenario.id} is not a teaching source`);
  const factIds = new Set(scenario.facts.map((fact) => fact.id));
  for (const factId of episode.usedFactIds) {
    if (!factIds.has(factId)) throw new Error(`${scenario.id} has no fact ${factId}`);
  }
  if (new Set(episode.usedFactIds).size !== episode.usedFactIds.length) {
    throw new Error("teaching episode contains duplicate facts");
  }
  if (source.options.length === 0) throw new Error("teaching source has no scope options");

  return {
    familyId: source.familyId,
    sourceCaseIds: [scenario.id],
    sourceFactIds: [...episode.usedFactIds],
    before: source.before,
    editablePhrase: source.editablePhrase,
    after: source.after,
    options: source.options.map((option) => ({
      ...option,
      requiredSignals: [...option.requiredSignals],
      requiredTags: [...option.requiredTags],
    })),
    initialNotes: (source.initialNotes ?? []).map((note) => ({
      ...note,
      sourceFactIds: [...note.sourceFactIds],
      whenAnySignals: [...note.whenAnySignals],
    })),
  };
}

export function saveMemoryDraft(
  book: NotebookBookVersion,
  draft: MemoryDraft,
  scope: MemoryScope,
  pageId: string,
  bookId: string,
  teachingWindowId: string,
): NotebookBookVersion {
  requireText(pageId, "page id");
  requireText(bookId, "book id");
  if (book.pagesById[pageId]) throw new Error(`page ${pageId} already exists`);
  assertTeachingWindowAvailable(book, teachingWindowId);
  const option = draft.options.find((candidate) => candidate.scope === scope);
  if (!option) throw new Error(`draft does not offer scope ${scope}`);

  const page: NotebookPageVersion = {
    id: pageId,
    familyId: draft.familyId,
    parentPageIds: [],
    sourceCaseIds: [...draft.sourceCaseIds],
    sourceFactIds: [...draft.sourceFactIds],
    sentence: `${draft.before}${option.phrase}${draft.after}`,
    scope,
    selectedPhrase: option.phrase,
    requiredSignals: [...option.requiredSignals],
    requiredTags: [...option.requiredTags],
    preferredAction: option.preferredAction,
    notes: draft.initialNotes.map((note) => ({
      ...note,
      sourceFactIds: [...note.sourceFactIds],
      whenAnySignals: [...note.whenAnySignals],
    })),
    personalityFit: option.personalityFit,
  };

  return {
    id: bookId,
    parentId: book.id,
    activePageIds: [...book.activePageIds, page.id],
    pagesById: { ...book.pagesById, [page.id]: page },
    lastTeachingWindowId: teachingWindowId,
  };
}

export function skipTeaching(book: NotebookBookVersion): NotebookBookVersion {
  return book;
}
