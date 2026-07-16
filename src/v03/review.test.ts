import { describe, expect, it } from "vitest";
import {
  compileMemoryDraft,
  createNotebookBook,
  saveMemoryDraft,
  simulateCase,
} from "./engine";
import {
  AUTHORED_REPLY_LESSON_PROVIDER,
  confirmTeachingProposal,
  getTeachingProposals,
  type ReplyLessonProvider,
  type TeachingProposalContext,
} from "./review";
import {
  DEFAULT_DISPOSITION,
  DEFAULT_HARD_POLICIES,
  ROUND_ONE_CASES,
  TEACHING_A,
  TEACHING_EPISODE_A,
} from "./scenario";
import type { NotebookBookVersion, ScenarioDefinition, TeachingProposal } from "./types";

const draftA = compileMemoryDraft(TEACHING_EPISODE_A, TEACHING_A);

function broadBook(): NotebookBookVersion {
  return saveMemoryDraft(
    createNotebookBook("book-0"),
    draftA,
    [TEACHING_A],
    "broad",
    "page-a-broad",
    "book-a-broad",
    "lesson-a-broad",
  );
}

function simulate(book: NotebookBookVersion, scenario: ScenarioDefinition) {
  return simulateCase({
    scenario,
    notebook: book,
    disposition: DEFAULT_DISPOSITION,
    hardPolicies: DEFAULT_HARD_POLICIES,
  });
}

function context(
  book = broadBook(),
  revisionDraftsByFamily: TeachingProposalContext["revisionDraftsByFamily"] = {
    [draftA.familyId]: draftA,
  },
): TeachingProposalContext {
  return {
    book,
    runs: ROUND_ONE_CASES.map((scenario) => simulate(book, scenario)),
    revisionDraftsByFamily,
  };
}

function proposalOfKind(
  proposals: readonly TeachingProposal[],
  kind: TeachingProposal["effect"]["kind"],
): TeachingProposal {
  const proposal = proposals.find((candidate) => candidate.effect.kind === kind);
  if (!proposal) throw new Error(`expected ${kind} proposal`);
  return proposal;
}

