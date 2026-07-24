// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DailySettlementView, PostShiftAnalysisView } from "./ShiftReview";
import type { AnalysisItem, DailySettlement } from "./shiftReport";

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

describe("V0.5 shift review", () => {
  it("renders every approved daily settlement metric", () => {
    render(<DailySettlementView report={report} onContinue={() => undefined} />);

    for (const label of [
      "来单数", "已完成", "待衡鉴", "积压", "按时数", "超时数", "按时率",
      "客户满意", "返工", "事故", "老板主动处理", "人工触达率",
      "欧拉自主处理", "人工接管", "节省工时", "服务费", "处置成本",
      "罚款", "最终交付利润",
    ]) expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByRole("button", { name: "进入后置分析" })).toBeTruthy();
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
