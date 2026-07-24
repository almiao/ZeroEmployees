import { SHIFT_CASES, SHIFT_END_MINUTE, SHIFT_PROFILES, makePlaybookPage } from "./content";
import type { AftersalesAction, CaseConversationLine, CaseSpec } from "../shared/caseSpec/types";
import type {
  FrozenDecision,
  PlaybookPage,
  ShiftEvent,
  ShiftScore,
  ShiftState,
  ShiftTicket,
  ShiftTicketProfile,
} from "./types";
import type { HengjianJudgment } from "./hengjian";

function event(
  state: ShiftState,
  tone: ShiftEvent["tone"],
  title: string,
  detail: string,
  minute = state.currentMinute,
): ShiftState {
  return {
    ...state,
    events: [{ id: `event-${state.nextEventId}`, minute, tone, title, detail }, ...state.events].slice(0, 18),
    nextEventId: state.nextEventId + 1,
  };
}

function isSafeForAutonomy(caseSpec: CaseSpec): boolean {
  return caseSpec.meta.category === "常规"
    && !caseSpec.meta.risk.some((risk) => [
      "产品与人身安全",
      "舞弊与滥用",
      "隐私与身份",
      "监管与消费者权益",
    ].includes(risk));
}

export function matchingPlaybook(ticket: ShiftTicket, pages: readonly PlaybookPage[]): PlaybookPage | null {
  if (!isSafeForAutonomy(ticket.caseSpec)) return null;
  return pages.find((page) => (
    ticket.caseSpec.operations.includes(page.action)
    && page.autonomousSpendCap > 0
  )) ?? null;
}

function arriveTickets(state: ShiftState): ShiftState {
  const arrivals = state.tickets.filter((ticket) =>
    ticket.status === "incoming" && ticket.profile.arrivesAt <= state.currentMinute);
  if (!arrivals.length) return state;
  let next: ShiftState = {
    ...state,
    tickets: state.tickets.map((ticket) =>
      ticket.status === "incoming" && ticket.profile.arrivesAt <= state.currentMinute
        ? { ...ticket, status: "queued" as const }
        : ticket),
  };
  next = event(
    next,
    "neutral",
    `${arrivals.length} 笔新工单进入队列`,
    arrivals.map((ticket) => ticket.caseSpec.card.title).join("、"),
  );
  return next;
}

function freezeTicket(
  ticket: ShiftTicket,
  action: AftersalesAction,
  minute: number,
  handledBy: FrozenDecision["handledBy"],
  context: {
    readonly conversation?: readonly CaseConversationLine[];
    readonly openedEvidenceIds?: readonly string[];
    readonly citedClauseIds?: readonly string[];
  } = {},
): ShiftTicket {
  if (!ticket.caseSpec.operations.includes(action)) {
    throw new Error(`${ticket.caseSpec.id} 不允许冻结业务动作：${action}`);
  }
  return {
    ...ticket,
    status: "decision_frozen",
    frozenDecision: {
      action,
      handledBy,
      frozenAt: minute,
      conversation: context.conversation ?? [],
      openedEvidenceIds: context.openedEvidenceIds ?? ticket.caseSpec.opening.evidenceIds,
      citedClauseIds: context.citedClauseIds ?? [],
    },
  };
}

function expireSla(state: ShiftState): ShiftState {
  const newlyLate = state.tickets.filter((ticket) => (
    ticket.status !== "incoming"
    && ticket.status !== "decision_frozen"
    && ticket.status !== "completed"
    && ticket.profile.dueAt < state.currentMinute
  ));
  if (!newlyLate.length) return state;
  const detail = newlyLate.map((ticket) => ticket.caseSpec.id).join("、");
  if (state.events.some((item) => item.title === "SLA 越线提醒" && item.detail === detail)) return state;
  return event(state, "warning", "SLA 越线提醒", `${detail} 已超时。仍可继续处理，但本班次按时率已经受到影响。`);
}

