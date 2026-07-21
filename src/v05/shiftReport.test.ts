import { describe, expect, it } from "vitest";
import { createInitialShift } from "./engine";
import { buildDailySettlement, buildPostShiftAnalysis } from "./shiftReport";
import type { ShiftState, ShiftTicket } from "./types";

function completedTicket(
  ticket: ShiftTicket,
  overrides: Partial<ShiftTicket>,
): ShiftTicket {
  return {
    ...ticket,
    status: "completed",
    completedAt: 20,
    chosenAction: ticket.scenario.efficientAction,
    handledBy: "owner",
    outcome: "测试结算结果",
    satisfied: true,
    onTime: true,
    dispositionSpend: 45,
    repeatCase: false,
    majorIncident: false,
    ...overrides,
  };
}

function endedFixture(): ShiftState {
  const initial = createInitialShift();
  return {
    ...initial,
    currentMinute: initial.endMinute,
    ownerMinutesSpent: 17,
    eulerMinutesSaved: 8,
    tickets: initial.tickets.map((ticket, index) => {
      if (index === 0) return completedTicket(ticket, {});
      if (index === 1) return completedTicket(ticket, {
        handledBy: "euler",
        onTime: false,
        satisfied: false,
        repeatCase: true,
        majorIncident: true,
        dispositionSpend: 100,
      });
      return { ...ticket, status: "owner_attention" };
    }),
  };
}

describe("V0.5 shift reports", () => {
  it("projects every daily settlement metric from deterministic shift state", () => {
    const report = buildDailySettlement(endedFixture());

    expect(report).toEqual({
      arrivals: 8,
      completed: 2,
      backlog: 6,
      onTime: 1,
      overdue: 7,
      onTimeRate: 50,
      satisfied: 1,
      repeatCases: 1,
      incidents: 1,
      ownerMinutes: 17,
      humanTouchRate: 13,
      autonomous: 1,
      ownerTakeovers: 1,
      eulerMinutesSaved: 8,
      serviceFees: 420,
      dispositionSpend: 145,
      penalties: 120,
      deliveryProfit: 155,
    });
  });

  it("keeps every post-shift finding traceable to a case or event", () => {
    const items = buildPostShiftAnalysis(endedFixture());

    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => Boolean(item.caseId || item.eventId))).toBe(true);
    expect(items.some((item) => item.caseId === "t02" && item.recommendation.includes("冻结"))).toBe(true);
  });
});
