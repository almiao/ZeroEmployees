import { SERVICE_MANUAL } from "../shared/aftersales/manual";
import { CASE_SPECS } from "../shared/caseSpec/cases";
import type { AftersalesAction, CaseSpec, Lesson } from "../shared/caseSpec/types";
import type { PlaybookPage, ShiftTicketProfile } from "./types";

export const SHIFT_START_LABEL = "09:00";
export const SHIFT_END_MINUTE = 90;

export const ACTION_LABELS: Readonly<Record<AftersalesAction, string>> = {
  remote_guide: "远程指导",
  verify: "继续核验",
  reship_part: "补发配件",
  recall_and_reship: "召回并重发",
  onsite_service: "上门服务",
  repair: "安排维修",
  loaner: "提供备用机",
  replace: "整机换新",
  return: "办理退货",
  price_protect: "价格补偿",
  isolate: "隔离风险",
  escalate: "上报甲方",
};

const ARRIVAL_MINUTES = [0, 3, 7, 12, 18, 24, 30, 36, 42, 48, 55, 62, 70, 78] as const;
const MANUAL_CLAUSES: Readonly<Record<string, string>> = {
  C01: "3.1", C02: "3.10", C03: "3.10", C04: "3.6", C05: "3.1",
  C06: "1.4", C07: "3.8", C08: "3.8", C09: "2.6", C10: "2.6",
  C11: "1.4", C12: "2.2", C13: "3.1", C14: "2.2",
};

export function profileForCaseSpec(caseSpec: CaseSpec, index = 0): ShiftTicketProfile {
  const arrivesAt = ARRIVAL_MINUTES[index] ?? Math.min(index * 6, SHIFT_END_MINUTE - 5);
  return {
    caseId: caseSpec.id,
    arrivesAt,
    dueAt: Math.min(SHIFT_END_MINUTE, arrivesAt + (caseSpec.meta.difficulty >= 4 ? 30 : 24)),
    ownerMinutes: 6 + caseSpec.meta.difficulty,
    eulerMinutes: 3,
    manualClauseId: MANUAL_CLAUSES[caseSpec.id] ?? "1.1",
    recommendedCheck: caseSpec.evidence[0]?.content ?? caseSpec.card.publicSummary,
  };
}

const FIRST_DAY_CASE_IDS = ["C05", "C06", "C13", "C14"] as const;

function requiredCaseSpec(caseId: string): CaseSpec {
  const caseSpec = CASE_SPECS.find(({ id }) => id === caseId);
  if (!caseSpec) throw new Error(`missing first-day case ${caseId}`);
  return caseSpec;
}

export const SHIFT_CASES: readonly CaseSpec[] = FIRST_DAY_CASE_IDS.map(requiredCaseSpec);
export const SHIFT_PROFILES: readonly ShiftTicketProfile[] = SHIFT_CASES.map(profileForCaseSpec);

export function manualClause(clauseId: string) {
  for (const chapter of SERVICE_MANUAL.chapters) {
    const clause = chapter.clauses.find((item) => item.id === clauseId);
    if (clause) return clause;
  }
  return null;
}

export function formatShiftTime(minute: number): string {
  const total = 9 * 60 + minute;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function makePlaybookPage(caseId: string, lesson: Lesson): PlaybookPage | null {
  if (!lesson.action || !lesson.problemKind || !lesson.manualClauseId) return null;
  return {
    id: `page-${lesson.id}`,
    sourceCaseId: caseId,
    title: lesson.title ?? lesson.sentence,
    sentence: lesson.sentence,
    problemKind: lesson.problemKind,
    action: lesson.action,
    requiredEvidence: lesson.requiredEvidence ?? lesson.appliesWhen,
    manualClauseId: lesson.manualClauseId,
    autonomousSpendCap: lesson.autonomousCap,
  };
}