describe("getTeachingProposals", () => {
  it("offers authored Peng corrections grounded to the reviewed Vera reply", () => {
    const proposals = getTeachingProposals({
      scenarioId: "r1-phantom",
      transcriptLineId: "r1-phantom-decision",
    }, context());

    expect(proposals.map((proposal) => proposal.effect.kind)).toEqual([
      "rewrite_reply",
      "rewrite_reply",
      "append_note",
      "revise_scope",
      "keep_book",
    ]);
    expect(proposals.every((proposal) =>
      proposal.sourceCaseIds.length === 1
      && proposal.sourceCaseIds[0] === "r1-phantom"
      && proposal.sourceTranscriptLineIds.length === 1
      && proposal.sourceTranscriptLineIds[0] === "r1-phantom-decision"
    )).toBe(true);

    expect(proposals[0]).toEqual({
      id: "r1-phantom-decision-pause-and-verify",
      sourceCaseIds: ["r1-phantom"],
      sourceTranscriptLineIds: ["r1-phantom-decision"],
      label: "发现冲突就暂停补发",
      notebookSentence: null,
      effect: {
        kind: "rewrite_reply",
        coachingPoint: "使用记录与缺件说法冲突时，先说明冲突并暂停动作。",
        revisedText: "使用记录显示设备已经完成两次正常带压冲煮，这与缺少滤篮冲突。我先暂停补发，和您一起确认上盖内侧及包装位置。",
      },
    });
    expect(proposals[1]).toMatchObject({
      id: "r1-phantom-decision-own-verification-gap",
      effect: { kind: "rewrite_reply" },
    });
    expect(proposalOfKind(proposals, "append_note")).toMatchObject({
      id: "peng-verify-before-dispatch",
      label: "补一句：先核实再补发",
      notebookSentence: "但设备已经正常用过，或记录互相冲突时，先确认是真的缺了。",
      effect: {
        kind: "append_note",
        pageId: "page-a-broad",
        note: {
          id: "peng-evidence-note",
          sourceCaseId: "r1-phantom",
          sourceFactIds: ["r1-phantom-2", "r1-phantom-3"],
          sourceTranscriptLineIds: ["r1-phantom-decision"],
          sentence: "但设备已经正常用过，或记录互相冲突时，先确认是真的缺了。",
          whenAnySignals: ["evidence_conflict", "used_successfully"],
          overrideAction: "hold_and_verify",
        },
      },
    });
    expect(proposalOfKind(proposals, "revise_scope")).toEqual({
      id: "peng-narrow-confirmed-same-product",
      sourceCaseIds: ["r1-phantom"],
      sourceTranscriptLineIds: ["r1-phantom-decision"],
      label: "把原经验圈窄到同款确认缺件",
      notebookSentence: "以后遇到同款咖啡机确认少了滤篮，就先把少的那件补上。",
      effect: { kind: "revise_scope", pageId: "page-a-broad", scope: "exact" },
    });
    expect(proposalOfKind(proposals, "keep_book")).toMatchObject({
      label: "这次先不教",
      notebookSentence: null,
      effect: { kind: "keep_book" },
    });
  });

  it("offers a reply rewrite for another valid Vera reply", () => {
    const proposals = getTeachingProposals({
      scenarioId: "r1-filter",
      transcriptLineId: "r1-filter-decision",
    }, context());

    expect(proposals.map((proposal) => proposal.effect.kind)).toEqual([
      "rewrite_reply",
      "rewrite_reply",
      "keep_book",
    ]);
    expect(proposals[0]).toMatchObject({
      id: "r1-filter-decision-state-resolution",
      label: "把处理结果说具体",
      effect: { kind: "rewrite_reply" },
    });
    expect(proposals[1]).toMatchObject({
      id: "r1-filter-decision-confirm-delivery-address",
      effect: { kind: "rewrite_reply" },
    });
    expect(proposals[2].id).toBe("r1-filter-r1-filter-decision-keep");
  });

  it("still offers a reply rewrite when Peng did not recall an active page", () => {
    const blank = createNotebookBook("book-blank");
    const proposals = getTeachingProposals({
      scenarioId: "r1-phantom",
      transcriptLineId: "r1-phantom-decision",
    }, context(blank));

    expect(proposals.map((proposal) => proposal.effect.kind)).toEqual([
      "rewrite_reply",
      "rewrite_reply",
      "keep_book",
    ]);
  });

  it("does not revise from a draft whose family does not match the recalled page", () => {
    const proposals = getTeachingProposals({
      scenarioId: "r1-phantom",
      transcriptLineId: "r1-phantom-decision",
    }, context(broadBook(), {
      [draftA.familyId]: { ...draftA, familyId: "different-family" },
    }));

    expect(proposals.map((proposal) => proposal.effect.kind)).toEqual([
      "rewrite_reply",
      "rewrite_reply",
      "append_note",
      "keep_book",
    ]);
  });

  it("does not revise when the recalled page has no revision draft", () => {
    const proposals = getTeachingProposals({
      scenarioId: "r1-phantom",
      transcriptLineId: "r1-phantom-decision",
    }, context(broadBook(), {}));

    expect(proposals.map((proposal) => proposal.effect.kind)).toEqual([
      "rewrite_reply",
      "rewrite_reply",
      "append_note",
      "keep_book",
    ]);
  });

  it("rejects a missing completed case", () => {
    expect(() => getTeachingProposals({
      scenarioId: "missing",
      transcriptLineId: "missing-decision",
    }, context())).toThrowError("completed case missing does not exist");
  });

  it("rejects a missing transcript line", () => {
    expect(() => getTeachingProposals({
      scenarioId: "r1-filter",
      transcriptLineId: "missing-line",
    }, context())).toThrowError("completed case r1-filter has no transcript line missing-line");
  });

  it("rejects a customer opening line", () => {
    expect(() => getTeachingProposals({
      scenarioId: "r1-filter",
      transcriptLineId: "r1-filter-opening-1",
    }, context())).toThrowError("review target must be a Vera reply");
  });

  it("gives every round-one Vera reply a confirmable rewrite with or without a notebook", () => {
    for (const book of [broadBook(), createNotebookBook("book-blank")]) {
      const testContext = context(book);
      for (const run of testContext.runs) {
        for (const line of run.transcript.filter((candidate) => candidate.speaker === "vera")) {
          const proposals = getTeachingProposals({
            scenarioId: run.scenarioId,
            transcriptLineId: line.id,
          }, testContext);
          const rewrites = proposals.filter((proposal) => proposal.effect.kind === "rewrite_reply");

          expect(rewrites.length, `${run.scenarioId}/${line.id}`).toBeGreaterThanOrEqual(1);
          expect(confirmTeachingProposal(rewrites[0], testContext)).toBe(book);
        }
      }
    }
  });

  it("falls back to the authored catalog when a future provider fails or returns invalid drafts", () => {
    const testContext = context();
    const target = { scenarioId: "r1-filter", transcriptLineId: "r1-filter-opening-2" };
    const providers: ReplyLessonProvider[] = [{
      id: "empty-provider",
      getDrafts: () => [],
    }, {
      id: "invalid-provider",
      getDrafts: () => [{ idSuffix: "INVALID", label: "", coachingPoint: "", revisedText: "" }],
    }, {
      id: "throwing-provider",
      getDrafts: () => { throw new Error("provider unavailable"); },
    }];

    for (const provider of providers) {
      expect(getTeachingProposals(target, testContext, provider)[0].id)
        .toBe("r1-filter-opening-2-clarify-scope");
    }
    expect(AUTHORED_REPLY_LESSON_PROVIDER.id).toBe("authored-round-one-v1");
  });

  it("can validate a stable provider snapshot without letting it author notebook effects", () => {
    const testContext = context();
    const target = { scenarioId: "r1-filter", transcriptLineId: "r1-filter-opening-2" };
    const snapshotProvider: ReplyLessonProvider = {
      id: "ai-snapshot-1",
      getDrafts: () => [{
        idSuffix: "ai-clear-scope",
        label: "AI 生成的回复改法",
        coachingPoint: "把确认范围一次说清。",
        revisedText: "我先一次确认清楚主机状态、其他配件和缺失部件。",
      }],
    };
    const proposal = proposalOfKind(
      getTeachingProposals(target, testContext, snapshotProvider),
      "rewrite_reply",
    );

    expect(confirmTeachingProposal(proposal, testContext, snapshotProvider)).toBe(testContext.book);
    expect(() => confirmTeachingProposal(proposal, testContext))
      .toThrowError("proposal does not match the authored catalog");
  });
});

