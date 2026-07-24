import { describe, expect, it } from "vitest";
import { createInitialShift } from "./engine";
import { buildDailySettlement, buildPostShiftAnalysis } from "./shiftReport";
import type { ShiftState } from "./types";

function endedFixture(): ShiftState {
  const initial = createInitialShift();
  return {
    ...initial,
    currentMinute: initial.endMinute,
    ownerMinutesSpent: 17,
    eulerMinutesSaved: 8,
    tickets: initial.tickets.map((ticket, index) => {
      if (index === 0) return {
        ...ticket,
        status: "completed" as const,
        frozenDecision: {
          action: "reship_part" as const,
          handledBy: "owner" as const,
          frozenAt: 12,
          conversation: [],
          openedEvidenceIds: ["C01-E01"],
          citedClauseIds: ["3.1"],
        },
        settlement: {
          outcomeId: "C01-O1",
          grade: "合格" as const,
          summary: "测试结算结果",
          redLineHit: null,
          citedEvidenceIds: ["C01-E01"],
          judgeModel: "deepseek-test",
          satisfied: true,
          onTime: true,
          repeatCase: false,
          majorIncident: false,
          dispositionSpend: 45,
          penalties: 0,
        },
      };
      if (index === 1) return {
        ...ticket,
        status: "decision_frozen" as const,
        frozenDecision: {
          action: "remote_guide" as const,
          handledBy: "euler" as const,
          frozenAt: 20,
          conversation: [],
          openedEvidenceIds: ["C02-E01"],
          citedClauseIds: [],
        },
      };
      return { ...ticket, status: "owner_attention" as const };
    }),
  };
}

describe("V0.5 shift reports", () => {
  it("separates frozen decisions from Hengjian-completed settlements", () => {
    const report = buildDailySettlement(endedFixture());
    expect(report).toMatchObject({
      arrivals: 14,
      completed: 1,
      frozen: 1,
      backlog: 12,
      onTime: 1,
      satisfied: 1,
      autonomous: 1,
      ownerTakeovers: 1,
      dispositionSpend: 45,
      penalties: 0,
    });
  });

  it("keeps every post-shift finding traceable to a C-numbered case", () => {
    const items = buildPostShiftAnalysis(endedFixture());
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => Boolean(item.caseId || item.eventId))).toBe(true);
    expect(items.some((item) => item.caseId === "C01" && item.title === "衡鉴 C01-O1 · 合格")).toBe(true);
    expect(items.some((item) => item.caseId === "C02" && item.title.includes("等待衡鉴"))).toBe(true);
  });
});
