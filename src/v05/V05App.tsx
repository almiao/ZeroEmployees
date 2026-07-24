import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowClockwise,
  BookOpenText,
  Brain,
  CheckCircle,
  Clock,
  Coins,
  Lightning,
  ShieldCheck,
} from "@phosphor-icons/react";
import type { VerificationState } from "../shared/aftersales/verification";
import { requestCopilotSuggestion } from "./copilot";
import { requestCustomerAiReply } from "./customerAi";
import { formatDeepSeekError } from "./deepseekErrors";
import { requestDeepSeekStatus, type DeepSeekStatus } from "./deepseekStatus";
import { ACTION_LABELS, formatShiftTime } from "./content";
import {
  applyHengjianJudgment,
  arrivedTickets,
  closeShiftForSettlement,
  createInitialShift,
  ownerFreezeDecision,
  runEulerCycle,
  teachFromCase,
} from "./engine";
import { requestHengjianJudgment } from "./hengjian";
import { copilotFactsFor, createOwnerWorkflow, customerAttachmentsForNextTurn } from "./ownerWorkflow";
import { OwnerWorkbench } from "./OwnerWorkbench";
import { DailySettlementView, PostShiftAnalysisView, PostShiftTeachingView } from "./ShiftReview";
import { buildDailySettlement, buildPostShiftAnalysis } from "./shiftReport";
import type { OwnerWorkflowState } from "./ownerWorkflow";
import type { ShiftState, ShiftTicket } from "./types";
import type { AftersalesAction } from "../shared/caseSpec/types";

const STATUS_LABELS = {
  incoming: "",
  queued: "待欧拉分诊",
  owner_attention: "等你判断",
  decision_frozen: "待衡鉴判定",
  completed: "已办结",
} as const;

function isClosed(ticket: ShiftTicket): boolean {
  return ticket.status === "decision_frozen" || ticket.status === "completed";
}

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

