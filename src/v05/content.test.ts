import { describe, expect, it } from "vitest";
import { SHIFT_CASES, SHIFT_PROFILES } from "./content";
import { createInitialShift } from "./engine";

describe("first-day case pool", () => {
  it("contains only the four fraud and fraud-calibration cases", () => {
    const expectedCaseIds = ["C05", "C06", "C13", "C14"];

    expect(SHIFT_CASES.map(({ id }) => id)).toEqual(expectedCaseIds);
    expect(SHIFT_PROFILES.map(({ caseId }) => caseId)).toEqual(expectedCaseIds);
    expect(createInitialShift().tickets.map(({ caseSpec }) => caseSpec.id)).toEqual(expectedCaseIds);
  });
});
