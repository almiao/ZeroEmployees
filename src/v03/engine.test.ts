import { describe, expect, it } from "vitest";
import {
  compileMemoryDraft,
  createNotebookBook,
  saveMemoryDraft,
  skipTeaching,
} from "./engine";
import type { ScenarioDefinition, TeachingEpisode } from "./types";

const SOURCE: ScenarioDefinition = {
  id: "source-a",
  role: "teaching_source",
  customer: "林茉",
  title: "确认少了滤篮",
  openingTranscript: [{ speaker: "customer", text: "箱里没有滤篮。" }],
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

describe("V0.3 immutable notebook book", () => {
  it("saves two sourced pages as new snapshots without mutating their parents", () => {
    const blank = createNotebookBook("book-0");
    const draft = compileMemoryDraft(EPISODE, SOURCE);
    const withA = saveMemoryDraft(blank, draft, "bounded", "page-a", "book-1", "lesson-a");
    const withAB = saveMemoryDraft(withA, draft, "exact", "page-b", "book-2", "lesson-b");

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

  it("refuses duplicate page ids and a second teaching action in one window", () => {
    const blank = createNotebookBook("book-0");
    const draft = compileMemoryDraft(EPISODE, SOURCE);
    const withA = saveMemoryDraft(blank, draft, "bounded", "page-a", "book-1", "lesson-a");

    expect(() => saveMemoryDraft(withA, draft, "exact", "page-a", "book-2", "lesson-b"))
      .toThrow("page page-a already exists");
    expect(() => saveMemoryDraft(withA, draft, "exact", "page-b", "book-2", "lesson-a"))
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
});
