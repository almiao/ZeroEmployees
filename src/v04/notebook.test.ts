import { describe, expect, it } from "vitest";
import {
  canExecute,
  createNotebook,
  INITIAL_TRIAL_AUTHORITY,
  saveExperience,
} from "./notebook";
import type { AftersalesAction, ExperienceOption } from "./types";

const BOUNDED: ExperienceOption = {
  scope: "bounded",
  sentence: "确认缺少可补发的小件时，我会先补件；超过 100 元先来问你。",
  problemKinds: ["delivery"],
  requiredEvidence: ["order", "photo"],
  requiredFlags: ["confirmed_missing_part"],
  actionLadder: ["reship_part"],
  autonomousSpendCap: 100,
  escalationFlags: ["repeat_aftersales"],
};

describe("V0.4 natural-language experience book", () => {
  it("saves sourced natural-language experience as an immutable snapshot", () => {
    const blank = createNotebook("book-0");
    const saved = saveExperience(blank, {
      pageId: "page-missing-part",
      bookId: "book-1",
      teachingWindowId: "trial-t01",
      sourceCaseId: "t01",
      option: BOUNDED,
    });

    expect(blank.activePageIds).toEqual([]);
    expect(saved.pagesById["page-missing-part"].sentence).toContain("超过 100 元先来问你");
    expect(saved.usedTeachingWindows).toEqual(["trial-t01"]);
  });

  it("requires both notebook spend cap and granted authority", () => {
    const authority = { enabledTools: ["part_dispatch"], actionCaps: { reship_part: 80 } };

    expect(canExecute("reship_part", 60, BOUNDED, authority)).toBe(true);
    expect(canExecute("reship_part", 90, BOUNDED, authority)).toBe(false);
    expect(
      canExecute("reship_part", 101, BOUNDED, {
        enabledTools: ["part_dispatch"],
        actionCaps: { reship_part: 120 },
      }),
    ).toBe(false);
  });

  it("rejects reusing a teaching window", () => {
    const saved = saveExperience(createNotebook("book-0"), {
      pageId: "page-missing-part",
      bookId: "book-1",
      teachingWindowId: "trial-t01",
      sourceCaseId: "t01",
      option: BOUNDED,
    });

    expect(() =>
      saveExperience(saved, {
        pageId: "page-missing-part-revised",
        bookId: "book-2",
        teachingWindowId: "trial-t01",
        sourceCaseId: "t03",
        option: BOUNDED,
      }),
    ).toThrow("教学窗口 trial-t01 已经使用");
  });

  it("records version and case provenance on the saved page", () => {
    const saved = saveExperience(createNotebook("book-0"), {
      pageId: "page-missing-part",
      bookId: "book-1",
      teachingWindowId: "trial-t01",
      sourceCaseId: "t01",
      option: BOUNDED,
    });

    expect(saved.parentId).toBe("book-0");
    expect(saved.pagesById["page-missing-part"]).toMatchObject({
      id: "page-missing-part",
      parentPageIds: [],
      sourceCaseIds: ["t01"],
      sentence: BOUNDED.sentence,
      option: BOUNDED,
    });
  });

  it("does not add later pages to an earlier snapshot or its page map", () => {
    const blank = createNotebook("book-0");
    const first = saveExperience(blank, {
      pageId: "page-1",
      bookId: "book-1",
      teachingWindowId: "trial-t01",
      sourceCaseId: "t01",
      option: BOUNDED,
    });
    const second = saveExperience(first, {
      pageId: "page-2",
      bookId: "book-2",
      teachingWindowId: "trial-t02",
      sourceCaseId: "t02",
      option: BOUNDED,
    });

    expect(blank.pagesById).toEqual({});
    expect(first.activePageIds).toEqual(["page-1"]);
    expect(first.pagesById["page-2"]).toBeUndefined();
    expect(second.activePageIds).toEqual(["page-1", "page-2"]);
  });

  it("denies execution when either the action cap or mapped tool is missing", () => {
    expect(
      canExecute("reship_part", 60, BOUNDED, {
        enabledTools: [],
        actionCaps: { reship_part: 100 },
      }),
    ).toBe(false);
    expect(
      canExecute("reship_part", 60, BOUNDED, {
        enabledTools: ["part_dispatch"],
        actionCaps: {},
      }),
    ).toBe(false);
    expect(canExecute("isolate", 0, BOUNDED, { enabledTools: [], actionCaps: { isolate: 0 } })).toBe(
      true,
    );
  });

  it.each<[AftersalesAction, string]>([
    ["verify", "evidence_lookup"],
    ["remote_guide", "remote_guidance"],
    ["reship_part", "part_dispatch"],
    ["recall_and_reship", "logistics_recall"],
    ["onsite_service", "onsite_network"],
    ["repair", "repair_network"],
    ["loaner", "loaner_network"],
    ["replace", "replacement_channel"],
    ["return", "return_channel"],
    ["price_protect", "compensation_channel"],
  ])("maps %s execution to the %s tool", (action, tool) => {
    const option = { ...BOUNDED, autonomousSpendCap: 200 };

    expect(canExecute(action, 50, option, { enabledTools: [tool], actionCaps: { [action]: 100 } })).toBe(
      true,
    );
    expect(canExecute(action, 50, option, { enabledTools: [], actionCaps: { [action]: 100 } })).toBe(
      false,
    );
  });

  it("starts trial delegation with only the approved tools and action caps", () => {
    expect(INITIAL_TRIAL_AUTHORITY).toEqual({
      enabledTools: [
        "evidence_lookup",
        "remote_guidance",
        "part_dispatch",
        "logistics_recall",
        "compensation_channel",
      ],
      actionCaps: {
        verify: 100,
        remote_guide: 20,
        reship_part: 100,
        recall_and_reship: 160,
        price_protect: 100,
        isolate: 0,
      },
    });
  });
});
