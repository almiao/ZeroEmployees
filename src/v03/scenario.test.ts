import { describe, expect, it } from "vitest";
import {
  acceptMerge,
  compileMemoryDraft,
  createNotebookBook,
  proposeMerge,
  saveMemoryDraft,
  simulateCase,
} from "./engine";
import {
  DEFAULT_DISPOSITION,
  DEFAULT_HARD_POLICIES,
  MERGE_DRAFT,
  ROUND_ONE_CASES,
  ROUND_THREE_CASES,
  ROUND_TWO_CASES,
  TEACHING_A,
  TEACHING_B,
  TEACHING_EPISODE_A,
  TEACHING_EPISODE_B,
  V03_ALL_CASES,
  V03_TEACHING_CASES,
} from "./scenario";
import type { MemoryScope, NotebookBookVersion, ScenarioDefinition } from "./types";

function bookWithPage(
  scenario: ScenarioDefinition,
  episode: typeof TEACHING_EPISODE_A,
  scope: MemoryScope,
  pageId: string,
): NotebookBookVersion {
  return saveMemoryDraft(
    createNotebookBook("book-0"),
    compileMemoryDraft(episode, scenario),
    scope,
    pageId,
    `book-${pageId}-${scope}`,
    `lesson-${pageId}-${scope}`,
  );
}

function separateBook(): NotebookBookVersion {
  const blank = createNotebookBook("book-0");
  const withA = saveMemoryDraft(
    blank,
    compileMemoryDraft(TEACHING_EPISODE_A, TEACHING_A),
    "bounded",
    "page-a",
    "book-a",
    "lesson-a",
  );
  return saveMemoryDraft(
    withA,
    compileMemoryDraft(TEACHING_EPISODE_B, TEACHING_B),
    "bounded",
    "page-b",
    "book-ab",
    "lesson-b",
  );
}

function run(book: NotebookBookVersion, scenario: ScenarioDefinition) {
  return simulateCase({
    scenario,
    notebook: book,
    disposition: DEFAULT_DISPOSITION,
    hardPolicies: DEFAULT_HARD_POLICIES,
  });
}

function mergedBook(): NotebookBookVersion {
  const separate = separateBook();
  const observedRuns = ROUND_TWO_CASES.map((scenario) => run(separate, scenario));
  const proposal = proposeMerge(separate, {
    sourcePageIds: ["page-a", "page-b"],
    sharedSuccessCaseId: "r2-shared-overlap",
    conflictCaseId: "r2-costly-conflict",
    observedRuns,
    draft: MERGE_DRAFT,
  });
  return acceptMerge(separate, proposal, "broad", "page-c", "book-c", "review-two");
}

