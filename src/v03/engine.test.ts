import { describe, expect, it } from "vitest";
import {
  acceptMerge,
  appendPageNote,
  compileMemoryDraft,
  consultNotebook,
  createNotebookBook,
  proposeMerge,
  revisePageScope,
  rollbackBook,
  saveMemoryDraft,
  simulateCase,
  skipTeaching,
  strikePage,
} from "./engine";
import type {
  BaseDisposition,
  MemoryDraft,
  NotebookBookVersion,
  ScenarioDefinition,
  TeachingEpisode,
} from "./types";

const SOURCE: ScenarioDefinition = {
  id: "source-a",
  role: "teaching_source",
  customer: "林茉",
  title: "确认少了滤篮",
  openingTranscript: [{ id: "source-a-opening-1", speaker: "customer", text: "箱里没有滤篮。" }],
  facts: [
    {
      id: "source-a-localized",
      signal: "issue_localized",
      source: "customer",
      visibleText: "问题只在滤篮。",
      generalizationTags: ["item:filter-basket", "scope:small-part"],
    },
    {
      id: "source-a-evidence",
      signal: "evidence_confirmed",
      source: "order",
      visibleText: "开箱录像确认滤篮缺失。",
    },
  ],
  initialKnownFactIds: ["source-a-localized", "source-a-evidence"],
  proposalText: {
    dispatch_part: "补发滤篮。",
    hold_and_verify: "先停下来核实。",
  },
  outcomes: {
    dispatch_part: {
      action: "dispatch_part",
      customerReply: "可以。",
      summary: "客户恢复使用。",
      consequences: { factsResolved: true, cashSpent: 26, followupWork: 0, customerGoal: "met" },
      revealedFactIds: [],
    },
  },
  teachingSource: {
    familyId: "replace-missing-part",
    before: "以后遇到",
    editablePhrase: "箱里少了东西",
    after: "，就先把少的那件补上。",
    options: [
      {
        scope: "exact",
        phrase: "同款机器确认少了滤篮",
        requiredSignals: ["issue_localized", "evidence_confirmed"],
        requiredTags: ["item:filter-basket"],
        preferredAction: "dispatch_part",
        personalityFit: "direct_resolution",
      },
      {
        scope: "bounded",
        phrase: "确认少了能单独补发的小件",
        requiredSignals: ["issue_localized", "evidence_confirmed"],
        requiredTags: ["scope:small-part"],
        preferredAction: "dispatch_part",
        personalityFit: "direct_resolution",
      },
    ],
  },
};

const EPISODE: TeachingEpisode = {
  caseId: SOURCE.id,
  actionSequence: ["ask", "check", "rewrite", "approve"],
  usedFactIds: ["source-a-localized", "source-a-evidence"],
  managerMinutes: 4,
  finalAction: "dispatch_part",
};

const DIRECT_DISPOSITION: BaseDisposition = {
  id: "vera-direct",
  label: "先把眼前问题处理掉",
  fallbackAction: "hold_and_verify",
  preferredPersonalityFit: "direct_resolution",
  rationale: "没有熟悉经验时，她会停下来；两段经验都像时，她偏向更快兑现客户诉求。",
};

function bookWithTwoMatchingPages(): NotebookBookVersion {
  const blank = createNotebookBook("book-0");
  const direct = compileMemoryDraft(EPISODE, SOURCE);
  const cautious: MemoryDraft = {
    ...direct,
    familyId: "verify-before-action",
    options: direct.options.map((option) => ({
      ...option,
      phrase: option.scope === "exact" ? "同款机器说少了滤篮" : "确认少了能单独补发的小件",
      preferredAction: "hold_and_verify",
      personalityFit: "cautious_verification",
    })),
  };
  const withA = saveMemoryDraft(blank, direct, [SOURCE], "bounded", "page-a", "book-1", "lesson-a");
  return saveMemoryDraft(withA, cautious, [SOURCE], "bounded", "page-b", "book-2", "lesson-b");
}

