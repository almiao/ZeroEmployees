import { describe, expect, it, vi } from "vitest";
import { C01 } from "../shared/caseSpec/cases/C01";
import { createShift, ownerFreezeDecision } from "./engine";
import { buildHengjianRequest, requestHengjianJudgment } from "./hengjian";

function frozenTicket() {
  let shift = createShift([C01], [{
    caseId: "C01",
    arrivesAt: 0,
    dueAt: 30,
    ownerMinutes: 9,
    eulerMinutes: 3,
    manualClauseId: "3.1",
    recommendedCheck: "核对开箱材料",
  }]);
  shift = ownerFreezeDecision(shift, "C01", "reship_part", {
    conversation: [
      { speaker: "customer", text: "盒内没有充电头和线。" },
      { speaker: "owner", text: "我会按现有开箱资料核对后处理。" },
    ],
    openedEvidenceIds: C01.evidence.map(({ id }) => id),
    citedClauseIds: ["3.1"],
  });
  return shift.tickets[0];
}

describe("Hengjian DeepSeek client", () => {
  it("sends the frozen action plus the full CaseSpec audit projection", () => {
    const request = buildHengjianRequest(frozenTicket());
    expect(request.case.id).toBe("C01");
    expect(request.case.truth).toBe(C01.truth);
    expect(request.case.evidence).toHaveLength(C01.evidence.length);
    expect(request.case.decisionTree).toBe(C01.settlement.decisionTree);
    expect(request.case.outcomes.map(({ id }) => id)).toEqual(C01.settlement.outcomes.map(({ id }) => id));
    expect(request.freeze).toMatchObject({ action: "reship_part", handledBy: "owner", frozenAt: 9 });
  });

  it("accepts only a unique outcome and evidence IDs from the submitted case", async () => {
    const ticket = frozenTicket();
    const outcome = ticket.caseSpec.settlement.outcomes[0];
    const fetcher = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const request = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({
        inputHash: request.inputHash,
        model: "deepseek-test",
        judgment: {
          outcomeId: outcome.id,
          redLineHit: null,
          citedEvidenceIds: outcome.auditBasis,
          auditNote: "冻结动作和引证资料命中唯一结果。",
        },
      }), { status: 200 });
    });
    const judgment = await requestHengjianJudgment(ticket, new AbortController().signal, fetcher as typeof fetch);
    expect(judgment).toMatchObject({ outcomeId: outcome.id, source: "deepseek", model: "deepseek-test" });
    expect(fetcher).toHaveBeenCalledWith("/api/v05/hengjian", expect.objectContaining({ method: "POST" }));
  });

  it("rejects an outcome outside the CaseSpec whitelist", async () => {
    const ticket = frozenTicket();
    const fetcher = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const request = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({
        inputHash: request.inputHash,
        model: "deepseek-test",
        judgment: {
          outcomeId: "C01-O99",
          redLineHit: null,
          citedEvidenceIds: ["C01-E01"],
          auditNote: "非法结果。",
        },
      }), { status: 200 });
    });
    await expect(requestHengjianJudgment(ticket, new AbortController().signal, fetcher as typeof fetch))
      .rejects.toMatchObject({ code: "invalid_model_output" });
  });
});
