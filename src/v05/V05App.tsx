import { useMemo, useRef, useState } from "react";
import {
  ArrowClockwise,
  BookOpenText,
  CheckCircle,
  Clock,
  Coins,
  Lightning,
  ShieldCheck,
} from "@phosphor-icons/react";
import { routeUnlocked, type VerificationState } from "../v04/verification";
import { verificationSpecForScenario } from "../v04/verificationContent";
import { requestCopilotSuggestion } from "./copilot";
import { ACTION_LABELS, formatShiftTime } from "./content";
import {
  arrivedTickets,
  createInitialShift,
  ownerResolve,
  runEulerCycle,
  teachFromCase,
} from "./engine";
import { applyFollowUp, copilotFactsFor, createOwnerWorkflow } from "./ownerWorkflow";
import { OwnerWorkbench } from "./OwnerWorkbench";
import { DailySettlementView, PostShiftAnalysisView } from "./ShiftReview";
import { buildDailySettlement, buildPostShiftAnalysis } from "./shiftReport";
import type { OwnerWorkflowState } from "./ownerWorkflow";
import type { AftersalesAction } from "../v04/types";

const STATUS_LABELS = {
  incoming: "",
  queued: "待欧拉分诊",
  owner_attention: "等你判断",
  completed: "已办结",
} as const;

function appendOwnerLine(state: OwnerWorkflowState, text: string): OwnerWorkflowState {
  const value = text.trim();
  if (!value) return state;
  return {
    ...state,
    conversation: [...state.conversation, { speaker: "owner", text: value }],
    sentReplies: [...state.sentReplies, value],
    suggestion: null,
  };
}