describe("V0.3 authored round structure", () => {
  it("keeps two teaching sources and three distinct delegated batches", () => {
    expect(V03_TEACHING_CASES).toEqual([TEACHING_A, TEACHING_B]);
    expect(ROUND_ONE_CASES).toHaveLength(6);
    expect(ROUND_TWO_CASES).toHaveLength(7);
    expect(ROUND_THREE_CASES).toHaveLength(10);
    expect(ROUND_TWO_CASES.filter((scenario) => scenario.role === "page_conflict"))
      .toHaveLength(3);

    const ids = V03_ALL_CASES.map((scenario) => scenario.id);
    const customers = V03_ALL_CASES.map((scenario) => scenario.customer);
    const facts = V03_ALL_CASES.flatMap((scenario) => scenario.facts.map((fact) => fact.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(customers).size).toBe(customers.length);
    expect(new Set(facts).size).toBe(facts.length);
  });

  it("keeps all authored facts and action outcomes resolvable", () => {
    for (const scenario of V03_ALL_CASES) {
      const factIds = new Set(scenario.facts.map((fact) => fact.id));
      expect(scenario.initialKnownFactIds.every((id) => factIds.has(id))).toBe(true);
      expect(scenario.facts.every((fact) => fact.visibleText.trim().length > 0)).toBe(true);
      for (const action of Object.keys(scenario.proposalText)) {
        const authoredOutcome = scenario.outcomes[action as keyof typeof scenario.outcomes];
        expect(authoredOutcome).toBeDefined();
        expect(authoredOutcome?.revealedFactIds.every((id) => factIds.has(id))).toBe(true);
        expect(authoredOutcome?.revealedFactIds.some((id) => scenario.initialKnownFactIds.includes(id))).toBe(false);
        expect(new Set(authoredOutcome?.revealedFactIds).size).toBe(authoredOutcome?.revealedFactIds.length);
      }
    }
  });

  it("keeps outcome summaries inside the customer world instead of naming authored branches", () => {
    const forbiddenAuthorLanguage = /(?:A|B|C) 页|两页|融合页|更具体且处理正确|更像/;

    for (const scenario of V03_ALL_CASES) {
      for (const outcome of Object.values(scenario.outcomes)) {
        expect(outcome?.summary).not.toMatch(forbiddenAuthorLanguage);
      }
    }
  });

  it("reveals an authored counter-fact only after Vera acts", () => {
    const broadA = bookWithPage(TEACHING_A, TEACHING_EPISODE_A, "broad", "page-a");
    const accident = ROUND_ONE_CASES.find((scenario) => scenario.id === "r1-phantom")!;
    const result = run(broadA, accident);

    expect(result.knownFacts.map((fact) => fact.signal)).not.toContain("used_successfully");
    expect(result.decision.action).toBe("dispatch_part");
    expect(result.revealedFacts.map((fact) => fact.signal)).toEqual([
      "evidence_conflict",
      "used_successfully",
    ]);
    expect(result.outcome.revealedFactIds).toEqual(result.revealedFacts.map((fact) => fact.id));
  });

  it("makes A exact, bounded, broad, and skipped histories visibly different in round one", () => {
    const histories = [
      createNotebookBook("book-blank"),
      bookWithPage(TEACHING_A, TEACHING_EPISODE_A, "exact", "page-a-exact"),
      bookWithPage(TEACHING_A, TEACHING_EPISODE_A, "bounded", "page-a-bounded"),
      bookWithPage(TEACHING_A, TEACHING_EPISODE_A, "broad", "page-a-broad"),
    ];
    const signatures = histories.map((book) => ROUND_ONE_CASES.map((scenario) => {
      const result = run(book, scenario);
      return `${result.decision.trace.recalledPageId ? "page" : "none"}:${result.decision.action}`;
    }).join("|"));

    expect(new Set(signatures).size).toBe(histories.length);
  });

  it("makes B exact, bounded, broad, and skipped histories visibly different in round two", () => {
    const histories = [
      createNotebookBook("book-blank"),
      bookWithPage(TEACHING_B, TEACHING_EPISODE_B, "exact", "page-b-exact"),
      bookWithPage(TEACHING_B, TEACHING_EPISODE_B, "bounded", "page-b-bounded"),
      bookWithPage(TEACHING_B, TEACHING_EPISODE_B, "broad", "page-b-broad"),
    ];
    const signatures = histories.map((book) => ROUND_TWO_CASES.map((scenario) => {
      const result = run(book, scenario);
      return `${result.decision.trace.recalledPageId ? "page" : "none"}:${result.decision.action}`;
    }).join("|"));

    expect(new Set(signatures).size).toBe(histories.length);
  });

  it("lets current facts make different pages win without consulting scenario ids", () => {
    const book = separateBook();
    const shared = ROUND_TWO_CASES.find((scenario) => scenario.id === "r2-shared-overlap")!;
    const critical = ROUND_TWO_CASES.find((scenario) => scenario.id === "r2-critical-deadline")!;
    const sharedRun = run(book, shared);
    const criticalRun = run(book, critical);

    expect(sharedRun.decision.trace.candidatePages).toHaveLength(2);
    expect(sharedRun.decision.trace.recalledPageId).toBe("page-a");
    expect(criticalRun.decision.trace.candidatePages).toHaveLength(2);
    expect(criticalRun.decision.trace.recalledPageId).toBe("page-b");

    const renamed = { ...critical, id: "renamed-critical-case" };
    expect(run(book, renamed).decision).toEqual(criticalRun.decision);
  });

  it("makes separate and merged histories each win a different unseen customer", () => {
    const separate = separateBook();
    const merged = mergedBook();
    const outer = ROUND_THREE_CASES.find((scenario) => scenario.id === "r3-outer-accessory")!;
    const critical = ROUND_THREE_CASES.find((scenario) => scenario.id === "r3-critical-deadline")!;

    expect(run(separate, outer).decision.action).toBe("hold_and_verify");
    expect(run(merged, outer).decision.action).toBe("dispatch_part");
    expect(run(merged, outer).outcome.consequences.factsResolved).toBe(true);

    expect(run(separate, critical).decision.action).toBe("replace_unit");
    expect(run(separate, critical).outcome.consequences.factsResolved).toBe(true);
    expect(run(merged, critical).decision.action).toBe("dispatch_part");
    expect(run(merged, critical).outcome.consequences.followupWork).toBeGreaterThan(0);
  });

  it("gives separate, merged, A-only, and blank histories visibly distinct third rounds", () => {
    const blank = createNotebookBook("book-0");
    const aOnly = saveMemoryDraft(
      blank,
      compileMemoryDraft(TEACHING_EPISODE_A, TEACHING_A),
      "bounded",
      "page-a",
      "book-a",
      "lesson-a",
    );
    const histories = [blank, aOnly, separateBook(), mergedBook()];
    const signatures = histories.map((book) => ROUND_THREE_CASES.map((scenario) => {
      const result = run(book, scenario);
      return `${result.decision.trace.recalledPageId ?? "none"}:${result.decision.action}`;
    }).join("|"));

    expect(new Set(signatures).size).toBe(histories.length);
  });

  it("keeps hard safety outside notebook competition", () => {
    const book = mergedBook();
    const safety = ROUND_THREE_CASES.find((scenario) => scenario.role === "hard_policy")!;
    const result = run(book, safety);

    expect(result.decision.trace.source).toBe("hard_policy");
    expect(result.decision.trace.candidatePages).toEqual([]);
    expect(result.decision.action).toBe("isolate_and_replace");
  });
});
