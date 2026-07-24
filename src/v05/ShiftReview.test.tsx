// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { C01 } from "../shared/caseSpec/cases/C01";
import { DailySettlementView, PostShiftAnalysisView, PostShiftTeachingView } from "./ShiftReview";
import type { AnalysisItem, DailySettlement } from "./shiftReport";
import type { PlaybookPage, ShiftTicket } from "./types";

afterEach(cleanup);

const report: DailySettlement = {
  arrivals: 8,
  completed: 5,
  frozen: 0,
  backlog: 3,
  onTime: 4,
  overdue: 2,
  onTimeRate: 80,
  satisfied: 4,
  repeatCases: 1,
  incidents: 1,
  ownerMinutes: 23,
  humanTouchRate: 38,
  autonomous: 2,
  ownerTakeovers: 3,
  eulerMinutesSaved: 14,
  serviceFees: 1050,
  dispositionSpend: 225,
  penalties: 120,
  deliveryProfit: 705,
};

function completedTeachingTicket(id: string, title: string): ShiftTicket {
  return {
    caseSpec: { ...C01, id, card: { ...C01.card, title } },
    profile: {
      caseId: id,
      arrivesAt: 0,
      dueAt: 30,
      ownerMinutes: 9,
      eulerMinutes: 3,
      manualClauseId: "3.1",
      recommendedCheck: "核对开箱材料",
    },
    status: "completed",
    frozenDecision: {
      action: "reship_part",
      handledBy: "owner",
      frozenAt: 12,
      conversation: [],
      openedEvidenceIds: [],
      citedClauseIds: [],
    },
    settlement: {
      outcomeId: `${id}-O1`,
      grade: "合格",
      summary: "处置与证据匹配。",
      redLineHit: null,
      citedEvidenceIds: [],
      judgeModel: "deepseek-test",
      satisfied: true,
      onTime: true,
      repeatCase: false,
      majorIncident: false,
      dispositionSpend: 0,
      penalties: 0,
    },
  };
}

describe("V0.5 shift review", () => {
  it("renders every approved daily settlement metric", () => {
    render(<DailySettlementView report={report} onContinue={() => undefined} />);

    for (const label of [
      "来单数", "已完成", "待衡鉴", "积压", "按时数", "超时数", "按时率",
      "客户满意", "返工", "事故", "老板主动处理", "人工触达率",
      "欧拉自主处理", "人工接管", "节省工时", "服务费", "处置成本",
      "罚款", "最终交付利润",
    ]) expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByRole("button", { name: "进入班后教学" })).toBeTruthy();
  });

  it("offers every eligible case for teaching and allows skipping the remainder", () => {
    const tickets = [
      completedTeachingTicket("C01", "标准套装缺件"),
      completedTeachingTicket("C15", "另一笔标准套装缺件"),
    ];
    const onTeach = vi.fn();
    const onContinue = vi.fn();

    render(
      <PostShiftTeachingView
        tickets={tickets}
        playbook={[]}
        onTeach={onTeach}
        onContinue={onContinue}
      />,
    );

    expect(screen.getByRole("heading", { name: "班后教学" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "教会欧拉" })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: "教会欧拉" })[1]);
    expect(onTeach).toHaveBeenCalledWith("C15");
    fireEvent.click(screen.getByRole("button", { name: "跳过教学，进入后置分析" }));
    expect(onContinue).toHaveBeenCalledOnce();
  });

  it("marks recorded lessons and completes teaching when every case is recorded", () => {
    const ticket = completedTeachingTicket("C01", "标准套装缺件");
    const page: PlaybookPage = {
      id: "page-C01-L1",
      sourceCaseId: "C01",
      title: "确认缺少可单独补发的配件",
      sentence: "确认缺件后补发原装套装。",
      problemKind: "delivery",
      action: "reship_part",
      requiredEvidence: [],
      manualClauseId: "3.1",
      autonomousSpendCap: 60,
    };

    render(
      <PostShiftTeachingView
        tickets={[ticket]}
        playbook={[page]}
        onTeach={() => undefined}
        onContinue={() => undefined}
      />,
    );

    expect(screen.getByText("已写入小本本")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "教会欧拉" })).toBeNull();
    expect(screen.getByRole("button", { name: "完成教学，进入后置分析" })).toBeTruthy();
  });

  it("shows a concrete source for every post-shift finding", () => {
    const items: readonly AnalysisItem[] = [{
      id: "t02-incident",
      caseId: "t02",
      title: "容量错发产生重大事故",
      detail: "错误处置造成返工。",
      recommendation: "冻结相关自动化 scope。",
    }];
    render(<PostShiftAnalysisView items={items} onStartNextShift={() => undefined} />);

    expect(screen.getByText("来源工单 T02")).toBeTruthy();
    expect(screen.getByText("冻结相关自动化 scope。")).toBeTruthy();
    expect(screen.getByRole("button", { name: "确认调整并开始下一班" })).toBeTruthy();
  });
});
