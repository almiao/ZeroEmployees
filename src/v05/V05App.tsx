import { useMemo, useRef, useState } from "react";
import {
  ArrowClockwise,
  BookOpenText,
  Brain,
  CheckCircle,
  Clock,
  Coins,
  Lightning,
  ShieldCheck,
  Sparkle,
  UserFocus,
  WarningCircle,
} from "@phosphor-icons/react";
import { SERVICE_MANUAL } from "../v04/manual";
import { ACTION_LABELS, formatShiftTime, manualClause } from "./content";
import { requestCopilotPlan } from "./copilot";
import { createInitialShift, ownerResolve, runEulerCycle, scoreShift, setCopilotPlan, teachFromCase } from "./engine";
import type { ShiftTicket } from "./types";

const STATUS_LABELS = {
  incoming: "尚未进入",
  queued: "待欧拉分诊",
  owner_attention: "等你判断",
  completed: "已办结",
} as const;

function urgencyLabel(urgency: NonNullable<ShiftTicket["plan"]>["urgency"]) {
  if (urgency === "critical") return "安全优先";
  if (urgency === "urgent") return "临近 SLA";
  return "常规";
}

export function V05App() {
  const [shift, setShift] = useState(createInitialShift);
  const [selectedId, setSelectedId] = useState("t01");
  const [aiLoadingId, setAiLoadingId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const selected = shift.tickets.find((ticket) => ticket.scenario.id === selectedId) ?? shift.tickets[0];
  const score = useMemo(() => scoreShift(shift), [shift]);
  const clause = manualClause(selected.profile.manualClauseId);
  const pageRecorded = shift.playbook.some((page) => page.sourceCaseId === selected.scenario.id);
  const canTeach = selected.status === "completed"
    && selected.chosenAction === selected.scenario.efficientAction
    && Boolean(selected.profile.teachablePage)
    && !pageRecorded
    && shift.currentMinute < shift.endMinute;
  const queued = shift.tickets.filter((ticket) => ticket.status === "queued").length;
  const attention = shift.tickets.filter((ticket) => ticket.status === "owner_attention").length;
  const future = shift.tickets.filter((ticket) => ticket.status === "incoming").length;

  async function askEuler() {
    if (selected.status === "incoming") return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setAiLoadingId(selected.scenario.id);
    const plan = await requestCopilotPlan(selected.scenario, selected.profile, shift.playbook, controller.signal);
    if (!controller.signal.aborted) {
      setShift((current) => setCopilotPlan(current, selected.scenario.id, plan));
      setAiLoadingId(null);
    }
  }

  function resetShift() {
    abortRef.current?.abort();
    setShift(createInitialShift());
    setSelectedId("t01");
    setAiLoadingId(null);
  }

  return (
    <main className="v05-shell">
      <header className="shift-header">
        <div className="brand-block">
          <div className="version-mark">ZERO EMPLOYEES · V0.5</div>
          <h1>澜川售后 · 早班控制台</h1>
          <p>你负责边界，欧拉负责吞吐。阅读不走时，只有承诺的工作会推进班次。</p>
        </div>
        <div className="clock-block" aria-label={`当前班次时间 ${formatShiftTime(shift.currentMinute)}`}>
          <Clock size={21} weight="bold" aria-hidden="true" />
          <div>
            <span>班次时钟</span>
            <strong>{formatShiftTime(shift.currentMinute)}</strong>
          </div>
          <div className="clock-remaining">距 10:30 还有 {Math.max(0, shift.endMinute - shift.currentMinute)} 分钟</div>
        </div>
      </header>

      <section className="shift-strip" aria-label="本班次经营指标">
        <div><span>进度</span><strong>{score.completed} / {shift.tickets.length}</strong><small>{future} 笔稍后进入</small></div>
        <div><span>老板注意力</span><strong>{shift.ownerMinutesSpent} 分钟</strong><small>核验、处置和教学</small></div>
        <div className="metric-positive"><span>欧拉已省</span><strong>{shift.eulerMinutesSaved} 分钟</strong><small>{score.autonomous} 笔自主办结</small></div>
        <div><span>SLA</span><strong>{score.completed ? Math.round(score.onTime / score.completed * 100) : 100}%</strong><small>{score.onTime} 笔按时</small></div>
        <div className={score.projectedProfit < 0 ? "metric-negative" : "metric-positive"}><span>当前交付利润</span><strong>¥{score.projectedProfit}</strong><small>服务费减处置与罚款</small></div>
      </section>

      <div className="shift-progress" aria-hidden="true"><span style={{ width: `${Math.min(100, shift.currentMinute / shift.endMinute * 100)}%` }} /></div>

      <section className="command-row">
        <div>
          <span className="command-kicker">队列态势</span>
          <strong>{queued} 待分诊 · {attention} 等你判断</strong>
        </div>
        <button className="primary-command" onClick={() => setShift((current) => runEulerCycle(current))} disabled={shift.currentMinute >= shift.endMinute}>
          <Lightning size={18} weight="fill" aria-hidden="true" />
          欧拉推进队列
          <span>+3 分钟</span>
        </button>
      </section>

      <div className="workspace-grid">
        <aside className="queue-panel panel" aria-label="工单队列">
          <div className="panel-heading">
            <div><span className="eyebrow">INBOX</span><h2>工单队列</h2></div>
            <span className="count-chip">{shift.tickets.length}</span>
          </div>
          <div className="ticket-list">
            {shift.tickets.map((ticket) => {
              const isSelected = ticket.scenario.id === selected.scenario.id;
              const overdue = ticket.status !== "completed" && ticket.status !== "incoming" && ticket.profile.dueAt < shift.currentMinute;
              return (
                <button
                  key={ticket.scenario.id}
                  className={`ticket-row ${isSelected ? "is-selected" : ""} status-${ticket.status}`}
                  onClick={() => setSelectedId(ticket.scenario.id)}
                  aria-pressed={isSelected}
                >
                  <span className="ticket-time">{ticket.status === "incoming" ? formatShiftTime(ticket.profile.arrivesAt) : `SLA ${formatShiftTime(ticket.profile.dueAt)}`}</span>
                  <strong>{ticket.status === "incoming" ? "即将进入的新工单" : ticket.scenario.title}</strong>
                  <span className="ticket-meta">
                    {ticket.status === "completed" && ticket.handledBy === "euler" ? "欧拉办结" : STATUS_LABELS[ticket.status]}
                    {overdue ? " · 已超时" : ""}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        <section className="case-panel panel" aria-label="当前工单">
          {selected.status === "incoming" ? (
            <div className="future-case">
              <Clock size={32} aria-hidden="true" />
              <h2>这笔工单将在 {formatShiftTime(selected.profile.arrivesAt)} 进入</h2>
              <p>你知道工作量将增加，但不能提前读取客户内容。先决定是否处理当前异常，还是投入时间建设欧拉。</p>
            </div>
          ) : (
            <>
              <div className="case-titlebar">
                <div>
                  <span className="eyebrow">CASE {selected.scenario.id.toUpperCase()}</span>
                  <h2>{selected.scenario.title}</h2>
                  <p>{selected.scenario.customer} · SLA {formatShiftTime(selected.profile.dueAt)}</p>
                </div>
                <span className={`status-pill status-${selected.status}`}>{STATUS_LABELS[selected.status]}</span>
              </div>

              <div className="conversation" aria-label="客户会话">
                {selected.scenario.transcript.map((line, index) => (
                  <div className={`message message-${line.speaker}`} key={`${selected.scenario.id}-${index}`}>
                    <span>{line.speaker === "customer" ? selected.scenario.customer : line.speaker === "vera" ? "欧拉" : "系统"}</span>
                    <p>{line.text}</p>
                    <small id={`${selected.scenario.id}-fact-${index + 1}`}>事实 {index + 1}</small>
                  </div>
                ))}
              </div>

              {selected.status === "completed" && (
                <div className={`outcome-card ${selected.satisfied ? "outcome-good" : "outcome-bad"}`}>
                  {selected.satisfied ? <CheckCircle size={24} weight="fill" aria-hidden="true" /> : <WarningCircle size={24} weight="fill" aria-hidden="true" />}
                  <div>
                    <strong>{selected.handledBy === "euler" ? "欧拉自主办结" : "你的处置已经落地"}</strong>
                    <p>{selected.outcome}</p>
                    <span>{selected.onTime ? "按时" : "超时"} · 处置预算 ¥{selected.dispositionSpend}</span>
                  </div>
                </div>
              )}

              {selected.status !== "completed" && (
                <div className="decision-area">
                  <div className="decision-label"><UserFocus size={18} aria-hidden="true" /><span>老板处置会占用 {selected.profile.ownerMinutes} 分钟</span></div>
                  <div className="route-grid">
                    {selected.scenario.routes.map((route) => (
                      <button key={route.action} disabled={shift.currentMinute >= shift.endMinute} onClick={() => setShift((current) => ownerResolve(current, selected.scenario.id, route.action))}>
                        <strong>{ACTION_LABELS[route.action]}</strong>
                        <span>预算 ¥{route.cost}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        <aside className="copilot-panel panel" aria-label="欧拉副驾驶">
          <div className="panel-heading">
            <div><span className="eyebrow">COPILOT</span><h2>欧拉副驾驶</h2></div>
            <Brain size={25} weight="duotone" aria-hidden="true" />
          </div>

          {selected.status !== "incoming" ? (
            <>
              <button className="ai-request" onClick={askEuler} disabled={aiLoadingId === selected.scenario.id}>
                <Sparkle size={17} weight="fill" aria-hidden="true" />
                {aiLoadingId === selected.scenario.id ? "正在读取当前事实与手册…" : selected.plan ? "重新分析当前工单" : "分析当前工单"}
              </button>
              <p className="zero-time-note">AI 响应等待不推进班次时钟</p>

              {selected.plan ? (
                <div className="plan-stack">
                  <div className="plan-source">
                    <span className={`source-dot source-${selected.plan.source}`} />
                    {selected.plan.source === "ai" ? `在线 AI · ${selected.plan.model}` : "离线值守方案"}
                  </div>
                  <div className={`urgency-card urgency-${selected.plan.urgency}`}>
                    <span>{urgencyLabel(selected.plan.urgency)}</span>
                    <p>{selected.plan.summary}</p>
                  </div>
                  <div className="plan-item"><span>下一项核对</span><strong>{selected.plan.nextCheck}</strong></div>
                  <div className="plan-item"><span>建议处置</span><strong>{ACTION_LABELS[selected.plan.recommendedAction]}</strong><p>{selected.plan.rationale}</p></div>
                  <div className="citation-row">引用 {selected.plan.citedFactIds.map((id) => id.split("-").at(-1)).join("、")} · 手册 {selected.plan.manualClauseId}</div>
                </div>
              ) : (
                <div className="empty-plan"><Brain size={30} aria-hidden="true" /><p>让欧拉先压缩会话、指出下一项核对，并给出带来源的建议。她不会替代确定性结算。</p></div>
              )}

              <div className="manual-card">
                <div className="manual-heading"><BookOpenText size={19} aria-hidden="true" /><strong>实时服务手册</strong><span>{SERVICE_MANUAL.version}</span></div>
                {clause ? <><h3>{clause.id} {clause.title}</h3><p>{clause.text}</p></> : <p>当前没有对应条款。</p>}
              </div>

              {canTeach && (
                <button className="teach-button" onClick={() => setShift((current) => teachFromCase(current, selected.scenario.id))}>
                  <ShieldCheck size={18} weight="fill" aria-hidden="true" />
                  教会欧拉这类判断
                  <span>+4 分钟</span>
                </button>
              )}
              {pageRecorded && <div className="recorded-note"><CheckCircle size={18} weight="fill" aria-hidden="true" />已写入小本本，后续命中边界的工单可自治。</div>}
            </>
          ) : <div className="empty-plan"><Clock size={30} aria-hidden="true" /><p>工单进入后，欧拉才会读取它的具名事实。</p></div>}
        </aside>
      </div>

      <section className="lower-grid">
        <div className="playbook-panel panel">
          <div className="panel-heading"><div><span className="eyebrow">LONG-TERM BUILD</span><h2>欧拉的小本本</h2></div><span className="count-chip">{shift.playbook.length}</span></div>
          {shift.playbook.length ? (
            <div className="playbook-list">{shift.playbook.map((page) => (
              <article key={page.id}>
                <span>{page.title}</span>
                <p>{page.sentence}</p>
                <small>来源 {page.sourceCaseId.toUpperCase()} · 手册 {page.manualClauseId} · 自主上限 ¥{page.autonomousSpendCap}</small>
              </article>
            ))}</div>
          ) : <div className="empty-playbook"><BookOpenText size={28} aria-hidden="true" /><p>先亲自正确处理一笔代表性工单，再花 4 分钟把边界教给欧拉。建设不是班后菜单，它会立刻改变后续队列。</p></div>}
        </div>

        <div className="event-panel panel">
          <div className="panel-heading"><div><span className="eyebrow">LIVE FEEDBACK</span><h2>班次动态</h2></div><Coins size={23} weight="duotone" aria-hidden="true" /></div>
          <div className="event-list">{shift.events.map((item) => (
            <div className={`event-row event-${item.tone}`} key={item.id}>
              <time>{formatShiftTime(item.minute)}</time><div><strong>{item.title}</strong><p>{item.detail}</p></div>
            </div>
          ))}</div>
        </div>
      </section>

      <footer className="shift-footer">
        <p><strong>V0.5 原则：</strong>时间来自承诺，AI 建议必须引用当前事实与实时手册，最终因果仍由作者化世界结算。</p>
        <button onClick={resetShift}><ArrowClockwise size={16} aria-hidden="true" />重新开始早班</button>
      </footer>
    </main>
  );
}