function conflictScenario(id = "conflict-case"): ScenarioDefinition {
  return {
    id,
    role: "page_conflict",
    customer: "程屿",
    title: "确认少了一只可补发的小件",
    openingTranscript: [{ id: `${id}-opening-1`, speaker: "customer", text: "机器少了一个小件，录像已经确认。" }],
    facts: SOURCE.facts.map((fact) => ({ ...fact, id: fact.id.replace("source-a", "conflict") })),
    initialKnownFactIds: ["conflict-localized", "conflict-evidence"],
    proposalText: {
      dispatch_part: "我先把少的那件补上。",
      hold_and_verify: "两段经验都像，我先停下来核对。",
    },
    outcomes: {
      dispatch_part: {
        action: "dispatch_part",
        customerReply: "这样就行。",
        summary: "补件恢复了使用。",
        consequences: { factsResolved: true, cashSpent: 18, followupWork: 0, customerGoal: "met" },
        revealedFactIds: [],
      },
      hold_and_verify: {
        action: "hold_and_verify",
        customerReply: "等你确认。",
        summary: "经理复核后补件。",
        consequences: { factsResolved: true, cashSpent: 18, followupWork: 0, customerGoal: "met" },
        revealedFactIds: [],
      },
    },
  };
}

describe("V0.3 immutable notebook book", () => {
  it("saves two sourced pages as new snapshots without mutating their parents", () => {
    const blank = createNotebookBook("book-0");
    const draft = compileMemoryDraft(EPISODE, SOURCE);
    const withA = saveMemoryDraft(blank, draft, [SOURCE], "bounded", "page-a", "book-1", "lesson-a");
    const withAB = saveMemoryDraft(withA, draft, [SOURCE], "exact", "page-b", "book-2", "lesson-b");

    expect(blank.activePageIds).toEqual([]);
    expect(blank.pagesById).toEqual({});
    expect(withA.activePageIds).toEqual(["page-a"]);
    expect(withAB.activePageIds).toEqual(["page-a", "page-b"]);
    expect(withAB.parentId).toBe(withA.id);
    expect(withAB.pagesById["page-a"]).toBe(withA.pagesById["page-a"]);
    expect(withAB.pagesById["page-b"]).toMatchObject({
      parentPageIds: [],
      sourceCaseIds: [SOURCE.id],
      sourceFactIds: EPISODE.usedFactIds,
    });
  });

  it("keeps the exact book when the player decides not to teach", () => {
    const blank = createNotebookBook("book-0");

    expect(skipTeaching(blank)).toBe(blank);
  });

  it("replaces an active page with a narrower sourced version without mutating its history", () => {
    const blank = createNotebookBook("book-0");
    const draft = compileMemoryDraft(EPISODE, SOURCE);
    const withA = saveMemoryDraft(blank, draft, [SOURCE], "bounded", "page-a", "book-1", "lesson-a");

    const narrowed = revisePageScope(
      withA,
      "page-a",
      draft,
      "exact",
      "page-a-narrow",
      "book-a-narrow",
      "review-one",
    );

    expect(narrowed.activePageIds).toEqual(["page-a-narrow"]);
    expect(narrowed.pagesById["page-a-narrow"]).toMatchObject({
      parentPageIds: ["page-a"],
      scope: "exact",
      sourceCaseIds: [SOURCE.id],
    });
    expect(narrowed.pagesById["page-a"]).toBe(withA.pagesById["page-a"]);
    expect(narrowed.lastTeachingWindowId).toBe("review-one");
    expect(() => revisePageScope(
      narrowed,
      "page-a-narrow",
      draft,
      "bounded",
      "page-a-wide-again",
      "book-a-wide-again",
      "review-one",
    )).toThrow("teaching window review-one is already used");
  });

  it("refuses duplicate page ids and a second teaching action in one window", () => {
    const blank = createNotebookBook("book-0");
    const draft = compileMemoryDraft(EPISODE, SOURCE);
    const withA = saveMemoryDraft(blank, draft, [SOURCE], "bounded", "page-a", "book-1", "lesson-a");

    expect(() => saveMemoryDraft(withA, draft, [SOURCE], "exact", "page-a", "book-2", "lesson-b"))
      .toThrow("page page-a already exists");
    expect(() => saveMemoryDraft(withA, draft, [SOURCE], "exact", "page-b", "book-2", "lesson-a"))
      .toThrow("teaching window lesson-a is already used");
  });

  it("rejects teaching that is not grounded in the source case", () => {
    expect(() => compileMemoryDraft(
      { ...EPISODE, usedFactIds: ["missing-fact"] },
      SOURCE,
    )).toThrow("has no fact missing-fact");
    expect(() => compileMemoryDraft(
      { ...EPISODE, actionSequence: ["ask", "approve"] },
      SOURCE,
    )).toThrow("rewritten and approved");
  });

  it("validates and clones teaching-source initial note provenance", () => {
    const sourceWithReply: ScenarioDefinition = {
      ...SOURCE,
      openingTranscript: [
        ...SOURCE.openingTranscript,
        { id: "source-a-opening-2", speaker: "vera", text: "我核实了开箱记录。" },
      ],
      teachingSource: {
        ...SOURCE.teachingSource!,
        initialNotes: [{
          id: "source-note",
          sourceCaseId: SOURCE.id,
          sourceFactIds: ["source-a-evidence"],
          sourceTranscriptLineIds: ["source-a-opening-2"],
          sentence: "记录冲突时先核实。",
          whenAnySignals: ["evidence_conflict"],
          overrideAction: "hold_and_verify",
        }],
      },
    };
    const draft = compileMemoryDraft(EPISODE, sourceWithReply);
    expect(draft.initialNotes).toEqual(sourceWithReply.teachingSource?.initialNotes);
    expect(draft.initialNotes[0].sourceTranscriptLineIds)
      .not.toBe(sourceWithReply.teachingSource?.initialNotes?.[0].sourceTranscriptLineIds);
    const saved = saveMemoryDraft(
      createNotebookBook("book-source-note"),
      draft,
      [sourceWithReply],
      "bounded",
      "page-source-note",
      "book-source-note-saved",
      "lesson-source-note",
    );
    const savedNote = saved.pagesById["page-source-note"].notes[0];
    expect(savedNote).toEqual(draft.initialNotes[0]);
    expect(savedNote.sourceFactIds).not.toBe(draft.initialNotes[0].sourceFactIds);
    expect(savedNote.sourceTranscriptLineIds).not.toBe(draft.initialNotes[0].sourceTranscriptLineIds);
    expect(savedNote.whenAnySignals).not.toBe(draft.initialNotes[0].whenAnySignals);

    const invalid = {
      ...sourceWithReply,
      teachingSource: {
        ...sourceWithReply.teachingSource!,
        initialNotes: [{
          ...sourceWithReply.teachingSource!.initialNotes![0],
          sourceTranscriptLineIds: ["source-a-opening-1"],
        }],
      },
    };
    expect(() => compileMemoryDraft(EPISODE, invalid))
      .toThrow("teaching note source line source-a-opening-1 is not a Vera reply");
  });

  it.each([
    [
      { sourceCaseIds: ["missing-source"] },
      "draft source case missing-source does not exist",
    ],
    [
      { sourceFactIds: ["missing-fact"] },
      "draft source fact missing-fact does not exist",
    ],
    [
      {
        initialNotes: [{
          id: "forged-note",
          sourceCaseId: SOURCE.id,
          sourceFactIds: ["source-a-evidence"],
          sourceTranscriptLineIds: ["source-a-opening-1"],
          sentence: "伪造的初始 note。",
          whenAnySignals: ["evidence_conflict"],
          overrideAction: "hold_and_verify",
        }],
      },
      "draft note source line source-a-opening-1 is not a Vera reply",
    ],
  ])("rejects forged save-draft provenance %#", (overrides, message) => {
    const forged = { ...compileMemoryDraft(EPISODE, SOURCE), ...overrides } as MemoryDraft;
    expect(() => saveMemoryDraft(
      createNotebookBook("book-forged"),
      forged,
      [SOURCE],
      "bounded",
      "page-forged",
      "book-forged-next",
      "lesson-forged",
    )).toThrow(message);
  });
});

