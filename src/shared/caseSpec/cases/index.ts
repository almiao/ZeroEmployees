import { C01 } from "./C01";
import { MIGRATED_CASES } from "./migratedCases";
import type { CaseSpec } from "../types";

export const CASE_SPECS: readonly CaseSpec[] = [C01, ...MIGRATED_CASES];

export function caseSpecById(id: string): CaseSpec | undefined {
  return CASE_SPECS.find((caseSpec) => caseSpec.id.toLowerCase() === id.toLowerCase());
}