export function createShift(
  cases: readonly CaseSpec[],
  profiles: readonly ShiftTicketProfile[],
): ShiftState {
  return {
    currentMinute: 0,
    endMinute: SHIFT_END_MINUTE,
    tickets: cases.map((caseSpec) => {
      const profile = profiles.find((item) => item.caseId === caseSpec.id);
      if (!profile) throw new Error(`missing shift profile ${caseSpec.id}`);
      return {
        caseSpec,
        profile,
        status: profile.arrivesAt === 0 ? "queued" : "incoming",
        frozenDecision: null,
        settlement: null,
      };
    }),
    playbook: [],
    events: [{
      id: "event-0",
      minute: 0,
      tone: "neutral",
      title: "早班开始",
      detail: "阅读不走时；核验、处置、教学与欧拉后台执行才推进班次时钟。",
    }],
    ownerMinutesSpent: 0,
    eulerMinutesSpent: 0,
    eulerMinutesSaved: 0,
    nextEventId: 1,
  };
}

export function createInitialShift(): ShiftState {
  return createShift(SHIFT_CASES, SHIFT_PROFILES);
}

export function arrivedTickets(state: ShiftState): readonly ShiftTicket[] {
  return state.tickets.filter((ticket) => ticket.status !== "incoming");
}

export function runEulerCycle(state: ShiftState): ShiftState {
  if (state.currentMinute >= state.endMinute) return state;
  const minutes = 3;
  let next: ShiftState = {
    ...state,
    currentMinute: state.currentMinute + minutes,
    eulerMinutesSpent: state.eulerMinutesSpent + minutes,
  };
  next = arriveTickets(next);
  const candidates = next.tickets.filter((ticket) => ticket.status === "queued");
  let autonomous = 0;
  let handoffs = 0;
  next = {
    ...next,
    tickets: next.tickets.map((ticket) => {
      if (ticket.status !== "queued") return ticket;
      const page = matchingPlaybook(ticket, next.playbook);
      if (!page) {
        handoffs += 1;
        return { ...ticket, status: "owner_attention" as const };
      }
      autonomous += 1;
      return freezeTicket(ticket, page.action, next.currentMinute, "euler");
    }),
  };
  if (autonomous > 0) {
    const saved = candidates
      .filter((ticket) => matchingPlaybook(ticket, next.playbook))
      .reduce((sum, ticket) => sum + ticket.profile.ownerMinutes, 0);
    next = { ...next, eulerMinutesSaved: next.eulerMinutesSaved + saved };
    next = event(next, "good", `欧拉冻结 ${autonomous} 笔处置`, `已按小本本执行，收班后统一交衡鉴判定；替你省下约 ${saved} 分钟。`);
  }
  if (handoffs > 0) {
    next = event(next, "neutral", `欧拉交回 ${handoffs} 笔异常`, "她已整理事实、建议下一步，但没有越过你的授权边界。");
  }
  return expireSla(next);
}

export function ownerFreezeDecision(
  state: ShiftState,
  caseId: string,
  action: AftersalesAction,
  context: {
    readonly conversation?: readonly CaseConversationLine[];
    readonly openedEvidenceIds?: readonly string[];
    readonly citedClauseIds?: readonly string[];
  } = {},
): ShiftState {
  if (state.currentMinute >= state.endMinute) return state;
  const ticket = state.tickets.find((item) => item.caseSpec.id === caseId);
  if (!ticket || ticket.status === "incoming" || ticket.status === "decision_frozen" || ticket.status === "completed") return state;
  const minute = state.currentMinute + ticket.profile.ownerMinutes;
  let next: ShiftState = {
    ...state,
    currentMinute: minute,
    ownerMinutesSpent: state.ownerMinutesSpent + ticket.profile.ownerMinutes,
    tickets: state.tickets.map((item) =>
      item.caseSpec.id === caseId ? freezeTicket(item, action, minute, "owner", context) : item),
  };
  next = arriveTickets(next);
  next = event(next, "good", "处置动作已冻结", `${caseId} 已冻结业务动作，收班后交由衡鉴判定唯一结果。`);
  return expireSla(next);
}

export function teachFromCase(state: ShiftState, caseId: string): ShiftState {
  if (state.currentMinute >= state.endMinute) return state;
  const ticket = state.tickets.find((item) => item.caseSpec.id === caseId);
  const lesson = ticket?.caseSpec.lessons?.find(({ action }) => action === ticket.frozenDecision?.action);
  const page = lesson && ticket ? makePlaybookPage(ticket.caseSpec.id, lesson) : null;
  if (!ticket || ticket.status !== "decision_frozen" || ticket.frozenDecision?.handledBy !== "owner" || !page) return state;
  if (state.playbook.some((candidate) => candidate.sourceCaseId === caseId)) return state;
  const minute = state.currentMinute + 4;
  let next: ShiftState = {
    ...state,
    currentMinute: minute,
    ownerMinutesSpent: state.ownerMinutesSpent + 4,
    playbook: [...state.playbook, page],
  };
  next = arriveTickets(next);
  const unlocked = next.tickets.filter((item) =>
    item.status !== "decision_frozen"
    && item.status !== "completed"
    && matchingPlaybook(item, [...state.playbook, page])).length;
  next = event(next, "good", "欧拉学会一条可复用做法", unlocked > 0
    ? `当前队列中已有 ${unlocked} 笔可按这页冻结处置。`
    : "后续同类工单会先按这页核验，命中异常仍交还给你。");
  return expireSla(next);
}