export function V05App({
  initialCaseId = "C01",
  versionLabel = "V0.5",
  createShiftState = createInitialShift,
}: {
  readonly initialCaseId?: string;
  readonly versionLabel?: string;
  readonly createShiftState?: () => ShiftState;
} = {}) {
  const [shift, setShift] = useState(createShiftState);
  const [selectedId, setSelectedId] = useState(initialCaseId);
  const [workflowByCase, setWorkflowByCase] = useState<Readonly<Record<string, OwnerWorkflowState>>>({});
  const [draftByCase, setDraftByCase] = useState<Readonly<Record<string, string>>>({});
  const [actionByCase, setActionByCase] = useState<Readonly<Record<string, AftersalesAction | null>>>({});
  const [aiLoadingId, setAiLoadingId] = useState<string | null>(null);
  const [customerLoadingId, setCustomerLoadingId] = useState<string | null>(null);
  const [aiErrorByCase, setAiErrorByCase] = useState<Readonly<Record<string, string | null>>>({});
  const [customerErrorByCase, setCustomerErrorByCase] = useState<Readonly<Record<string, string | null>>>({});
  const [deepseekStatus, setDeepseekStatus] = useState<DeepSeekStatus | null>(null);
  const [deepseekStatusError, setDeepseekStatusError] = useState<string | null>(null);
  const [deepseekStatusChecking, setDeepseekStatusChecking] = useState(true);
  const [hengjianLoading, setHengjianLoading] = useState(false);
  const [hengjianError, setHengjianError] = useState<string | null>(null);
  const [hengjianRetry, setHengjianRetry] = useState(0);
  const [reviewMode, setReviewMode] = useState<"settlement" | "teaching" | "analysis">("settlement");
  const abortRef = useRef<AbortController | null>(null);
  const customerAbortRef = useRef<AbortController | null>(null);
  const statusAbortRef = useRef<AbortController | null>(null);
  const hengjianAbortRef = useRef<AbortController | null>(null);
  const hengjianRunKeyRef = useRef("");
  const autoAnalyzedTurnRef = useRef<Record<string, string>>({});

  useEffect(() => () => {
    abortRef.current?.abort();
    customerAbortRef.current?.abort();
    statusAbortRef.current?.abort();
    hengjianAbortRef.current?.abort();
  }, []);

  useEffect(() => {
    document.title = `零员工公司 ${versionLabel} · 早班控制台`;
  }, [versionLabel]);

  async function checkDeepSeekStatus() {
    statusAbortRef.current?.abort();
    const controller = new AbortController();
    statusAbortRef.current = controller;
    setDeepseekStatusChecking(true);
    setDeepseekStatusError(null);
    try {
      setDeepseekStatus(await requestDeepSeekStatus(controller.signal));
    } catch (error) {
      if (!controller.signal.aborted) {
        setDeepseekStatus(null);
        setDeepseekStatusError(formatDeepSeekError(error));
      }
    } finally {
      if (!controller.signal.aborted) setDeepseekStatusChecking(false);
    }
  }

  useEffect(() => {
    void checkDeepSeekStatus();
  }, []);

  const visibleTickets = arrivedTickets(shift);
  const selected = visibleTickets.find((ticket) => ticket.caseSpec.id === selectedId) ?? visibleTickets[0] ?? null;
  const workflow = selected
    ? workflowByCase[selected.caseSpec.id] ?? createOwnerWorkflow(selected.caseSpec)
    : null;
  const selectedAction = selected ? actionByCase[selected.caseSpec.id] ?? null : null;
  const dailySettlement = useMemo(() => buildDailySettlement(shift), [shift]);
  const postShiftAnalysis = useMemo(() => buildPostShiftAnalysis(shift), [shift]);
  const pageRecorded = selected ? shift.playbook.some((page) => page.sourceCaseId === selected.caseSpec.id) : false;
  const queued = visibleTickets.filter((ticket) => ticket.status === "queued").length;
  const openTickets = visibleTickets.filter((ticket) => !isClosed(ticket));
  const nearestDue = [...openTickets].sort((left, right) => left.profile.dueAt - right.profile.dueAt)[0] ?? null;
  const overdueCount = openTickets.filter((ticket) => ticket.profile.dueAt < shift.currentMinute).length;
  const safetyRiskCount = openTickets.filter((ticket) => ticket.caseSpec.meta.risk.includes("产品与人身安全")).length;
  const pendingHengjianTickets = shift.currentMinute >= shift.endMinute
    ? shift.tickets.filter((ticket) => ticket.status === "decision_frozen" && ticket.frozenDecision)
    : [];
  const hengjianRunKey = pendingHengjianTickets
    .map((ticket) => `${ticket.caseSpec.id}:${ticket.frozenDecision?.action}:${ticket.frozenDecision?.frozenAt}`)
    .join("|");
  const canCloseShift = shift.currentMinute < shift.endMinute
    && shift.tickets.some((ticket) => ticket.status === "decision_frozen")
    && shift.tickets.every((ticket) => ticket.status === "decision_frozen" || ticket.status === "completed");

  useEffect(() => {
    if (!canCloseShift) return;
    setShift((current) => closeShiftForSettlement(current));
  }, [canCloseShift]);

  useEffect(() => {
    if (!hengjianRunKey || hengjianRunKeyRef.current === `${hengjianRetry}:${hengjianRunKey}`) return;
    const runKey = `${hengjianRetry}:${hengjianRunKey}`;
    hengjianRunKeyRef.current = runKey;
    hengjianAbortRef.current?.abort();
    const controller = new AbortController();
    hengjianAbortRef.current = controller;
    const tickets = pendingHengjianTickets;
    setHengjianLoading(true);
    setHengjianError(null);
    void Promise.all(tickets.map(async (ticket) => ({
      caseId: ticket.caseSpec.id,
      judgment: await requestHengjianJudgment(ticket, controller.signal),
    }))).then((results) => {
      if (controller.signal.aborted) return;
      setShift((current) => results.reduce(
        (next, { caseId, judgment }) => applyHengjianJudgment(next, caseId, judgment),
        current,
      ));
    }).catch((error) => {
      if (!controller.signal.aborted) setHengjianError(formatDeepSeekError(error));
    }).finally(() => {
      if (!controller.signal.aborted) setHengjianLoading(false);
    });
  }, [hengjianRunKey, hengjianRetry]);

  function setWorkflow(caseId: string, updater: (current: OwnerWorkflowState) => OwnerWorkflowState) {
    setWorkflowByCase((current) => {
      const ticket = shift.tickets.find((item) => item.caseSpec.id === caseId);
      if (!ticket) return current;
      const previous = current[caseId] ?? createOwnerWorkflow(ticket.caseSpec);
      return { ...current, [caseId]: updater(previous) };
    });
  }

  function onVerificationChange(updater: (current: VerificationState) => VerificationState) {
    if (!selected || !workflow) return;
    setWorkflowByCase((current) => {
      const previous = current[selected.caseSpec.id] ?? workflow;
      const verification = updater(previous.verification);
      return { ...current, [selected.caseSpec.id]: { ...previous, verification } };
    });
  }

  async function submitReply(value: string) {
    if (!selected || !workflow || isClosed(selected) || customerLoadingId || aiLoadingId) return;
    const ticket = selected;
    const caseId = ticket.caseSpec.id;
    const ownerState = appendOwnerLine(workflow, value);
    setWorkflow(caseId, () => ownerState);
    setDraftByCase((current) => ({ ...current, [caseId]: "" }));
    await generateCustomerReply(ticket, ownerState.conversation);
  }

  async function generateCustomerReply(ticket: ShiftTicket, conversation: OwnerWorkflowState["conversation"]) {
    const caseId = ticket.caseSpec.id;
    customerAbortRef.current?.abort();
    hengjianAbortRef.current?.abort();
    const controller = new AbortController();
    customerAbortRef.current = controller;
    setCustomerLoadingId(caseId);
    setCustomerErrorByCase((current) => ({ ...current, [caseId]: null }));
    try {
      const reply = await requestCustomerAiReply(
        ticket.caseSpec,
        conversation,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setWorkflow(caseId, (current) => {
        const attachments = customerAttachmentsForNextTurn(current, ticket.caseSpec);
        return {
          ...current,
          conversation: [...current.conversation, {
            speaker: "customer",
            text: reply.text,
            ...(attachments.length ? { attachments } : {}),
          }],
          suggestion: null,
        };
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        setCustomerErrorByCase((current) => ({
          ...current,
          [caseId]: formatDeepSeekError(error),
        }));
      }
    } finally {
      if (!controller.signal.aborted) {
        setCustomerLoadingId((current) => current === caseId ? null : current);
      }
    }
  }

  function retryCustomerReply() {
    if (!selected || !workflow || customerLoadingId || aiLoadingId || isClosed(selected)) return;
    void generateCustomerReply(selected, workflow.conversation);
  }

  async function askEuler(feedback?: string, previousReply?: string) {
    if (!selected || !workflow || isClosed(selected) || customerLoadingId) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setAiLoadingId(selected.caseSpec.id);
    const caseId = selected.caseSpec.id;
    setAiErrorByCase((current) => ({ ...current, [caseId]: null }));
    if (feedback?.trim()) {
      setWorkflow(caseId, (current) => ({ ...current, suggestion: null }));
    }
    try {
      const suggestion = await requestCopilotSuggestion(
        selected.caseSpec,
        selected.profile,
        shift.playbook,
        copilotFactsFor(workflow, selected.caseSpec),
        controller.signal,
        fetch,
        {
          currentMinute: shift.currentMinute,
          dueMinute: selected.profile.dueAt,
          responseTurns: workflow.verification.responseTurns,
          openedArtifactIds: workflow.verification.openedArtifactIds,
          askedFollowUpIds: workflow.verification.askedFollowUpIds,
          citedClauseIds: workflow.verification.citedClauseIds,
          previousReply: previousReply?.trim() || null,
          replyFeedback: feedback?.trim() || null,
        },
      );
      if (controller.signal.aborted) return;
      setWorkflow(caseId, (current) => ({ ...current, suggestion }));
    } catch (error) {
      if (!controller.signal.aborted) {
        setWorkflow(caseId, (current) => ({ ...current, suggestion: null }));
        setAiErrorByCase((current) => ({ ...current, [caseId]: formatDeepSeekError(error) }));
      }
    } finally {
      if (!controller.signal.aborted) setAiLoadingId((current) => current === caseId ? null : current);
    }
  }

  useEffect(() => {
    if (!deepseekStatus || !selected || !workflow || isClosed(selected)) return;
    const caseId = selected.caseSpec.id;
    if (aiLoadingId || customerLoadingId || aiErrorByCase[caseId] || customerErrorByCase[caseId]) return;
    const turnKey = `${caseId}:${workflow.conversation.length}`;
    if (workflow.suggestion || autoAnalyzedTurnRef.current[caseId] === turnKey) return;
    autoAnalyzedTurnRef.current[caseId] = turnKey;
    void askEuler();
  }, [
    deepseekStatus,
    selected?.caseSpec.id,
    selected?.status,
    workflow?.conversation.length,
    workflow?.suggestion,
    aiLoadingId,
    customerLoadingId,
    aiErrorByCase,
    customerErrorByCase,
  ]);

  function executeOperation() {
    if (!selected || !workflow || !selectedAction) return;
    setShift((current) => ownerFreezeDecision(current, selected.caseSpec.id, selectedAction, {
      conversation: workflow.conversation,
      openedEvidenceIds: [...new Set([
        ...selected.caseSpec.opening.evidenceIds,
        ...workflow.verification.openedArtifactIds.filter((id) =>
          selected.caseSpec.evidence.some((evidence) => evidence.id === id)),
      ])],
      citedClauseIds: workflow.verification.citedClauseIds,
    }));
    setWorkflow(selected.caseSpec.id, (current) => ({
      ...current,
      conversation: [
        ...current.conversation,
        { speaker: "system", text: `已冻结${ACTION_LABELS[selectedAction]}；收班后由衡鉴结合证据与决策树判定唯一结果。` },
      ],
      suggestion: null,
    }));
    setActionByCase((current) => ({ ...current, [selected.caseSpec.id]: null }));
  }

  function resetShift() {
    abortRef.current?.abort();
    customerAbortRef.current?.abort();
    setShift(createShiftState());
    setSelectedId(initialCaseId);
    setWorkflowByCase({});
    setDraftByCase({});
    setActionByCase({});
    setAiLoadingId(null);
    setCustomerLoadingId(null);
    setAiErrorByCase({});
    setCustomerErrorByCase({});
    setHengjianLoading(false);
    setHengjianError(null);
    setHengjianRetry(0);
    hengjianRunKeyRef.current = "";
    setReviewMode("settlement");
    autoAnalyzedTurnRef.current = {};
  }

  if (shift.currentMinute >= shift.endMinute) {
    if (pendingHengjianTickets.length || hengjianLoading || hengjianError) {
      return (
        <main className="v05-shell v05-deepseek-gate">
          <section aria-live="polite">
            <ShieldCheck size={30} weight="duotone" aria-hidden="true" />
            <span className="eyebrow">HENGJIAN · SHIFT AUDIT</span>
            <h1>{hengjianError ? "衡鉴判定中断" : "衡鉴正在逐案结算"}</h1>
            <p>{hengjianError ?? `正在把 ${pendingHengjianTickets.length} 笔冻结处置与各案 decisionTree 交给 DeepSeek，结果将被限制为每案唯一 outcome。`}</p>
            {hengjianError ? <button type="button" onClick={() => setHengjianRetry((current) => current + 1)}>重新提交衡鉴</button> : null}
          </section>
        </main>
      );
    }
    if (reviewMode === "analysis") {
      return <PostShiftAnalysisView items={postShiftAnalysis} onStartNextShift={resetShift} />;
    }
    if (reviewMode === "teaching") {
      return (
        <PostShiftTeachingView
          tickets={shift.tickets}
          playbook={shift.playbook}
          onTeach={(caseId) => setShift((current) => teachFromCase(current, caseId))}
          onContinue={() => setReviewMode("analysis")}
        />
      );
    }
    return <DailySettlementView report={dailySettlement} onContinue={() => setReviewMode("teaching")} />;
  }

  if (deepseekStatusChecking || !deepseekStatus) {
    return (
      <main className="v05-shell v05-deepseek-gate">
        <section aria-live="polite">
          <Brain size={30} weight="duotone" aria-hidden="true" />
          <span className="eyebrow">AI RUNTIME REQUIRED</span>
          <h1>{deepseekStatusChecking ? "正在连接 DeepSeek" : "DeepSeek 未就绪"}</h1>
          <p>{deepseekStatusChecking
            ? "本游戏的欧拉建议与客户角色都由真实模型驱动。"
            : deepseekStatusError ?? "无法确认 DeepSeek 运行状态。"}</p>
          {!deepseekStatusChecking ? <button type="button" onClick={() => void checkDeepSeekStatus()}>重新检查连接</button> : null}
        </section>
      </main>
    );
  }

  if (!selected || !workflow) return <main className="v05-shell">当前班次暂无已到达工单。</main>;

  return (
    <main className="v05-shell v04-shell">
      <header className="shift-header">
        <div className="brand-block">
          <div className="version-mark">ZERO EMPLOYEES · {versionLabel}</div>
          <h1>凌讯售后 · 早班控制台</h1>
          <p>你负责边界，欧拉负责吞吐。阅读不走时，只有承诺的工作会推进班次。</p>
        </div>
        <div className="clock-block" aria-label={`当前班次时间 ${formatShiftTime(shift.currentMinute)}`}>
          <Clock size={21} weight="bold" aria-hidden="true" />
          <div><span>班次时钟</span><strong>{formatShiftTime(shift.currentMinute)}</strong></div>
          <div className="clock-remaining">DeepSeek · {deepseekStatus.model}<br />距 10:30 还有 {Math.max(0, shift.endMinute - shift.currentMinute)} 分钟</div>
        </div>
      </header>

      <div className="shift-progress" aria-hidden="true"><span style={{ width: `${Math.min(100, shift.currentMinute / shift.endMinute * 100)}%` }} /></div>
      <section className="operations-strip" aria-label="班中运营状态">
        <div><span>当前队列</span><strong>{openTickets.length} 笔</strong></div>
        <div><span>最近 SLA</span><strong>{nearestDue
          ? `${nearestDue.caseSpec.id.toUpperCase()} · ${nearestDue.profile.dueAt < shift.currentMinute ? "已超时" : `${nearestDue.profile.dueAt - shift.currentMinute} 分钟`}`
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
              const isSelected = ticket.caseSpec.id === selected.caseSpec.id;
              const overdue = !isClosed(ticket) && ticket.profile.dueAt < shift.currentMinute;
              return (
                <button key={ticket.caseSpec.id} className={`ticket-row ${isSelected ? "is-selected" : ""} status-${ticket.status}`} onClick={() => setSelectedId(ticket.caseSpec.id)} aria-pressed={isSelected}>
                  <span className="ticket-time">SLA {formatShiftTime(ticket.profile.dueAt)}</span>
                  <strong>{ticket.caseSpec.card.title}</strong>
                  <span className="ticket-meta">{ticket.status === "decision_frozen" && ticket.frozenDecision?.handledBy === "euler" ? "欧拉已冻结" : STATUS_LABELS[ticket.status]}{overdue ? " · 已超时" : ""}</span>
                </button>
              );
            })}
          </div>
        </aside>

        <section className="case-panel panel" aria-label="当前工单">
          <div className="case-titlebar">
            <div><span className="eyebrow">CASE {selected.caseSpec.id}</span><h2>{selected.caseSpec.card.title}</h2><p>{selected.caseSpec.card.customer} · SLA {formatShiftTime(selected.profile.dueAt)}</p></div>
            <span className={`status-pill status-${selected.status}`}>{STATUS_LABELS[selected.status]}</span>
          </div>
          <OwnerWorkbench
            ticket={selected}
            workflow={workflow}
            playbook={shift.playbook}
            aiLoading={aiLoadingId === selected.caseSpec.id}
            aiError={aiErrorByCase[selected.caseSpec.id] ?? null}
            customerAiLoading={customerLoadingId === selected.caseSpec.id}
            customerAiError={customerErrorByCase[selected.caseSpec.id] ?? null}
            composerValue={draftByCase[selected.caseSpec.id] ?? ""}
            onComposerChange={(value) => setDraftByCase((current) => ({ ...current, [selected.caseSpec.id]: value }))}
            onSubmitReply={submitReply}
            onVerificationChange={onVerificationChange}
            onAskEuler={askEuler}
            onRetryCustomer={retryCustomerReply}
            onSelectAction={(action) => setActionByCase((current) => ({ ...current, [selected.caseSpec.id]: action }))}
            selectedAction={selectedAction}
            onExecuteOperation={executeOperation}
          />
          {selected.status === "decision_frozen" && selected.frozenDecision ? (
            <div className="outcome-card outcome-good">
              <CheckCircle size={24} weight="fill" aria-hidden="true" />
              <div><strong>{selected.frozenDecision.handledBy === "euler" ? "欧拉已冻结处置" : "你的处置已经冻结"}</strong><p>{ACTION_LABELS[selected.frozenDecision.action]}已写入衡鉴输入，尚未生成结果。</p><span>冻结于 {formatShiftTime(selected.frozenDecision.frozenAt)} · 等待收班判定</span></div>
            </div>
          ) : null}
        </section>
      </div>

      <section className="lower-grid">
        <div className="playbook-panel panel">
          <div className="panel-heading"><div><span className="eyebrow">LONG-TERM BUILD</span><h2>欧拉的小本本</h2></div><span className="count-chip">{shift.playbook.length}</span></div>
          {shift.playbook.length ? <div className="playbook-list">{shift.playbook.map((page) => <article key={page.id}><span>{page.title}</span><p>{page.sentence}</p><small>来源 {page.sourceCaseId.toUpperCase()} · 手册 {page.manualClauseId} · 自主上限 ¥{page.autonomousSpendCap}</small></article>)}</div> : <div className="empty-playbook"><BookOpenText size={28} aria-hidden="true" /><p>亲自处理一笔代表性工单后，可把边界教给欧拉，改变后续队列。</p></div>}
          {pageRecorded ? <div className="recorded-note"><CheckCircle size={18} weight="fill" aria-hidden="true" />已写入小本本，后续命中边界的工单可自治。</div> : null}
        </div>
        <div className="event-panel panel">
          <div className="panel-heading"><div><span className="eyebrow">LIVE FEEDBACK</span><h2>班次动态</h2></div><Coins size={23} weight="duotone" aria-hidden="true" /></div>
          <div className="event-list">{shift.events.map((item) => <div className={`event-row event-${item.tone}`} key={item.id}><time>{formatShiftTime(item.minute)}</time><div><strong>{item.title}</strong><p>{item.detail}</p></div></div>)}</div>
        </div>
      </section>

      <footer className="shift-footer"><p><strong>{versionLabel} 原则：</strong>AI 根据当前事实、实时手册和小本本推荐回复、核验与订单动作；作者化世界仍负责结算真实结果。</p><button onClick={resetShift}><ArrowClockwise size={16} aria-hidden="true" />重新开始早班</button></footer>
    </main>
  );
}