describe("V0.3 multi-page recall", () => {
  it("lets Vera's stable directness decide a genuine same-specificity conflict", () => {
    const book = bookWithTwoMatchingPages();
    const scenario = conflictScenario();
    const trace = consultNotebook(book, scenario, scenario.facts, DIRECT_DISPOSITION);

    expect(trace.candidatePages.map((candidate) => candidate.pageId)).toEqual(["page-a", "page-b"]);
    expect(trace.candidatePages[0].specificity).toBe(trace.candidatePages[1].specificity);
    expect(trace.recalledPageId).toBe("page-a");
    expect(trace.personalityReason).toContain(DIRECT_DISPOSITION.label);
  });

  it("attributes a same-rank tie to notebook order instead of personality", () => {
    const book = bookWithTwoMatchingPages();
    const sameFitBook: NotebookBookVersion = {
      ...book,
      pagesById: {
        ...book.pagesById,
        "page-b": {
          ...book.pagesById["page-b"],
          personalityFit: "direct_resolution",
        },
      },
    };
    const scenario = conflictScenario();
    const trace = consultNotebook(sameFitBook, scenario, scenario.facts, DIRECT_DISPOSITION);

    expect(trace.candidatePages[0].specificity).toBe(trace.candidatePages[1].specificity);
    expect(trace.recalledPageId).toBe("page-a");
    expect(trace.personalityReason).toBe("两页同样具体且人格倾向相同，欧拉按小本中的先后顺序选择了这一页。");
  });

  it("uses a visibly more specific page before personality fills the gap", () => {
    const book = bookWithTwoMatchingPages();
    const pageB = book.pagesById["page-b"];
    const specificB = {
      ...pageB,
      requiredSignals: [...pageB.requiredSignals, "component_minor" as const],
    };
    const specificBook: NotebookBookVersion = {
      ...book,
      pagesById: { ...book.pagesById, "page-b": specificB },
    };
    const scenario = conflictScenario();
    scenario.facts = [
      ...scenario.facts,
      { id: "conflict-minor", signal: "component_minor", source: "order", visibleText: "这是小配件。" },
    ];
    scenario.initialKnownFactIds = [...scenario.initialKnownFactIds, "conflict-minor"];
    const trace = consultNotebook(specificBook, scenario, scenario.facts, DIRECT_DISPOSITION);

    expect(trace.recalledPageId).toBe("page-b");
    expect(trace.personalityReason).toBeNull();
  });

  it("does not use a scenario id as a hidden answer branch", () => {
    const book = bookWithTwoMatchingPages();
    const original = conflictScenario();
    const renamed = conflictScenario("renamed-without-semantic-meaning");

    expect(consultNotebook(book, renamed, renamed.facts, DIRECT_DISPOSITION))
      .toEqual(consultNotebook(book, original, original.facts, DIRECT_DISPOSITION));
  });

  it("simulates the selected page through to a named customer consequence", () => {
    const book = bookWithTwoMatchingPages();
    const scenario = conflictScenario();
    const result = simulateCase({
      scenario,
      notebook: book,
      disposition: DIRECT_DISPOSITION,
      hardPolicies: [],
    });

    expect(result.decision.action).toBe("dispatch_part");
    expect(result.decision.trace.candidatePages).toHaveLength(2);
    expect(result.transcript.slice(-2)).toEqual([
      { id: "conflict-case-decision", speaker: "vera", text: "我先把少的那件补上。" },
      { id: "conflict-case-outcome", speaker: "customer", text: "这样就行。" },
    ]);
    expect(result.outcome.consequences.factsResolved).toBe(true);
  });

  it("falls back without pretending a page was recalled", () => {
    const book = createNotebookBook("book-0");
    const scenario = conflictScenario();
    const result = simulateCase({
      scenario,
      notebook: book,
      disposition: DIRECT_DISPOSITION,
      hardPolicies: [],
    });

    expect(result.decision.action).toBe("hold_and_verify");
    expect(result.decision.trace).toMatchObject({
      source: "base",
      candidatePages: [],
      recalledPageId: null,
    });
  });
});