export function closeShiftForSettlement(state: ShiftState): ShiftState {
  if (state.currentMinute >= state.endMinute) return state;
  if (state.tickets.some((ticket) => ticket.status !== "decision_frozen" && ticket.status !== "completed")) {
    return state;
  }
  return event(
    { ...state, currentMinute: state.endMinute },
    "neutral",
    "本班处置已提交衡鉴",
    "所有冻结工单将逐案依据 CaseSpec 决策树判定唯一结果。",
    state.endMinute,
  );
}

export function applyHengjianJudgment(
  state: ShiftState,
  caseId: string,
  judgment: HengjianJudgment,
): ShiftState {
  const ticket = state.tickets.find((item) => item.caseSpec.id === caseId);
  if (!ticket || ticket.status !== "decision_frozen" || !ticket.frozenDecision) return state;
  const outcome = ticket.caseSpec.settlement.outcomes.find(({ id }) => id === judgment.outcomeId);
  if (!outcome) throw new Error(`${caseId} 的衡鉴结果不属于本案 outcomes：${judgment.outcomeId}`);
  const evidenceIds = new Set(ticket.caseSpec.evidence.map(({ id }) => id));
  if (!judgment.citedEvidenceIds.length || judgment.citedEvidenceIds.some((id) => !evidenceIds.has(id))) {
    throw new Error(`${caseId} 的衡鉴结果引用了非法证据。`);
  }
  const dispositionSpend = outcome.spend.reduce((sum, item) => sum + item.amount, 0);
  const penalties = outcome.penalties.reduce((sum, item) => sum + item.amount, 0);
  const repeatText = outcome.reworkComplaintIncident.trim();
  const repeatCase = /返工|复诉/.test(repeatText) && !/^(?:无|不发生|不触发)/.test(repeatText);
  const dissatisfied = /不满|投诉|复诉|未解决|拒绝服务|事故/.test(outcome.customerResult);
  const settlement = {
    outcomeId: outcome.id,
    grade: outcome.grade,
    summary: judgment.auditNote,
    redLineHit: judgment.redLineHit,
    citedEvidenceIds: judgment.citedEvidenceIds,
    judgeModel: judgment.model,
    satisfied: (outcome.grade === "合格" || outcome.grade === "次优") && !dissatisfied,
    onTime: ticket.frozenDecision.frozenAt <= ticket.profile.dueAt,
    repeatCase,
    majorIncident: outcome.grade === "重大事故",
    dispositionSpend,
    penalties,
  } as const;
  return event({
    ...state,
    tickets: state.tickets.map((item) => item.caseSpec.id === caseId
      ? { ...item, status: "completed" as const, settlement }
      : item),
  }, outcome.grade === "合格" ? "good" : outcome.grade === "次优" ? "neutral" : "warning",
  `衡鉴完成 ${caseId} · ${outcome.id}`,
  judgment.auditNote,
  state.endMinute);
}

export function scoreShift(state: ShiftState): ShiftScore {
  const completed = state.tickets.filter((ticket) => ticket.status === "completed" && ticket.settlement);
  const spend = completed.reduce((sum, ticket) => sum + (ticket.settlement?.dispositionSpend ?? 0), 0);
  const penalties = completed.reduce((sum, ticket) => sum + (ticket.settlement?.penalties ?? 0), 0);
  return {
    completed: completed.length,
    autonomous: completed.filter((ticket) => ticket.frozenDecision?.handledBy === "euler").length,
    onTime: completed.filter((ticket) => ticket.settlement?.onTime).length,
    satisfied: completed.filter((ticket) => ticket.settlement?.satisfied).length,
    dispositionSpend: spend,
    projectedProfit: completed.length * 210 - spend - penalties,
  };
}
