import type { ShiftState, ShiftTicket } from "./types";

export interface DailySettlement {
  readonly arrivals: number;
  readonly completed: number;
  readonly frozen: number;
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
  const completed = arrivals.filter((ticket) => ticket.status === "completed" && ticket.settlement);
  const frozen = arrivals.filter((ticket) => ticket.status === "decision_frozen");
  const onTime = completed.filter((ticket) => ticket.settlement?.onTime).length;
  const satisfied = completed.filter((ticket) => ticket.settlement?.satisfied).length;
  const handled = [...completed, ...frozen];
  const ownerTakeovers = handled.filter((ticket) => ticket.frozenDecision?.handledBy === "owner").length;
  const autonomous = handled.filter((ticket) => ticket.frozenDecision?.handledBy === "euler").length;
  const dispositionSpend = completed.reduce((sum, ticket) => sum + (ticket.settlement?.dispositionSpend ?? 0), 0);
  const penalties = completed.reduce((sum, ticket) => sum + (ticket.settlement?.penalties ?? 0), 0);
  const serviceFees = completed.length * 210;

  return {
    arrivals: arrivals.length,
    completed: completed.length,
    frozen: frozen.length,
    backlog: arrivals.length - completed.length - frozen.length,
    onTime,
    overdue: arrivals.filter((ticket) => (
      ticket.status !== "decision_frozen"
      && ticket.status !== "completed"
      && ticket.profile.dueAt < state.currentMinute
    )).length,
    onTimeRate: percent(onTime, completed.length),
    satisfied,
    repeatCases: completed.filter((ticket) => ticket.settlement?.repeatCase).length,
    incidents: completed.filter((ticket) => ticket.settlement?.majorIncident).length,
    ownerMinutes: state.ownerMinutesSpent,
    humanTouchRate: percent(ownerTakeovers, handled.length),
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
    const caseId = ticket.caseSpec.id;
    const title = ticket.caseSpec.card.title;
    if (ticket.status === "decision_frozen" && ticket.frozenDecision) {
      items.push({
        id: `${caseId}-hengjian-pending`,
        caseId,
        title: `${title}已冻结，等待衡鉴`,
        detail: `已冻结“${ticket.frozenDecision.action}”，完整对话、证据快照与条款引用已保留。`,
        recommendation: "重新提交衡鉴，按本案 decisionTree 选择唯一 Outcome 后写入经营结算。",
      });
      continue;
    }
    if (ticket.status !== "completed" && ticket.profile.dueAt < state.currentMinute) {
      items.push({
        id: `${caseId}-backlog-sla`,
        caseId,
        title: `${title}积压并越过 SLA`,
        detail: "本班结束时仍未冻结处置动作。",
        recommendation: "下一班优先处理，并检查队列排序与人工容量。",
      });
      continue;
    }
    const settlement = ticket.settlement;
    if (!settlement) continue;
    const outcome = ticket.caseSpec.settlement.outcomes.find(({ id }) => id === settlement.outcomeId);
    items.push({
      id: `${caseId}-hengjian-${settlement.outcomeId}`,
      caseId,
      title: `衡鉴 ${settlement.outcomeId} · ${settlement.grade}`,
      detail: settlement.summary,
      recommendation: outcome?.dayEndAlert || "保留本次衡鉴摘要和证据引用，供下一班复核。",
    });
    if (!settlement.onTime) {
      items.push({
        id: `${caseId}-late`,
        caseId,
        title: `${title}未按时完成`,
        detail: settlement.summary,
        recommendation: "复查调查回合与开始处理时点，减少无效等待。",
      });
    }
    if (settlement.majorIncident) {
      items.push({
        id: `${caseId}-incident`,
        caseId,
        title: `${title}产生重大事故`,
        detail: settlement.summary,
        recommendation: "冻结相关自动化 scope，保持人工处理并复查权限边界。",
      });
    }
  }
  return items;
}
