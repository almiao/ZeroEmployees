import { caseSpecById } from "./cases";
import type { CaseSpec } from "./types";

/** 固定案例 ID 与旧运行时 ID 的临时过渡映射；case 数据本身不保存旧 ID。 */
const RUNTIME_TO_CASE_ID: Readonly<Record<string, string>> = {
  t01: "C01",
  t05: "C02",
  t06: "C03",
  f11: "C04",
  f01: "C05",
  f13: "C06",
  t07: "C07",
  f08: "C08",
  f10: "C09",
  f05: "C10",
  t08: "C11",
  t03: "C12",
  f09: "C12",
};

export function caseSpecForRuntimeId(runtimeId: string): CaseSpec | undefined {
  const caseId = RUNTIME_TO_CASE_ID[runtimeId];
  return caseId ? caseSpecById(caseId) : undefined;
}

export function runtimeIdForCaseSpecId(caseId: string): string | undefined {
  const normalized = caseId.toUpperCase();
  return Object.entries(RUNTIME_TO_CASE_ID).find(([, fixedId]) => fixedId === normalized)?.[0];
}
