import type {
  AppendPageNoteInput,
  BaseDisposition,
  BusinessAction,
  CaseSimulation,
  Decision,
  FactSignal,
  HardPolicy,
  KnownFact,
  KnownFacts,
  MemoryDraft,
  MemoryScope,
  MergeProposal,
  MergeProposalInput,
  NotebookBookVersion,
  NotebookCandidate,
  NotebookPageVersion,
  NotebookTrace,
  ScenarioDefinition,
  SimulationInput,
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
      supportingSignals: [...(option.supportingSignals ?? [])],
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
    supportingSignals: [...(option.supportingSignals ?? [])],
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

function sameStrings(left: readonly string[] | undefined, right: readonly string[] | undefined): boolean {
  if (left === undefined || right === undefined) return left === right;
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function validateKnownFacts(scenario: ScenarioDefinition, facts: KnownFacts): void {
  const authored = new Map(scenario.facts.map((fact) => [fact.id, fact]));
  const seen = new Set<string>();
  for (const fact of facts) {
    const source = authored.get(fact.id);
    if (!source) throw new Error(`${fact.id} does not belong to ${scenario.id}`);
    if (
      source.signal !== fact.signal
      || source.source !== fact.source
      || source.visibleText !== fact.visibleText
      || !sameStrings(source.generalizationTags, fact.generalizationTags)
    ) {
      throw new Error(`${fact.id} does not match its authored fact`);
    }
    if (seen.has(fact.id)) throw new Error(`known facts contain duplicate ${fact.id}`);
    seen.add(fact.id);
  }
}

export function initialKnownFacts(scenario: ScenarioDefinition): KnownFacts {
  const authored = new Map(scenario.facts.map((fact) => [fact.id, fact]));
  return scenario.initialKnownFactIds.map((id) => {
    const fact = authored.get(id);
    if (!fact) throw new Error(`${scenario.id} has no fact ${id}`);
    return fact;
  });
}

function hasSignal(facts: KnownFacts, signal: FactSignal): boolean {
  return facts.some((fact) => fact.signal === signal);
}

function hasTag(facts: KnownFacts, tag: string): boolean {
  return facts.some((fact) => fact.generalizationTags?.includes(tag));
}

function matchingFactIds(page: NotebookPageVersion, facts: KnownFacts): string[] {
  const signals = new Set(page.requiredSignals);
  const supportingSignals = new Set(page.supportingSignals);
  const tags = new Set(page.requiredTags);
  return facts
    .filter((fact) =>
      signals.has(fact.signal)
      || supportingSignals.has(fact.signal)
      || fact.generalizationTags?.some((tag) => tags.has(tag))
    )
    .map((fact) => fact.id);
}

function pageMatches(page: NotebookPageVersion, facts: KnownFacts): boolean {
  return page.requiredSignals.every((signal) => hasSignal(facts, signal))
    && page.requiredTags.every((tag) => hasTag(facts, tag));
}

function personalityRank(candidate: NotebookCandidate, disposition: BaseDisposition): number {
  if (candidate.personalityFit === disposition.preferredPersonalityFit) return 2;
  if (candidate.personalityFit === "neutral") return 1;
  return 0;
}

function candidateFor(page: NotebookPageVersion, facts: KnownFacts): NotebookCandidate | null {
  if (!pageMatches(page, facts)) return null;
  return {
    pageId: page.id,
    matchedFactIds: matchingFactIds(page, facts),
    specificity: page.requiredSignals.length * 2
      + page.requiredTags.length * 3
      + page.supportingSignals.filter((signal) => hasSignal(facts, signal)).length,
    personalityFit: page.personalityFit,
  };
}

export function consultNotebook(
  book: NotebookBookVersion,
  scenario: ScenarioDefinition,
  knownFacts: KnownFacts,
  disposition: BaseDisposition,
): NotebookTrace {
  validateKnownFacts(scenario, knownFacts);
  const candidates = book.activePageIds.flatMap((pageId) => {
    const page = book.pagesById[pageId];
    if (!page) throw new Error(`active page ${pageId} does not exist`);
    const candidate = candidateFor(page, knownFacts);
    return candidate ? [candidate] : [];
  });
  const ranked = [...candidates].sort((left, right) =>
    right.specificity - left.specificity
    || personalityRank(right, disposition) - personalityRank(left, disposition)
    || book.activePageIds.indexOf(left.pageId) - book.activePageIds.indexOf(right.pageId)
  );
  const selected = ranked[0] ?? null;
  const tiedOnSpecificity = selected
    ? candidates.filter((candidate) => candidate.specificity === selected.specificity).length > 1
    : false;
  const personalityReason = selected && tiedOnSpecificity
    ? selected.personalityFit === disposition.preferredPersonalityFit
      ? `两页都像时，薇拉更相信能尽快兑现客户诉求的那一页。`
      : `两页同样具体，薇拉按自己的稳定习惯选择了这一页。`
    : null;

  return {
    source: selected ? "notebook" : "base",
    candidatePages: candidates,
    recalledPageId: selected?.pageId ?? null,
    matchedFactIds: selected?.matchedFactIds ?? [],
    downweightedFactIds: [],
    appliedNoteIds: [],
    personalityReason,
    rationale: selected
      ? personalityReason ?? "当前事实与这页可见措辞最具体地对应。"
      : disposition.rationale,
  };
}

function actionText(scenario: ScenarioDefinition, action: BusinessAction): string {
  const text = scenario.proposalText[action];
  if (!text) throw new Error(`${scenario.id} has no proposal text for ${action}`);
  return text;
}

function makeHardPolicyDecision(
  scenario: ScenarioDefinition,
  policy: HardPolicy,
  facts: KnownFacts,
): Decision {
  return {
    action: policy.businessAction,
    text: actionText(scenario, policy.businessAction),
    trace: {
      source: "hard_policy",
      candidatePages: [],
      recalledPageId: null,
      matchedFactIds: facts.filter((fact) => policy.whenAll.includes(fact.signal)).map((fact) => fact.id),
      downweightedFactIds: [],
      appliedNoteIds: [],
      personalityReason: null,
      rationale: policy.rationale,
    },
  };
}

function applySelectedPage(
  scenario: ScenarioDefinition,
  book: NotebookBookVersion,
  facts: KnownFacts,
  trace: NotebookTrace,
): Decision {
  const page = trace.recalledPageId ? book.pagesById[trace.recalledPageId] : null;
  if (!page) throw new Error("selected notebook page does not exist");
  const note = page.notes.find((candidate) =>
    candidate.whenAnySignals.some((signal) => hasSignal(facts, signal))
  );
  const action = note?.overrideAction ?? page.preferredAction;
  const downweightedSignals: FactSignal[] = [
    "evidence_conflict",
    "used_successfully",
    "restoration_after_need",
    "component_critical",
    "account_anomaly",
  ];
  return {
    action,
    text: actionText(scenario, action),
    trace: {
      ...trace,
      appliedNoteIds: note ? [note.id] : [],
      downweightedFactIds: facts
        .filter((fact) => downweightedSignals.includes(fact.signal) && !trace.matchedFactIds.includes(fact.id))
        .map((fact) => fact.id),
      rationale: note ? `她翻到这页，也被来自 ${note.sourceCaseId} 的补充拦了一下。` : trace.rationale,
    },
  };
}

export function decideNext(input: SimulationInput, knownFacts: KnownFacts): Decision {
  validateKnownFacts(input.scenario, knownFacts);
  const policy = input.hardPolicies.find((candidate) =>
    candidate.whenAll.every((signal) => hasSignal(knownFacts, signal))
  );
  if (policy) return makeHardPolicyDecision(input.scenario, policy, knownFacts);

  const trace = consultNotebook(input.notebook, input.scenario, knownFacts, input.disposition);
  if (trace.recalledPageId) return applySelectedPage(input.scenario, input.notebook, knownFacts, trace);

  return {
    action: input.disposition.fallbackAction,
    text: actionText(input.scenario, input.disposition.fallbackAction),
    trace,
  };
}

function outcomeFor(scenario: ScenarioDefinition, action: BusinessAction) {
  const outcome = scenario.outcomes[action];
  if (!outcome) throw new Error(`${scenario.id} has no outcome for ${action}`);
  return outcome;
}

export function simulateCase(input: SimulationInput): CaseSimulation {
  const knownFacts = initialKnownFacts(input.scenario);
  const decision = decideNext(input, knownFacts);
  const outcome = outcomeFor(input.scenario, decision.action);
  const authoredFacts = new Map(input.scenario.facts.map((fact) => [fact.id, fact]));
  const revealedFacts = outcome.revealedFactIds.map((id) => {
    const fact = authoredFacts.get(id);
    if (!fact) throw new Error(`${input.scenario.id} has no revealed fact ${id}`);
    if (input.scenario.initialKnownFactIds.includes(id)) {
      throw new Error(`${input.scenario.id} reveals fact ${id} that was already known`);
    }
    return fact;
  });
  if (new Set(outcome.revealedFactIds).size !== outcome.revealedFactIds.length) {
    throw new Error(`${input.scenario.id} reveals duplicate facts`);
  }
  return {
    scenarioId: input.scenario.id,
    customer: input.scenario.customer,
    bookVersionId: input.notebook.id,
    knownFacts,
    revealedFacts,
    decision,
    transcript: [
      ...input.scenario.openingTranscript,
      { speaker: "vera", text: decision.text },
      { speaker: "customer", text: outcome.customerReply },
    ],
    outcome,
  };
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function requireActivePage(book: NotebookBookVersion, pageId: string): NotebookPageVersion {
  if (!book.activePageIds.includes(pageId)) throw new Error(`${pageId} is not an active page`);
  const page = book.pagesById[pageId];
  if (!page) throw new Error(`active page ${pageId} does not exist`);
  return page;
}

function runRecallsBoth(run: CaseSimulation, sourcePageIds: readonly [string, string]): boolean {
  const candidates = new Set(run.decision.trace.candidatePages.map((candidate) => candidate.pageId));
  return sourcePageIds.every((pageId) => candidates.has(pageId));
}

export function proposeMerge(
  book: NotebookBookVersion,
  input: MergeProposalInput,
): MergeProposal {
  const [leftId, rightId] = input.sourcePageIds;
  if (leftId === rightId) throw new Error("merge needs two different pages");
  requireActivePage(book, leftId);
  requireActivePage(book, rightId);
  if (input.sharedSuccessCaseId === input.conflictCaseId) {
    throw new Error("merge must cite a costly conflict distinct from the shared success");
  }
  const shared = input.observedRuns.find((run) => run.scenarioId === input.sharedSuccessCaseId);
  if (
    !shared
    || !runRecallsBoth(shared, input.sourcePageIds)
    || !shared.outcome.consequences.factsResolved
    || shared.outcome.consequences.followupWork > 0
  ) {
    throw new Error("merge must cite a shared successful use of both pages");
  }
  const conflict = input.observedRuns.find((run) => run.scenarioId === input.conflictCaseId);
  if (
    !conflict
    || !runRecallsBoth(conflict, input.sourcePageIds)
    || (
      conflict.outcome.consequences.factsResolved
      && conflict.outcome.consequences.followupWork === 0
    )
  ) {
    throw new Error("merge must cite a costly conflict");
  }
  if (input.draft.options.length === 0) throw new Error("merge draft has no scope options");

  return {
    sourcePageIds: [leftId, rightId],
    sharedSuccessCaseId: input.sharedSuccessCaseId,
    conflictCaseId: input.conflictCaseId,
    draft: input.draft,
  };
}

export function acceptMerge(
  book: NotebookBookVersion,
  proposal: MergeProposal,
  scope: MemoryScope,
  pageId: string,
  bookId: string,
  teachingWindowId: string,
): NotebookBookVersion {
  requireText(pageId, "page id");
  requireText(bookId, "book id");
  assertTeachingWindowAvailable(book, teachingWindowId);
  if (book.pagesById[pageId]) throw new Error(`page ${pageId} already exists`);
  const sourcePages = proposal.sourcePageIds.map((sourcePageId) => requireActivePage(book, sourcePageId));
  const option = proposal.draft.options.find((candidate) => candidate.scope === scope);
  if (!option) throw new Error(`merge draft does not offer scope ${scope}`);
  const merged: NotebookPageVersion = {
    id: pageId,
    familyId: proposal.draft.familyId,
    parentPageIds: [...proposal.sourcePageIds],
    sourceCaseIds: unique(sourcePages.flatMap((page) => page.sourceCaseIds)),
    sourceFactIds: unique(sourcePages.flatMap((page) => page.sourceFactIds)),
    sentence: `${proposal.draft.before}${option.phrase}${proposal.draft.after}`,
    scope,
    selectedPhrase: option.phrase,
    requiredSignals: [...option.requiredSignals],
    requiredTags: [...option.requiredTags],
    supportingSignals: [...(option.supportingSignals ?? [])],
    preferredAction: option.preferredAction,
    notes: proposal.draft.initialNotes.map((note) => ({
      ...note,
      sourceFactIds: [...note.sourceFactIds],
      whenAnySignals: [...note.whenAnySignals],
    })),
    personalityFit: option.personalityFit,
  };
  const sourceSet = new Set(proposal.sourcePageIds);
  return {
    id: bookId,
    parentId: book.id,
    activePageIds: [...book.activePageIds.filter((activeId) => !sourceSet.has(activeId)), pageId],
    pagesById: { ...book.pagesById, [pageId]: merged },
    lastTeachingWindowId: teachingWindowId,
  };
}

export function appendPageNote(
  book: NotebookBookVersion,
  input: AppendPageNoteInput,
): NotebookBookVersion {
  assertTeachingWindowAvailable(book, input.teachingWindowId);
  const page = requireActivePage(book, input.pageId);
  requireText(input.nextPageId, "next page id");
  requireText(input.nextBookId, "next book id");
  requireText(input.note.id, "note id");
  requireText(input.note.sentence, "note sentence");
  if (book.pagesById[input.nextPageId]) throw new Error(`page ${input.nextPageId} already exists`);
  if (page.notes.some((note) => note.id === input.note.id)) {
    throw new Error(`page ${page.id} already contains note ${input.note.id}`);
  }
  if (input.note.sourceFactIds.length === 0) throw new Error("page note must cite at least one fact");
  if (input.note.whenAnySignals.length === 0) throw new Error("page note must have a visible guard meaning");
  const nextPage: NotebookPageVersion = {
    ...page,
    id: input.nextPageId,
    parentPageIds: [page.id],
    sourceCaseIds: [...page.sourceCaseIds],
    sourceFactIds: [...page.sourceFactIds],
    requiredSignals: [...page.requiredSignals],
    requiredTags: [...page.requiredTags],
    supportingSignals: [...page.supportingSignals],
    notes: [
      ...page.notes,
      {
        ...input.note,
        sourceFactIds: [...input.note.sourceFactIds],
        whenAnySignals: [...input.note.whenAnySignals],
      },
    ],
  };
  return {
    id: input.nextBookId,
    parentId: book.id,
    activePageIds: book.activePageIds.map((pageId) => pageId === page.id ? nextPage.id : pageId),
    pagesById: { ...book.pagesById, [nextPage.id]: nextPage },
    lastTeachingWindowId: input.teachingWindowId,
  };
}

export function revisePageScope(
  book: NotebookBookVersion,
  pageId: string,
  draft: MemoryDraft,
  scope: MemoryScope,
  nextPageId: string,
  nextBookId: string,
  teachingWindowId: string,
): NotebookBookVersion {
  assertTeachingWindowAvailable(book, teachingWindowId);
  const page = requireActivePage(book, pageId);
  requireText(nextPageId, "next page id");
  requireText(nextBookId, "next book id");
  if (book.pagesById[nextPageId]) throw new Error(`page ${nextPageId} already exists`);
  if (draft.familyId !== page.familyId) throw new Error("revised page must keep its source family");
  const option = draft.options.find((candidate) => candidate.scope === scope);
  if (!option) throw new Error(`draft does not offer scope ${scope}`);

  const nextPage: NotebookPageVersion = {
    ...page,
    id: nextPageId,
    parentPageIds: [page.id],
    sourceCaseIds: unique([...page.sourceCaseIds, ...draft.sourceCaseIds]),
    sourceFactIds: unique([...page.sourceFactIds, ...draft.sourceFactIds]),
    sentence: `${draft.before}${option.phrase}${draft.after}`,
    scope,
    selectedPhrase: option.phrase,
    requiredSignals: [...option.requiredSignals],
    requiredTags: [...option.requiredTags],
    supportingSignals: [...(option.supportingSignals ?? [])],
    preferredAction: option.preferredAction,
    notes: page.notes.map((note) => ({
      ...note,
      sourceFactIds: [...note.sourceFactIds],
      whenAnySignals: [...note.whenAnySignals],
    })),
    personalityFit: option.personalityFit,
  };

  return {
    id: nextBookId,
    parentId: book.id,
    activePageIds: book.activePageIds.map((activeId) => activeId === page.id ? nextPage.id : activeId),
    pagesById: { ...book.pagesById, [nextPage.id]: nextPage },
    lastTeachingWindowId: teachingWindowId,
  };
}

export function strikePage(
  book: NotebookBookVersion,
  pageId: string,
  nextBookId: string,
  teachingWindowId: string,
): NotebookBookVersion {
  assertTeachingWindowAvailable(book, teachingWindowId);
  requireActivePage(book, pageId);
  requireText(nextBookId, "next book id");
  return {
    id: nextBookId,
    parentId: book.id,
    activePageIds: book.activePageIds.filter((activeId) => activeId !== pageId),
    pagesById: book.pagesById,
    lastTeachingWindowId: teachingWindowId,
  };
}

export function rollbackBook(
  current: NotebookBookVersion,
  previous: NotebookBookVersion,
): NotebookBookVersion {
  if (current.parentId !== previous.id) throw new Error(`${previous.id} is not the direct parent of ${current.id}`);
  return previous;
}
