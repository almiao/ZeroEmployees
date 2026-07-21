import type { ShiftState, ShiftTicket } from "./types";

export interface DailySettlement {
  readonly arrivals: number;
  readonly completed: number;
  readonly backlog: number;
  readonly onTime: number;
  readonly overdue: number;
  readonly onTimeRate: number;
  readonly satisfied: number;
  readonly repeatCases: number;
  readonly incidents: number;
  readonly ownerMinutes: number;
  readonly humanTouchRate: number;
  readonly autonomous: number;
  readonly ownerTakeovers: number;
  readonly eulerMinutesSaved: number;
  readonly serviceFees: number;
  readonly dispositionSpend: number;
  readonly penalties: number;
  readonly deliveryProfit: number;
}

export interface AnalysisItem {
  readonly id: string;
  readonly caseId?: string;
  readonly eventId?: string;
  readonly title: string;
  readonly detail: string;
  readonly recommendation: string;
}

function arrivedByClock(state: ShiftState): readonly ShiftTicket[] {
  return state.tickets.filter((ticket) => ticket.profile.arrivesAt <= state.currentMinute);
}

function percent(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : Math.round(numerator / denominator * 100);
}

export function buildDailySettlement(state: ShiftState): DailySettlement {
  const arrivals = arrivedByClock(state);
  const completed = arrivals.filter((ticket) => ticket.status === "completed");
  const onTime = completed.filter((ticket) => ticket.onTime).length;
  const satisfied = completed.filter((ticket) => ticket.satisfied).length;
  const ownerTakeovers = completed.filter((ticket) => ticket.handledBy === "owner").length;
  const autonomous = completed.filter((ticket) => ticket.handledBy === "euler").length;
  const dispositionSpend = completed.reduce((sum, ticket) => sum + ticket.dispositionSpend, 0);
  const penalties = completed.filter((ticket) => !ticket.onTime || !ticket.satisfied).length * 120;
  const serviceFees = completed.length * 210;

  return {
    arrivals: arrivals.length,
    completed: completed.length,
    backlog: arrivals.length - completed.length,
    onTime,
    overdue: arrivals.filter((ticket) => ticket.status === "completed"
      ? !ticket.onTime
      : ticket.profile.dueAt < state.currentMinute).length,
    onTimeRate: percent(onTime, completed.length),
    satisfied,
    repeatCases: completed.filter((ticket) => ticket.repeatCase).length,
    incidents: completed.filter((ticket) => ticket.majorIncident).length,
    ownerMinutes: state.ownerMinutesSpent,
    humanTouchRate: percent(ownerTakeovers, arrivals.length),
    autonomous,
    ownerTakeovers,
    eulerMinutesSaved: state.eulerMinutesSaved,
    serviceFees,
    dispositionSpend,
    penalties,
    deliveryProfit: serviceFees - dispositionSpend - penalties,
  };
}

export function buildPostShiftAnalysis(state: ShiftState): readonly AnalysisItem[] {
  const items: AnalysisItem[] = [];
  for (const ticket of arrivedByClock(state)) {
    const caseId = ticket.scenario.id;
    if (ticket.handledBy === "owner") {
      items.push({
        id: `${caseId}-owner-time`,
        caseId,
        title: `${ticket.scenario.title}占用了老板处理时间`,
        detail: `本单按标定占用约 ${ticket.profile.ownerMinutes} 分钟，并由老板完成处置。`,
        recommendation: ticket.chosenAction === ticket.scenario.efficientAction
          ? "保留 AI 辅助，继续积累可复用边界。"
          : "复查核验路径和订单操作，避免重复人工处置。",
      });
    }
    if (ticket.status !== "completed" && ticket.profile.dueAt < state.currentMinute) {
      items.push({
        id: `${caseId}-backlog-sla`,
        caseId,
        title: `${ticket.scenario.title}积压并越过 SLA`,
        detail: "本班结束时仍未完成首次判断或发起处置。",
        recommendation: "下一班优先处理，并检查队列排序与人工容量。",
      });
    } else if (ticket.status === "completed" && !ticket.onTime) {
      items.push({
        id: `${caseId}-late`,
        caseId,
        title: `${ticket.scenario.title}未按时完成`,
        detail: `本单在 ${ticket.completedAt ?? state.currentMinute} 分钟时完成，已经影响 SLA。`,
        recommendation: "复查调查回合与开始处理时点，减少无效等待。",
      });
    }
    if (ticket.majorIncident) {
      items.push({
        id: `${caseId}-incident`,
        caseId,
        title: `${ticket.scenario.title}产生重大事故`,
        detail: ticket.outcome ?? "本单触发了重大事故记录。",
        recommendation: "冻结相关自动化 scope，保持人工处理并复查权限边界。",
      });
    } else if (ticket.handledBy === "euler") {
      items.push({
        id: `${caseId}-autonomous`,
        caseId,
        title: `${ticket.scenario.title}由欧拉自主完成`,
        detail: ticket.outcome ?? "本单在现有经验与权限边界内完成。",
        recommendation: ticket.satisfied && ticket.onTime
          ? "维持有界自动并继续抽查。"
          : "降回 AI 辅助，补充异常边界后再扩大自动化。",
      });
    }
  }
  return items;
}
