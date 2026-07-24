import { describe, expect, it } from "vitest";
import {
  applyHengjianJudgment,
  arrivedTickets,
  closeShiftForSettlement,
  createShift,
  createInitialShift,
  ownerFreezeDecision,
  runEulerCycle,
  teachFromCase,
} from "./engine";
import { C01 } from "../shared/caseSpec/cases/C01";

function createC01Shift() {
  return createShift([C01], [{
    caseId: "C01",
    arrivesAt: 0,
    dueAt: 30,
    ownerMinutes: 9,
    eulerMinutes: 3,
    manualClauseId: "3.1",
    recommendedCheck: "核对开箱材料",
  }]);
}

describe("CaseSpec-native shift engine", () => {
  it("uses canonical C ids and keeps future complaints internal until arrival", () => {
    const initial = createInitialShift();
    expect(arrivedTickets(initial).map((ticket) => ticket.caseSpec.id)).toEqual(["C05"]);
    expect(initial.tickets[0]).not.toHaveProperty("scenario");

    const advanced = runEulerCycle(initial);
    expect(arrivedTickets(advanced).map((ticket) => ticket.caseSpec.id)).toEqual(["C05", "C06"]);
  });

  it("advances one Euler cycle and hands unknown work to the owner", () => {
    const state = runEulerCycle(createInitialShift());
    expect(state.currentMinute).toBe(3);
    expect(state.tickets.find((ticket) => ticket.caseSpec.id === "C05")?.status).toBe("owner_attention");
    expect(state.tickets.find((ticket) => ticket.caseSpec.id === "C06")?.status).toBe("owner_attention");
  });

  it("freezes the decision without manufacturing a scenario outcome", () => {
    let state = runEulerCycle(createC01Shift());
    state = ownerFreezeDecision(state, "C01", "reship_part", {
      conversation: [{ speaker: "customer", text: "盒里没有充电头和线。" }],
      openedEvidenceIds: ["C01-E01", "C01-E03", "C01-E05"],
      citedClauseIds: ["3.1"],
    });
    const ticket = state.tickets.find((item) => item.caseSpec.id === "C01");

    expect(ticket).toMatchObject({
      status: "decision_frozen",
      settlement: null,
      frozenDecision: {
        action: "reship_part",
        handledBy: "owner",
        citedClauseIds: ["3.1"],
      },
    });
  });

  it("rejects operations outside the CaseSpec whitelist", () => {
    const state = runEulerCycle(createC01Shift());
    expect(() => ownerFreezeDecision(state, "C01", "repair")).toThrow("C01 不允许冻结业务动作");
  });

  it("records a matching owner lesson after settlement without using shift time", () => {
    let state = ownerFreezeDecision(runEulerCycle(createC01Shift()), "C01", "reship_part");
    state = closeShiftForSettlement(state);
    const outcome = C01.settlement.outcomes[0];
    state = applyHengjianJudgment(state, "C01", {
      outcomeId: outcome.id,
      redLineHit: null,
      citedEvidenceIds: outcome.auditBasis,
      auditNote: "结算完成。",
      source: "deepseek",
      model: "deepseek-test",
    });
    const minute = state.currentMinute;
    const ownerMinutes = state.ownerMinutesSpent;

    const taught = teachFromCase(state, "C01");

    expect(taught.playbook).toHaveLength(1);
    expect(taught.playbook[0]).toMatchObject({ sourceCaseId: "C01", action: "reship_part" });
    expect(taught.currentMinute).toBe(minute);
    expect(taught.ownerMinutesSpent).toBe(ownerMinutes);
    expect(teachFromCase(taught, "C01")).toBe(taught);
  });

  it("does not allow free work after the shift has ended", () => {
    const ended = { ...createInitialShift(), currentMinute: 90 };
    expect(runEulerCycle(ended)).toBe(ended);
    expect(ownerFreezeDecision(ended, "C01", "reship_part")).toBe(ended);
    expect(teachFromCase(ended, "C01")).toBe(ended);
  });

  it("does not teach an ended case before Hengjian settlement", () => {
    let state = ownerFreezeDecision(runEulerCycle(createC01Shift()), "C01", "reship_part");
    state = closeShiftForSettlement(state);

    expect(teachFromCase(state, "C01")).toBe(state);
  });

  it("closes a fully frozen shift and applies one validated Hengjian outcome", () => {
    let state = createC01Shift();
    state = ownerFreezeDecision(state, "C01", "reship_part");
    state = closeShiftForSettlement(state);
    expect(state.currentMinute).toBe(state.endMinute);

    const outcome = C01.settlement.outcomes[0];
    state = applyHengjianJudgment(state, "C01", {
      outcomeId: outcome.id,
      redLineHit: null,
      citedEvidenceIds: outcome.auditBasis,
      auditNote: "补发动作与完整证据满足该结果路径。",
      source: "deepseek",
      model: "deepseek-test",
    });
    expect(state.tickets[0]).toMatchObject({
      status: "completed",
      settlement: {
        outcomeId: outcome.id,
        grade: outcome.grade,
        judgeModel: "deepseek-test",
      },
    });
  });
});