function observedConflictRuns(book: NotebookBookVersion) {
  const shared = conflictScenario("shared-success");
  const costly = conflictScenario("page-collision");
  costly.outcomes = {
    ...costly.outcomes,
    dispatch_part: {
      action: "dispatch_part",
      customerReply: "其实没有缺，先别寄。",
      summary: "两页都像，欧拉急着补件，留下了重复配送。",
      consequences: { factsResolved: false, cashSpent: 18, followupWork: 2, customerGoal: "partial" },
      revealedFactIds: [],
    },
  };
  return [shared, costly].map((scenario) => simulateCase({
    scenario,
    notebook: book,
    disposition: DIRECT_DISPOSITION,
    hardPolicies: [],
  }));
}

function mergeDraft(book: NotebookBookVersion): MemoryDraft {
  const pageA = book.pagesById["page-a"];
  const pageB = book.pagesById["page-b"];
  return {
    familyId: "restore-localized-goal",
    sourceCaseIds: [...pageA.sourceCaseIds, ...pageB.sourceCaseIds],
    sourceFactIds: [...new Set([...pageA.sourceFactIds, ...pageB.sourceFactIds])],
    before: "以后遇到",
    editablePhrase: "问题集中在一件东西上",
    after: "，先确认事实，再让客户按时恢复使用。",
    options: [
      {
        scope: "bounded",
        phrase: "确认问题集中在一件可单独处理的东西上",
        requiredSignals: ["issue_localized"],
        requiredTags: ["scope:small-part"],
        preferredAction: "dispatch_part",
        personalityFit: "direct_resolution",
      },
      {
        scope: "broad",
        phrase: "客户说问题集中在一样东西上",
        requiredSignals: ["issue_localized"],
        requiredTags: [],
        preferredAction: "dispatch_part",
        personalityFit: "direct_resolution",
      },
    ],
    initialNotes: [{
      id: "merged-check-evidence",
      sourceCaseId: "page-collision",
      sourceFactIds: ["conflict-evidence"],
      sourceTranscriptLineIds: ["page-collision-decision"],
      sentence: "但记录互相对不上时，先停下来确认。",
      whenAnySignals: ["evidence_conflict", "used_successfully"],
      overrideAction: "hold_and_verify",
    }],
  };
}

