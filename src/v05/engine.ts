import { SHIFT_CASES, SHIFT_END_MINUTE, SHIFT_PROFILES, makePlaybookPage } from "./content";
import type { AftersalesAction, CaseRoute } from "../shared/aftersales/types";
import { resolveOrderRoute } from "../shared/aftersales/orderOperations";
import type { PlaybookPage, ShiftEvent, ShiftScore, ShiftState, ShiftTicket } from "./types";
import type { AftersalesCaseDefinition } from "../shared/aftersales/types";
import type { ShiftTicketProfile } from "./types";

function event(state: ShiftState, tone: ShiftEvent["tone"], title: string, detail: string, minute = state.currentMinute): ShiftState {
  return {
    ...state,
    events: [{ id: `event-${state.nextEventId}`, minute, tone, title, detail }, ...state.events].slice(0, 18),
    nextEventId: state.nextEventId + 1,
  };
}

function routeFor(ticket: ShiftTicket, action: AftersalesAction): CaseRoute | null {
  return ticket.scenario.routes.find((route) => route.action === action) ?? null;
}

function isSafeForAutonomy(ticket: ShiftTicket): boolean {
  return !ticket.scenario.flags.some((flag) => [
    "safety_risk", "history_conflict", "multiple_orders", "serial_mismatch", "evidence_conflict",
  ].includes(flag));
}

export function matchingPlaybook(ticket: ShiftTicket, pages: readonly PlaybookPage[]): PlaybookPage | null {
  if (!isSafeForAutonomy(ticket)) return null;
  return pages.find((page) => (
    ticket.scenario.problemKinds.includes(page.problemKind)
    && ticket.scenario.efficientAction === page.action
    && (routeFor(ticket, page.action)?.cost ?? Number.POSITIVE_INFINITY) <= page.autonomousSpendCap
  )) ?? null;
}

function arriveTickets(state: ShiftState): ShiftState {
  const arrivals = state.tickets.filter((ticket) => ticket.status === "incoming" && ticket.profile.arrivesAt <= state.currentMinute);
  if (arrivals.length === 0) return state;
  let next: ShiftState = {
    ...state,
    tickets: state.tickets.map((ticket) => ticket.status === "incoming" && ticket.profile.arrivesAt <= state.currentMinute
      ? { ...ticket, status: "queued" as const }
      : ticket),
  };
  next = event(next, "neutral", `${arrivals.length} 笔新工单进入队列`, arrivals.map((ticket) => ticket.scenario.title).join("、"));
  return next;
}

function settleTicket(ticket: ShiftTicket, route: CaseRoute, minute: number, handledBy: "owner" | "euler"): ShiftTicket {
  const onTime = route.onTime && minute <= ticket.profile.dueAt;
  return {
    ...ticket,
    status: "completed",
    completedAt: minute,
    chosenAction: route.action,
    handledBy,
    outcome: route.summary,
    satisfied: route.satisfied,
    onTime,
    repeatCase: route.repeatCase,
    majorIncident: route.majorIncident,
    dispositionSpend: route.cost,
  };
}

function expireSla(state: ShiftState): ShiftState {
  const newlyLate = state.tickets.filter((ticket) => (
    ticket.status !== "incoming" && ticket.status !== "completed" && ticket.profile.dueAt < state.currentMinute
  ));
  if (newlyLate.length === 0) return state;
  const detail = newlyLate.map((ticket) => ticket.scenario.id.toUpperCase()).join("、");
  if (state.events.some((item) => item.title === "SLA 越线提醒" && item.detail === detail)) return state;
  return event(state, "warning", "SLA 越线提醒", `${detail} 已超时。仍可继续处理，但本班次按时率已经受到影响。` );
}