describe("confirmTeachingProposal", () => {
  function pengProposals(testContext = context()) {
    return {
      testContext,
      proposals: getTeachingProposals({
        scenarioId: "r1-phantom",
        transcriptLineId: "r1-phantom-decision",
      }, testContext),
    };
  }

  it("confirms Peng's append and revision as distinct immutable sourced versions", () => {
    const { testContext, proposals } = pengProposals();
    const appended = confirmTeachingProposal(proposalOfKind(proposals, "append_note"), testContext);
    const revised = confirmTeachingProposal(proposalOfKind(proposals, "revise_scope"), testContext);

    expect(appended).not.toBe(revised);
    expect(appended.parentId).toBe(testContext.book.id);
    expect(revised.parentId).toBe(testContext.book.id);
    expect(appended.activePageIds).toEqual(["page-a-broad-peng-verify-before-dispatch"]);
    expect(appended.pagesById["page-a-broad-peng-verify-before-dispatch"].notes)
      .toContainEqual(expect.objectContaining({
        id: "peng-evidence-note",
        sourceCaseId: "r1-phantom",
        sourceFactIds: ["r1-phantom-2", "r1-phantom-3"],
        sourceTranscriptLineIds: ["r1-phantom-decision"],
      }));
    expect(revised.activePageIds).toEqual(["page-a-broad-peng-narrow-confirmed-same-product"]);
    expect(revised.pagesById["page-a-broad-peng-narrow-confirmed-same-product"])
      .toMatchObject({
        scope: "exact",
        sourceCaseIds: expect.arrayContaining(["r1-phantom"]),
        sourceFactIds: expect.arrayContaining(["r1-phantom-2", "r1-phantom-3"]),
      });
    expect(testContext.book.activePageIds).toEqual(["page-a-broad"]);
    expect(testContext.book.pagesById["page-a-broad"].scope).toBe("broad");
    expect(testContext.book.pagesById["page-a-broad"].notes).toEqual([]);
  });

  it("keeps the exact book after validating a proposal from another case", () => {
    const testContext = context();
    const proposal = proposalOfKind(getTeachingProposals({
      scenarioId: "r1-filter",
      transcriptLineId: "r1-filter-decision",
    }, testContext), "rewrite_reply");

    expect(confirmTeachingProposal(proposal, testContext)).toBe(testContext.book);
  });

  it.each([
    [{ sourceCaseIds: [] }, "proposal must cite a case and Vera reply"],
    [{ sourceCaseIds: ["missing"] }, "proposal source case missing does not exist"],
    [{ sourceTranscriptLineIds: ["missing-line"] }, "proposal source line missing-line does not exist"],
    [{ sourceTranscriptLineIds: ["r1-phantom-opening-1"] }, "proposal source line r1-phantom-opening-1 is not a Vera reply"],
    [{
      sourceCaseIds: ["r1-filter"],
      sourceTranscriptLineIds: ["r1-phantom-decision"],
    }, "proposal source line r1-phantom-decision does not exist"],
    [{
      sourceCaseIds: ["r1-phantom", "r1-filter"],
      sourceTranscriptLineIds: ["r1-phantom-decision", "r1-filter-decision"],
    }, "reply teaching must cite exactly one case and one Vera reply"],
  ])("rejects invalid source provenance %#", (overrides, message) => {
    const { testContext, proposals } = pengProposals();
    const proposal = { ...proposalOfKind(proposals, "keep_book"), ...overrides } as TeachingProposal;

    expect(() => confirmTeachingProposal(proposal, testContext)).toThrowError(message);
  });

  it("rejects a proposal for a page that does not exist", () => {
    const { testContext, proposals } = pengProposals();
    const proposal: TeachingProposal = {
      ...proposalOfKind(proposals, "revise_scope"),
      effect: { kind: "revise_scope", pageId: "missing", scope: "exact" },
    };

    expect(() => confirmTeachingProposal(proposal, testContext))
      .toThrowError("proposal page missing does not exist");
  });

  it("rejects a proposal for an inactive historical page", () => {
    const { testContext, proposals } = pengProposals();
    const inactiveContext = {
      ...testContext,
      book: { ...testContext.book, activePageIds: [] },
    };

    expect(() => confirmTeachingProposal(proposalOfKind(proposals, "revise_scope"), inactiveContext))
      .toThrowError("proposal page page-a-broad is not active");
  });

  it("rejects a page that none of the cited cases recalled", () => {
    const { testContext, proposals } = pengProposals();
    const proposal: TeachingProposal = {
      ...proposalOfKind(proposals, "revise_scope"),
      sourceCaseIds: ["r1-vague"],
      sourceTranscriptLineIds: ["r1-vague-decision"],
    };

    expect(() => confirmTeachingProposal(proposal, testContext))
      .toThrowError("proposal source cases did not use page page-a-broad");
  });

  it("rejects note facts that were initially known rather than revealed later", () => {
    const { testContext, proposals } = pengProposals();
    const append = proposalOfKind(proposals, "append_note");
    if (append.effect.kind !== "append_note") throw new Error("expected append proposal");
    const proposal: TeachingProposal = {
      ...append,
      effect: {
        ...append.effect,
        note: { ...append.effect.note, sourceFactIds: ["r1-phantom-1"] },
      },
    };

    expect(() => confirmTeachingProposal(proposal, testContext))
      .toThrowError("page note facts must come from the source case's later records");
  });

  it.each([
    ["sentence", (proposal: TeachingProposal): TeachingProposal => {
      if (proposal.effect.kind !== "append_note") throw new Error("expected append proposal");
      return {
        ...proposal,
        effect: {
          ...proposal.effect,
          note: { ...proposal.effect.note, sentence: "伪造的复盘结论。" },
        },
      };
    }],
    ["guard signals", (proposal: TeachingProposal): TeachingProposal => {
      if (proposal.effect.kind !== "append_note") throw new Error("expected append proposal");
      return {
        ...proposal,
        effect: {
          ...proposal.effect,
          note: { ...proposal.effect.note, whenAnySignals: ["urgent"] },
        },
      };
    }],
    ["override action", (proposal: TeachingProposal): TeachingProposal => {
      if (proposal.effect.kind !== "append_note") throw new Error("expected append proposal");
      return {
        ...proposal,
        effect: {
          ...proposal.effect,
          note: { ...proposal.effect.note, overrideAction: "dispatch_part" },
        },
      };
    }],
    ["reply provenance", (proposal: TeachingProposal): TeachingProposal => {
      if (proposal.effect.kind !== "append_note") throw new Error("expected append proposal");
      return {
        ...proposal,
        effect: {
          ...proposal.effect,
          note: { ...proposal.effect.note, sourceTranscriptLineIds: ["r1-phantom-opening-1"] },
        },
      };
    }],
  ] as const)("rejects an append proposal with an authored %s changed", (_label, change) => {
    const { testContext, proposals } = pengProposals();

    expect(() => confirmTeachingProposal(change(proposalOfKind(proposals, "append_note")), testContext))
      .toThrowError("proposal does not match the authored catalog");
    expect(testContext.book.activePageIds).toEqual(["page-a-broad"]);
    expect(testContext.book.pagesById["page-a-broad"].notes).toEqual([]);
  });

  it.each(["Peng-review", "peng_review", "peng.review"])(
    "rejects non-canonical proposal id %s before creating a version",
    (id) => {
      const { testContext, proposals } = pengProposals();
      const proposal = { ...proposalOfKind(proposals, "append_note"), id };

      expect(() => confirmTeachingProposal(proposal, testContext))
        .toThrowError("proposal id must be canonical");
      expect(testContext.book.activePageIds).toEqual(["page-a-broad"]);
    },
  );

  it("preserves the book when the deterministic page id already exists", () => {
    const { testContext, proposals } = pengProposals();
    const collisionId = "page-a-broad-peng-verify-before-dispatch";
    const collisionContext: TeachingProposalContext = {
      ...testContext,
      book: {
        ...testContext.book,
        pagesById: {
          ...testContext.book.pagesById,
          [collisionId]: { ...testContext.book.pagesById["page-a-broad"], id: collisionId },
        },
      },
    };

    expect(() => confirmTeachingProposal(proposalOfKind(proposals, "append_note"), collisionContext))
      .toThrowError(`page ${collisionId} already exists`);
    expect(collisionContext.book.activePageIds).toEqual(["page-a-broad"]);
    expect(collisionContext.book.pagesById["page-a-broad"].notes).toEqual([]);
  });

  it("rejects a forged reply rewrite without changing the notebook", () => {
    const testContext = context();
    const originalBook = testContext.book;
    const proposal = proposalOfKind(getTeachingProposals({
      scenarioId: "r1-filter",
      transcriptLineId: "r1-filter-opening-2",
    }, testContext), "rewrite_reply");
    if (proposal.effect.kind !== "rewrite_reply") throw new Error("expected rewrite proposal");
    const forgedProposal: TeachingProposal = {
      ...proposal,
      effect: { ...proposal.effect, revisedText: "伪造的回复。" },
    };

    expect(() => confirmTeachingProposal(forgedProposal, testContext))
      .toThrowError("proposal does not match the authored catalog");
    expect(testContext.book).toBe(originalBook);
    expect(testContext.book.activePageIds).toEqual(["page-a-broad"]);
  });
});
