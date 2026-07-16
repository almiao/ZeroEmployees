import { describe, expect, it } from "vitest";
import {
  AUTHORED_REPLY_LESSON_DRAFTS,
  getAuthoredReplyLessonDrafts,
} from "./replyTeachingCatalog";
import { ROUND_ONE_CASES } from "./scenario";

const CANONICAL_ID_SUFFIX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function roundOneVeraReplyIds(): string[] {
  return ROUND_ONE_CASES.flatMap((scenario) => [
    ...scenario.openingTranscript
      .filter((line) => line.speaker === "vera")
      .map((line) => line.id),
    `${scenario.id}-decision`,
  ]);
}

describe("authored reply teaching fallback catalog", () => {
  it("covers every first-batch runtime Vera reply with two complete drafts", () => {
    const replyIds = roundOneVeraReplyIds();

    expect(replyIds).toHaveLength(18);
    expect(new Set(replyIds).size).toBe(18);

    for (const replyId of replyIds) {
      const drafts = getAuthoredReplyLessonDrafts(replyId);
      expect(drafts, `${replyId} should have two authored fallbacks`).toHaveLength(2);
      expect(new Set(drafts.map((draft) => draft.idSuffix)).size).toBe(2);

      for (const draft of drafts) {
        expect(draft.idSuffix).toMatch(CANONICAL_ID_SUFFIX);
        expect(draft.label.trim()).not.toBe("");
        expect(draft.coachingPoint.trim()).not.toBe("");
        expect(draft.revisedText.trim()).not.toBe("");
      }
    }
  });

  it("contains exactly the 18 known Vera reply keys without duplicates", () => {
    const expectedReplyIds = roundOneVeraReplyIds();
    const catalogKeys = Object.keys(AUTHORED_REPLY_LESSON_DRAFTS);

    expect(catalogKeys).toHaveLength(18);
    expect(new Set(catalogKeys).size).toBe(catalogKeys.length);
    expect(new Set(catalogKeys)).toEqual(new Set(expectedReplyIds));
  });

  it("does not return drafts for customer lines or unknown transcript keys", () => {
    const customerLineIds = ROUND_ONE_CASES.flatMap((scenario) =>
      scenario.openingTranscript
        .filter((line) => line.speaker === "customer")
        .map((line) => line.id)
    );

    for (const lineId of customerLineIds) {
      expect(getAuthoredReplyLessonDrafts(lineId)).toEqual([]);
      expect(AUTHORED_REPLY_LESSON_DRAFTS).not.toHaveProperty(lineId);
    }
    expect(getAuthoredReplyLessonDrafts("unknown-reply-key")).toEqual([]);
    expect(AUTHORED_REPLY_LESSON_DRAFTS).not.toHaveProperty("unknown-reply-key");
  });
});