export function createShift(
  cases: readonly AftersalesCaseDefinition[],
  profiles: readonly ShiftTicketProfile[],
): ShiftState {
  const state: ShiftState = {
    currentMinute: 0,
    endMinute: SHIFT_END_MINUTE,
    tickets: cases.map((scenario) => {
      const profile = profiles.find((item) => item.caseId === scenario.id);
      if (!profile) throw new Error(`missing shift profile ${scenario.id}`);
      return {
        scenario,
        profile,
        status: profile.arrivesAt === 0 ? "queued" : "incoming",
        completedAt: null,
        chosenAction: null,
        handledBy: null,
        outcome: null,
        satisfied: null,
        onTime: null,
        repeatCase: null,
        majorIncident: null,
        dispositionSpend: 0,
      };
    }),
    playbook: [],
    events: [{ id: "event-0", minute: 0, tone: "neutral", title: "早班开始", detail: "阅读不走时；核验、处置、教学与欧拉后台执行才推进班次时钟。" }],
    ownerMinutesSpent: 0,
    eulerMinutesSpent: 0,
    eulerMinutesSaved: 0,
    nextEventId: 1,
  };
  return state;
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
  let next: ShiftState = { ...state, currentMinute: state.currentMinute + minutes, eulerMinutesSpent: state.eulerMinutesSpent + minutes };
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
      const route = routeFor(ticket, page.action);
      if (!route) {
        handoffs += 1;
        return { ...ticket, status: "owner_attention" as const };
      }
      autonomous += 1;
      return settleTicket(ticket, route, next.currentMinute, "euler");
    }),
  };
  if (autonomous > 0) {
    const saved = candidates.filter((ticket) => matchingPlaybook(ticket, next.playbook)).reduce((sum, ticket) => sum + ticket.profile.ownerMinutes, 0);
    next = { ...next, eulerMinutesSaved: next.eulerMinutesSaved + saved };
    next = event(next, "good", `欧拉自主办结 ${autonomous} 笔`, `已按小本本和实时手册执行，替你省下约 ${saved} 分钟。`);
  }
  if (handoffs > 0) next = event(next, "neutral", `欧拉交回 ${handoffs} 笔异常`, "她已整理事实、建议下一步，但没有越过你的授权边界。" );
  return expireSla(next);
}

export function ownerResolve(state: ShiftState, caseId: string, action: AftersalesAction): ShiftState {
  if (state.currentMinute >= state.endMinute) return state;
  const ticket = state.tickets.find((item) => item.scenario.id === caseId);
  if (!ticket || ticket.status === "incoming" || ticket.status === "completed") return state;
  const route = resolveOrderRoute(ticket.scenario, action);
  const minute = state.currentMinute + ticket.profile.ownerMinutes;
  let next: ShiftState = {
    ...state,
    currentMinute: minute,
    ownerMinutesSpent: state.ownerMinutesSpent + ticket.profile.ownerMinutes,
    tickets: state.tickets.map((item) => item.scenario.id === caseId ? settleTicket(item, route, minute, "owner") : item),
  };
  next = arriveTickets(next);
  next = event(next, route.satisfied ? "good" : "warning", route.satisfied ? "处置生效" : "处置产生返工", route.summary);
  return expireSla(next);
}

export function teachFromCase(state: ShiftState, caseId: string): ShiftState {
  if (state.currentMinute >= state.endMinute) return state;
  const ticket = state.tickets.find((item) => item.scenario.id === caseId);
  const draft = ticket?.profile.teachablePage;
  if (!ticket || ticket.status !== "completed" || ticket.chosenAction !== ticket.scenario.efficientAction || !draft) return state;
  if (state.playbook.some((page) => page.sourceCaseId === caseId)) return state;
  const page = makePlaybookPage(caseId, draft);
  const minute = state.currentMinute + 4;
  let next: ShiftState = {
    ...state,
    currentMinute: minute,
    ownerMinutesSpent: state.ownerMinutesSpent + 4,
    playbook: [...state.playbook, page],
  };
  next = arriveTickets(next);
  const unlocked = next.tickets.filter((item) => item.status !== "completed" && matchingPlaybook(item, [...state.playbook, page])).length;
  next = event(next, "good", "欧拉学会一条可复用做法", unlocked > 0 ? `当前队列中已有 ${unlocked} 笔可按这页自主处理。` : "后续同类工单会先按这页核验，命中异常仍交还给你。" );
  return expireSla(next);
}

export function scoreShift(state: ShiftState): ShiftScore {
  const completed = state.tickets.filter((ticket) => ticket.status === "completed");
  const onTime = completed.filter((ticket) => ticket.onTime).length;
  const satisfied = completed.filter((ticket) => ticket.satisfied).length;
  const spend = completed.reduce((sum, ticket) => sum + ticket.dispositionSpend, 0);
  const penalties = completed.filter((ticket) => !ticket.onTime || !ticket.satisfied).length * 120;
  return {
    completed: completed.length,
    autonomous: completed.filter((ticket) => ticket.handledBy === "euler").length,
    onTime,
    satisfied,
    dispositionSpend: spend,
    projectedProfit: completed.length * 210 - spend - penalties,
  };
}