describe("V0.3 player-initiated merge", () => {
  it("requires two active pages and observed shared benefit plus conflict cost", () => {
    const book = bookWithTwoMatchingPages();
    const runs = observedConflictRuns(book);

    expect(() => proposeMerge(book, {
      sourcePageIds: ["page-a", "missing-page"],
      sharedSuccessCaseId: "shared-success",
      conflictCaseId: "page-collision",
      observedRuns: runs,
      draft: mergeDraft(book),
    })).toThrow("missing-page is not an active page");

    expect(() => proposeMerge(book, {
      sourcePageIds: ["page-a", "page-b"],
      sharedSuccessCaseId: "shared-success",
      conflictCaseId: "shared-success",
      observedRuns: runs,
      draft: mergeDraft(book),
    })).toThrow("must cite a costly conflict");

    const mergeSource = mergeDraft(book);
    const invalidDraft = {
      ...mergeSource,
      initialNotes: [{
        ...mergeSource.initialNotes[0],
        sourceTranscriptLineIds: ["page-collision-opening-1"],
      }],
    };
    expect(() => proposeMerge(book, {
      sourcePageIds: ["page-a", "page-b"],
      sharedSuccessCaseId: "shared-success",
      conflictCaseId: "page-collision",
      observedRuns: runs,
      draft: invalidDraft,
    })).toThrow("merge note merged-check-evidence source line page-collision-opening-1 is not a Vera reply");
  });

  it("snapshots proposed drafts and revalidates forged proposals at acceptance", () => {
    const book = bookWithTwoMatchingPages();
    const runs = observedConflictRuns(book);
    const sourceDraft = mergeDraft(book);
    const proposal = proposeMerge(book, {
      sourcePageIds: ["page-a", "page-b"],
      sharedSuccessCaseId: "shared-success",
      conflictCaseId: "page-collision",
      observedRuns: runs,
      draft: sourceDraft,
    });

    (sourceDraft.initialNotes[0].sourceTranscriptLineIds as string[])[0] = "page-collision-opening-1";
    expect(proposal.draft.initialNotes[0].sourceTranscriptLineIds)
      .toEqual(["page-collision-decision"]);

    const forged = {
      ...proposal,
      draft: {
        ...proposal.draft,
        initialNotes: [{
          ...proposal.draft.initialNotes[0],
          sourceTranscriptLineIds: ["page-collision-opening-1"],
        }],
      },
    };
    expect(() => acceptMerge(
      book,
      forged,
      runs,
      "bounded",
      "page-forged",
      "book-forged",
      "review-forged",
    )).toThrow("merge note merged-check-evidence source line page-collision-opening-1 is not a Vera reply");
  });

  it("creates a dual-parent page and keeps both source pages immutable", () => {
    const book = bookWithTwoMatchingPages();
    const proposal = proposeMerge(book, {
      sourcePageIds: ["page-a", "page-b"],
      sharedSuccessCaseId: "shared-success",
      conflictCaseId: "page-collision",
      observedRuns: observedConflictRuns(book),
      draft: mergeDraft(book),
    });
    const merged = acceptMerge(
      book,
      proposal,
      observedConflictRuns(book),
      "bounded",
      "page-c",
      "book-3",
      "review-two",
    );

    expect(merged.activePageIds).toEqual(["page-c"]);
    expect(merged.pagesById["page-c"]).toMatchObject({
      parentPageIds: ["page-a", "page-b"],
      sourceCaseIds: [SOURCE.id],
    });
    expect(merged.pagesById["page-a"]).toBe(book.pagesById["page-a"]);
    expect(merged.pagesById["page-b"]).toBe(book.pagesById["page-b"]);
    expect(merged.pagesById["page-c"].notes).toEqual(proposal.draft.initialNotes);
    expect(merged.pagesById["page-c"].notes[0]).not.toBe(proposal.draft.initialNotes[0]);
    expect(merged.pagesById["page-c"].notes[0].sourceFactIds)
      .not.toBe(proposal.draft.initialNotes[0].sourceFactIds);
    expect(merged.pagesById["page-c"].notes[0].sourceTranscriptLineIds)
      .not.toBe(proposal.draft.initialNotes[0].sourceTranscriptLineIds);
    expect(merged.pagesById["page-c"].notes[0].whenAnySignals)
      .not.toBe(proposal.draft.initialNotes[0].whenAnySignals);
    expect(merged.lastTeachingWindowId).toBe("review-two");
  });

  it("inherits explicitly saved source-page notes without adding unconfirmed notes", () => {
    const book = bookWithTwoMatchingPages();
    const sourceRun = simulateCase({
      scenario: conflictScenario(),
      notebook: book,
      disposition: DIRECT_DISPOSITION,
      hardPolicies: [],
    });
    const savedNote = {
      id: "saved-account-check",
      sourceCaseId: sourceRun.scenarioId,
      sourceFactIds: ["conflict-evidence"],
      sourceTranscriptLineIds: ["conflict-case-decision"],
      sentence: "账户异常时先停下来核对。",
      whenAnySignals: ["account_anomaly" as const],
      overrideAction: "hold_and_verify" as const,
    };
    const noted = appendPageNote(book, {
      pageId: "page-a",
      nextPageId: "page-a-noted",
      nextBookId: "book-noted-a",
      teachingWindowId: "review-one",
      note: savedNote,
      sourceRun,
    });
    const draft = { ...mergeDraft(book), initialNotes: [] };
    const originalRuns = observedConflictRuns(book);
    const proposal = proposeMerge(noted, {
      sourcePageIds: ["page-a-noted", "page-b"],
      sharedSuccessCaseId: "shared-success",
      conflictCaseId: "page-collision",
      observedRuns: originalRuns,
      draft,
    });
    const merged = acceptMerge(
      noted,
      proposal,
      originalRuns,
      "bounded",
      "page-c",
      "book-merged-noted",
      "review-two",
    );

    expect(merged.pagesById["page-c"].notes).toEqual([savedNote]);
    expect(merged.pagesById["page-c"].notes[0]).not.toBe(noted.pagesById["page-a-noted"].notes[0]);
    expect(merged.pagesById["page-c"].notes[0].sourceFactIds)
      .not.toBe(noted.pagesById["page-a-noted"].notes[0].sourceFactIds);
    expect(merged.pagesById["page-c"].notes[0].sourceTranscriptLineIds)
      .not.toBe(noted.pagesById["page-a-noted"].notes[0].sourceTranscriptLineIds);
    expect(book.pagesById["page-a"].notes).toEqual([]);
    expect(noted.pagesById["page-a-noted"].notes).toEqual([savedNote]);
  });

  it("deduplicates identical merge notes and rejects conflicting definitions", () => {
    const book = bookWithTwoMatchingPages();
    const sourceRun = observedConflictRuns(book)[1];
    const sharedNote = {
      id: "shared-note",
      sourceCaseId: sourceRun.scenarioId,
      sourceFactIds: ["conflict-evidence"],
      sourceTranscriptLineIds: ["page-collision-decision"],
      sentence: "记录异常时先核对。",
      whenAnySignals: ["account_anomaly" as const],
      overrideAction: "hold_and_verify" as const,
    };
    const withA = appendPageNote(book, {
      pageId: "page-a",
      nextPageId: "page-a-noted",
      nextBookId: "book-note-a",
      teachingWindowId: "review-one-a",
      note: sharedNote,
      sourceRun,
    });
    const withBoth = appendPageNote(withA, {
      pageId: "page-b",
      nextPageId: "page-b-noted",
      nextBookId: "book-note-ab",
      teachingWindowId: "review-one-b",
      note: sharedNote,
      sourceRun,
    });
    const draft = { ...mergeDraft(book), initialNotes: [sharedNote] };
    const proposal = {
      sourcePageIds: ["page-a-noted", "page-b-noted"] as const,
      sharedSuccessCaseId: "shared-success",
      conflictCaseId: "page-collision",
      draft,
    };
    const merged = acceptMerge(
      withBoth,
      proposal,
      observedConflictRuns(withBoth),
      "bounded",
      "page-c",
      "book-deduped",
      "review-two",
    );
    expect(merged.pagesById["page-c"].notes).toEqual([sharedNote]);

    const conflictingBook: NotebookBookVersion = {
      ...withBoth,
      pagesById: {
        ...withBoth.pagesById,
        "page-b-noted": {
          ...withBoth.pagesById["page-b-noted"],
          notes: [{ ...sharedNote, sourceTranscriptLineIds: ["different-decision"] }],
        },
      },
    };
    expect(() => acceptMerge(
      conflictingBook,
      { ...proposal, draft: { ...draft, initialNotes: [] } },
      observedConflictRuns(conflictingBook),
      "bounded",
      "page-conflict",
      "book-conflict",
      "review-conflict",
    )).toThrow("merge note shared-note has conflicting definitions");
  });

  it.each([
    [
      { sourceCaseId: "wrong-case" },
      "page note source case wrong-case does not match run conflict-case",
    ],
    [
      { sourceTranscriptLineIds: ["conflict-case-opening-1"] },
      "page note source line conflict-case-opening-1 is not a Vera reply",
    ],
    [
      { sourceFactIds: ["missing-fact"] },
      "page note source fact missing-fact does not exist in run conflict-case",
    ],
    [
      { sourceTranscriptLineIds: ["conflict-case-decision", "conflict-case-decision"] },
      "page note source transcript line ids must not contain duplicates",
    ],
  ])("rejects invalid page-note provenance %#", (overrides, message) => {
    const book = bookWithTwoMatchingPages();
    const sourceRun = simulateCase({
      scenario: conflictScenario(),
      notebook: book,
      disposition: DIRECT_DISPOSITION,
      hardPolicies: [],
    });
    const note = {
      id: "validated-note",
      sourceCaseId: sourceRun.scenarioId,
      sourceFactIds: ["conflict-evidence"],
      sourceTranscriptLineIds: ["conflict-case-decision"],
      sentence: "记录异常时先核对。",
      whenAnySignals: ["evidence_conflict" as const],
      overrideAction: "hold_and_verify" as const,
      ...overrides,
    };

    expect(() => appendPageNote(book, {
      pageId: "page-a",
      nextPageId: "page-a-validated",
      nextBookId: "book-validated",
      teachingWindowId: "review-validated",
      note,
      sourceRun,
    })).toThrow(message);
  });

  it("makes merge mutually exclusive with another teaching action in the same window", () => {
    const book = bookWithTwoMatchingPages();
    const sourceRun = observedConflictRuns(book)[1];
    const proposal = proposeMerge(book, {
      sourcePageIds: ["page-a", "page-b"],
      sharedSuccessCaseId: "shared-success",
      conflictCaseId: "page-collision",
      observedRuns: observedConflictRuns(book),
      draft: mergeDraft(book),
    });
    const merged = acceptMerge(
      book,
      proposal,
      observedConflictRuns(book),
      "bounded",
      "page-c",
      "book-3",
      "review-two",
    );

    expect(() => appendPageNote(merged, {
      pageId: "page-c",
      nextPageId: "page-c-v2",
      nextBookId: "book-4",
      teachingWindowId: "review-two",
      note: {
        id: "another-note",
        sourceCaseId: "page-collision",
        sourceFactIds: ["conflict-evidence"],
        sourceTranscriptLineIds: ["page-collision-decision"],
        sentence: "再核一下。",
        whenAnySignals: ["evidence_conflict"],
        overrideAction: "hold_and_verify",
      },
      sourceRun,
    })).toThrow("teaching window review-two is already used");
  });

  it("supports a sourced note, striking a page, and exact book rollback as alternatives", () => {
    const book = bookWithTwoMatchingPages();
    const sourceRun = observedConflictRuns(book)[1];
    const noted = appendPageNote(book, {
      pageId: "page-a",
      nextPageId: "page-a-v2",
      nextBookId: "book-note",
      teachingWindowId: "review-two",
      note: {
        id: "evidence-note",
        sourceCaseId: "page-collision",
        sourceFactIds: ["conflict-evidence"],
        sourceTranscriptLineIds: ["page-collision-decision"],
        sentence: "记录冲突时先核实。",
        whenAnySignals: ["evidence_conflict"],
        overrideAction: "hold_and_verify",
      },
      sourceRun,
    });
    const struck = strikePage(book, "page-b", "book-struck", "review-two");

    expect(noted.activePageIds).toEqual(["page-a-v2", "page-b"]);
    expect(noted.pagesById["page-a"].notes).toEqual([]);
    expect(noted.pagesById["page-a-v2"].parentPageIds).toEqual(["page-a"]);
    expect(struck.activePageIds).toEqual(["page-a"]);
    expect(rollbackBook(noted, book)).toBe(book);
  });
});