export function V05App() {
  const [shift, setShift] = useState(createInitialShift);
  const [selectedId, setSelectedId] = useState("t01");
  const [workflowByCase, setWorkflowByCase] = useState<Readonly<Record<string, OwnerWorkflowState>>>({});
  const [draftByCase, setDraftByCase] = useState<Readonly<Record<string, string>>>({});
  const [actionByCase, setActionByCase] = useState<Readonly<Record<string, AftersalesAction | null>>>({});
  const [aiLoadingId, setAiLoadingId] = useState<string | null>(null);
  const [reviewMode, setReviewMode] = useState<"settlement" | "analysis">("settlement");
  const abortRef = useRef<AbortController | null>(null);

  const visibleTickets = arrivedTickets(shift);
  const selected = visibleTickets.find((ticket) => ticket.scenario.id === selectedId) ?? visibleTickets[0] ?? null;
  const workflow = selected
    ? workflowByCase[selected.scenario.id] ?? createOwnerWorkflow(selected.scenario)
    : null;
  const selectedAction = selected ? actionByCase[selected.scenario.id] ?? null : null;
  const dailySettlement = useMemo(() => buildDailySettlement(shift), [shift]);
  const postShiftAnalysis = useMemo(() => buildPostShiftAnalysis(shift), [shift]);
  const pageRecorded = selected ? shift.playbook.some((page) => page.sourceCaseId === selected.scenario.id) : false;
  const canTeach = Boolean(selected && selected.status === "completed"
    && selected.chosenAction === selected.scenario.efficientAction
    && selected.profile.teachablePage
    && !pageRecorded
    && shift.currentMinute < shift.endMinute);
  const queued = visibleTickets.filter((ticket) => ticket.status === "queued").length;
  const openTickets = visibleTickets.filter((ticket) => ticket.status !== "completed");
  const nearestDue = [...openTickets].sort((left, right) => left.profile.dueAt - right.profile.dueAt)[0] ?? null;
  const overdueCount = openTickets.filter((ticket) => ticket.profile.dueAt < shift.currentMinute).length;
  const safetyRiskCount = openTickets.filter((ticket) => ticket.scenario.flags.includes("safety_risk")).length;

  function setWorkflow(caseId: string, updater: (current: OwnerWorkflowState) => OwnerWorkflowState) {
    setWorkflowByCase((current) => {
      const ticket = shift.tickets.find((item) => item.scenario.id === caseId);
      if (!ticket) return current;
      const previous = current[caseId] ?? createOwnerWorkflow(ticket.scenario);
      return { ...current, [caseId]: updater(previous) };
    });
  }

  function onVerificationChange(updater: (current: VerificationState) => VerificationState) {
    if (!selected || !workflow) return;
    setWorkflowByCase((current) => {
      const previous = current[selected.scenario.id] ?? workflow;
      const verification = updater(previous.verification);
      const newlyAsked = verification.askedFollowUpIds.find((id) => !previous.verification.askedFollowUpIds.includes(id));
      if (!newlyAsked) return { ...current, [selected.scenario.id]: { ...previous, verification } };
      const replied = applyFollowUp(
        previous,
        selected.scenario,
        newlyAsked,
        draftByCase[selected.scenario.id] ?? "",
      );
      return {
        ...current,
        [selected.scenario.id]: { ...replied, verification },
      };
    });
  }

  function submitReply(value: string) {
    if (!selected) return;
    setWorkflow(selected.scenario.id, (current) => appendOwnerLine(current, value));
    setDraftByCase((current) => ({ ...current, [selected.scenario.id]: "" }));
  }

  async function askEuler() {
    if (!selected || !workflow || selected.status === "completed") return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setAiLoadingId(selected.scenario.id);
    const suggestion = await requestCopilotSuggestion(
      selected.scenario,
      selected.profile,
      shift.playbook,
      copilotFactsFor(workflow, selected.scenario),
      controller.signal,
    );
    if (controller.signal.aborted) return;
    setWorkflow(selected.scenario.id, (current) => ({ ...current, suggestion }));
    setAiLoadingId(null);
  }

  function executeOperation() {
    if (!selected || !workflow || !selectedAction) return;
    const verificationSpec = verificationSpecForScenario(selected.scenario);
    if (!routeUnlocked(verificationSpec, workflow.verification, selectedAction)) return;
    const route = selected.scenario.routes.find(({ action }) => action === selectedAction);
    setShift((current) => ownerResolve(current, selected.scenario.id, selectedAction));
    setWorkflow(selected.scenario.id, (current) => route ? {
      ...current,
      conversation: [
        ...current.conversation,
        { speaker: "system", text: `已提交${ACTION_LABELS[selectedAction]}，等待作者化结果。` },
        ...route.outcomeTranscript,
      ],
      suggestion: null,
    } : current);
    setActionByCase((current) => ({ ...current, [selected.scenario.id]: null }));
  }

  function resetShift() {
    abortRef.current?.abort();
    setShift(createInitialShift());
    setSelectedId("t01");
    setWorkflowByCase({});
    setDraftByCase({});
    setActionByCase({});
    setAiLoadingId(null);
    setReviewMode("settlement");
  }

  if (shift.currentMinute >= shift.endMinute) {
    return reviewMode === "analysis"
      ? <PostShiftAnalysisView items={postShiftAnalysis} onStartNextShift={resetShift} />
      : <DailySettlementView report={dailySettlement} onContinue={() => setReviewMode("analysis")} />;
  }

  if (!selected || !workflow) return <main className="v05-shell">当前班次暂无已到达工单。</main>;

  return (
    <main className="v05-shell v04-shell">
      <header className="shift-header">
        <div className="brand-block">
          <div className="version-mark">ZERO EMPLOYEES · V0.5</div>
          <h1>澜川售后 · 早班控制台</h1>
          <p>你负责边界，欧拉负责吞吐。阅读不走时，只有承诺的工作会推进班次。</p>
        </div>
        <div className="clock-block" aria-label={`当前班次时间 ${formatShiftTime(shift.currentMinute)}`}>
          <Clock size={21} weight="bold" aria-hidden="true" />
          <div><span>班次时钟</span><strong>{formatShiftTime(shift.currentMinute)}</strong></div>
          <div className="clock-remaining">距 10:30 还有 {Math.max(0, shift.endMinute - shift.currentMinute)} 分钟</div>
        </div>
      </header>

      <div className="shift-progress" aria-hidden="true"><span style={{ width: `${Math.min(100, shift.currentMinute / shift.endMinute * 100)}%` }} /></div>
      <section className="operations-strip" aria-label="班中运营状态">
        <div><span>当前队列</span><strong>{openTickets.length} 笔</strong></div>
        <div><span>最近 SLA</span><strong>{nearestDue
          ? `${nearestDue.scenario.id.toUpperCase()} · ${nearestDue.profile.dueAt < shift.currentMinute ? "已超时" : `${nearestDue.profile.dueAt - shift.currentMinute} 分钟`}`
          : "无待办"}</strong></div>
        <div><span>老板状态</span><strong>可介入</strong></div>
        <div><span>欧拉后台</span><strong>{queued ? `${queued} 笔待处理` : "待命"}</strong></div>
        <div className={overdueCount || safetyRiskCount ? "has-risk" : ""}><span>当前风险</span><strong>{safetyRiskCount
          ? `${safetyRiskCount} 笔安全风险`
          : overdueCount ? `${overdueCount} 笔已超时` : "暂无告警"}</strong></div>
        <button className="primary-command" onClick={() => setShift((current) => runEulerCycle(current))} disabled={shift.currentMinute >= shift.endMinute}>
          <Lightning size={18} weight="fill" aria-hidden="true" />欧拉推进队列<span>+3 分钟</span>
        </button>
      </section>

      <div className="workspace-grid">
        <aside className="queue-panel panel" aria-label="工单队列">
          <div className="panel-heading"><div><span className="eyebrow">INBOX</span><h2>工单队列</h2></div><span className="count-chip">{visibleTickets.length}</span></div>
          <div className="ticket-list">
            {visibleTickets.map((ticket) => {
              const isSelected = ticket.scenario.id === selected.scenario.id;
              const overdue = ticket.status !== "completed" && ticket.profile.dueAt < shift.currentMinute;
              return (
                <button key={ticket.scenario.id} className={`ticket-row ${isSelected ? "is-selected" : ""} status-${ticket.status}`} onClick={() => setSelectedId(ticket.scenario.id)} aria-pressed={isSelected}>
                  <span className="ticket-time">SLA {formatShiftTime(ticket.profile.dueAt)}</span>
                  <strong>{ticket.scenario.title}</strong>
                  <span className="ticket-meta">{ticket.status === "completed" && ticket.handledBy === "euler" ? "欧拉办结" : STATUS_LABELS[ticket.status]}{overdue ? " · 已超时" : ""}</span>
                </button>
              );
            })}
          </div>
        </aside>

        <section className="case-panel panel" aria-label="当前工单">
          <div className="case-titlebar">
            <div><span className="eyebrow">CASE {selected.scenario.id.toUpperCase()}</span><h2>{selected.scenario.title}</h2><p>{selected.scenario.customer} · SLA {formatShiftTime(selected.profile.dueAt)}</p></div>
            <span className={`status-pill status-${selected.status}`}>{STATUS_LABELS[selected.status]}</span>
          </div>
          <OwnerWorkbench
            ticket={selected}
            workflow={workflow}
            aiLoading={aiLoadingId === selected.scenario.id}
            composerValue={draftByCase[selected.scenario.id] ?? ""}
            onComposerChange={(value) => setDraftByCase((current) => ({ ...current, [selected.scenario.id]: value }))}
            onSubmitReply={submitReply}
            onVerificationChange={onVerificationChange}
            onAskEuler={askEuler}
            onSelectAction={(action) => setActionByCase((current) => ({ ...current, [selected.scenario.id]: action }))}
            selectedAction={selectedAction}
            onExecuteOperation={executeOperation}
          />
          {selected.status === "completed" ? (
            <div className={`outcome-card ${selected.satisfied ? "outcome-good" : "outcome-bad"}`}>
              <CheckCircle size={24} weight="fill" aria-hidden="true" />
              <div><strong>{selected.handledBy === "euler" ? "欧拉自主办结" : "你的处置已经落地"}</strong><p>{selected.outcome}</p><span>{selected.onTime ? "按时" : "超时"} · 处置预算 ¥{selected.dispositionSpend}</span></div>
            </div>
          ) : null}
        </section>
      </div>

      <section className="lower-grid">
        <div className="playbook-panel panel">
          <div className="panel-heading"><div><span className="eyebrow">LONG-TERM BUILD</span><h2>欧拉的小本本</h2></div><span className="count-chip">{shift.playbook.length}</span></div>
          {shift.playbook.length ? <div className="playbook-list">{shift.playbook.map((page) => <article key={page.id}><span>{page.title}</span><p>{page.sentence}</p><small>来源 {page.sourceCaseId.toUpperCase()} · 手册 {page.manualClauseId} · 自主上限 ¥{page.autonomousSpendCap}</small></article>)}</div> : <div className="empty-playbook"><BookOpenText size={28} aria-hidden="true" /><p>亲自处理一笔代表性工单后，可把边界教给欧拉，改变后续队列。</p></div>}
          {canTeach ? <button className="teach-button" onClick={() => setShift((current) => teachFromCase(current, selected.scenario.id))}><ShieldCheck size={18} weight="fill" aria-hidden="true" />教会欧拉这类判断<span>+4 分钟</span></button> : null}
          {pageRecorded ? <div className="recorded-note"><CheckCircle size={18} weight="fill" aria-hidden="true" />已写入小本本，后续命中边界的工单可自治。</div> : null}
        </div>
        <div className="event-panel panel">
          <div className="panel-heading"><div><span className="eyebrow">LIVE FEEDBACK</span><h2>班次动态</h2></div><Coins size={23} weight="duotone" aria-hidden="true" /></div>
          <div className="event-list">{shift.events.map((item) => <div className={`event-row event-${item.tone}`} key={item.id}><time>{formatShiftTime(item.minute)}</time><div><strong>{item.title}</strong><p>{item.detail}</p></div></div>)}</div>
        </div>
      </section>

      <footer className="shift-footer"><p><strong>V0.5 原则：</strong>AI 只建议当前回合的回复和下一项核验，最终处置仍由核验记录与作者化世界结算。</p><button onClick={resetShift}><ArrowClockwise size={16} aria-hidden="true" />重新开始早班</button></footer>
    </main>
  );
}
