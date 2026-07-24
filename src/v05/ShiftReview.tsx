import {
  ArrowRight,
  BookOpenText,
  ChartBar,
  CheckCircle,
  ClockCounterClockwise,
  Coins,
  MagnifyingGlass,
  Robot,
  UserFocus,
  WarningCircle,
} from "@phosphor-icons/react";
import type { AnalysisItem, DailySettlement } from "./shiftReport";
import type { PlaybookPage, ShiftTicket } from "./types";

function money(value: number): string {
  return `${value < 0 ? "-" : ""}¥${Math.abs(value).toLocaleString("zh-CN")}`;
}

function Metric({ label, value, tone = "default" }: {
  readonly label: string;
  readonly value: string;
  readonly tone?: "default" | "good" | "risk";
}) {
  return <div className={`v05-review-metric tone-${tone}`}><dt>{label}</dt><dd>{value}</dd></div>;
}

export function DailySettlementView({ report, onContinue }: {
  readonly report: DailySettlement;
  readonly onContinue: () => void;
}) {
  return (
    <main className="v05-shell v04-shell v05-review-shell">
      <header className="v05-review-header">
        <div><span className="eyebrow">SHIFT CLOSED · 10:30</span><h1>早班日结</h1><p>先看已经发生的结果，再把亲自处理的经验教给欧拉。</p></div>
        <ChartBar size={34} weight="duotone" aria-hidden="true" />
      </header>
      <section className="v05-review-section" aria-labelledby="v05-daily-volume">
        <header><ClockCounterClockwise size={20} aria-hidden="true" /><div><h2 id="v05-daily-volume">业务量与 SLA</h2><p>本班到达、完成与积压</p></div></header>
        <dl className="v05-review-metrics">
          <Metric label="来单数" value={`${report.arrivals} 笔`} />
          <Metric label="已完成" value={`${report.completed} 笔`} tone="good" />
          <Metric label="待衡鉴" value={`${report.frozen} 笔`} />
          <Metric label="积压" value={`${report.backlog} 笔`} tone={report.backlog ? "risk" : "default"} />
          <Metric label="按时数" value={`${report.onTime} 笔`} />
          <Metric label="超时数" value={`${report.overdue} 笔`} tone={report.overdue ? "risk" : "default"} />
          <Metric label="按时率" value={`${report.onTimeRate}%`} tone={report.onTimeRate >= 80 ? "good" : "risk"} />
        </dl>
      </section>
      <div className="v05-review-grid">
        <section className="v05-review-section" aria-labelledby="v05-daily-quality">
          <header><UserFocus size={20} aria-hidden="true" /><div><h2 id="v05-daily-quality">质量与人工</h2><p>客户结果和老板投入</p></div></header>
          <dl className="v05-review-metrics compact">
            <Metric label="客户满意" value={`${report.satisfied} 笔`} tone="good" />
            <Metric label="返工" value={`${report.repeatCases} 笔`} tone={report.repeatCases ? "risk" : "default"} />
            <Metric label="事故" value={`${report.incidents} 笔`} tone={report.incidents ? "risk" : "default"} />
            <Metric label="老板主动处理" value={`${report.ownerMinutes} 分钟`} />
            <Metric label="人工触达率" value={`${report.humanTouchRate}%`} />
          </dl>
        </section>
        <section className="v05-review-section" aria-labelledby="v05-daily-ai">
          <header><Robot size={20} aria-hidden="true" /><div><h2 id="v05-daily-ai">AI 协作</h2><p>自治、接管与节省工时</p></div></header>
          <dl className="v05-review-metrics compact">
            <Metric label="欧拉自主处理" value={`${report.autonomous} 笔`} tone="good" />
            <Metric label="人工接管" value={`${report.ownerTakeovers} 笔`} />
            <Metric label="节省工时" value={`${report.eulerMinutesSaved} 分钟`} tone="good" />
          </dl>
        </section>
      </div>
      <section className="v05-review-section" aria-labelledby="v05-daily-finance">
        <header><Coins size={20} aria-hidden="true" /><div><h2 id="v05-daily-finance">经营结算</h2><p>只使用本班已经发生的确定性结果</p></div></header>
        <dl className="v05-review-metrics finance">
          <Metric label="服务费" value={money(report.serviceFees)} tone="good" />
          <Metric label="处置成本" value={money(report.dispositionSpend)} />
          <Metric label="罚款" value={money(report.penalties)} tone={report.penalties ? "risk" : "default"} />
          <Metric label="最终交付利润" value={money(report.deliveryProfit)} tone={report.deliveryProfit >= 0 ? "good" : "risk"} />
        </dl>
      </section>
      <footer className="v05-review-footer"><button type="button" onClick={onContinue}>进入班后教学<ArrowRight size={17} aria-hidden="true" /></button></footer>
    </main>
  );
}

export function PostShiftTeachingView({ tickets, playbook, onTeach, onContinue }: {
  readonly tickets: readonly ShiftTicket[];
  readonly playbook: readonly PlaybookPage[];
  readonly onTeach: (caseId: string) => void;
  readonly onContinue: () => void;
}) {
  const eligible = tickets.flatMap((ticket) => {
    if (ticket.status !== "completed" || ticket.frozenDecision?.handledBy !== "owner") return [];
    const lesson = ticket.caseSpec.lessons?.find(({ action }) => action === ticket.frozenDecision?.action);
    return lesson ? [{ ticket, lesson }] : [];
  });
  const recordedCaseIds = new Set(playbook.map(({ sourceCaseId }) => sourceCaseId));
  const remaining = eligible.filter(({ ticket }) => !recordedCaseIds.has(ticket.caseSpec.id)).length;

  return (
    <main className="v05-shell v04-shell v05-review-shell">
      <header className="v05-review-header">
        <div><span className="eyebrow">POST-SHIFT TEACHING</span><h1>班后教学</h1><p>从本班亲自处理的案件中沉淀边界，不占用班内处置时间。</p></div>
        <BookOpenText size={34} weight="duotone" aria-hidden="true" />
      </header>
      <section className="v05-teaching-list" aria-label="可教学案件">
        {eligible.length ? eligible.map(({ ticket, lesson }) => {
          const recorded = recordedCaseIds.has(ticket.caseSpec.id);
          return (
            <article className="v05-teaching-case" key={ticket.caseSpec.id}>
              <div className="v05-teaching-copy">
                <span>CASE {ticket.caseSpec.id}</span>
                <h2>{ticket.caseSpec.card.title}</h2>
                <strong>{lesson.title}</strong>
                <p>{lesson.sentence}</p>
              </div>
              {recorded
                ? <div className="v05-teaching-recorded"><CheckCircle size={18} weight="fill" aria-hidden="true" />已写入小本本</div>
                : <button type="button" onClick={() => onTeach(ticket.caseSpec.id)}><BookOpenText size={18} weight="bold" aria-hidden="true" />教会欧拉</button>}
            </article>
          );
        }) : <div className="v05-analysis-empty">本班没有符合条件的教学案件。</div>}
      </section>
      <footer className="v05-review-footer"><button type="button" onClick={onContinue}>{remaining ? "跳过教学，进入后置分析" : "完成教学，进入后置分析"}<ArrowRight size={17} aria-hidden="true" /></button></footer>
    </main>
  );
}

export function PostShiftAnalysisView({ items, onStartNextShift }: {
  readonly items: readonly AnalysisItem[];
  readonly onStartNextShift: () => void;
}) {
  return (
    <main className="v05-shell v04-shell v05-review-shell">
      <header className="v05-review-header">
        <div><span className="eyebrow">POST-SHIFT REVIEW</span><h1>后置分析</h1><p>从本班真实工单中确认原因和下一班调整。</p></div>
        <MagnifyingGlass size={34} weight="duotone" aria-hidden="true" />
      </header>
      <section className="v05-analysis-list" aria-label="本班原因分析">
        {items.length ? items.map((item) => (
          <article key={item.id}>
            <header>
              {item.title.includes("事故") || item.title.includes("越过") ? <WarningCircle size={20} weight="fill" aria-hidden="true" /> : <CheckCircle size={20} weight="duotone" aria-hidden="true" />}
              <div><span>{item.caseId ? `来源工单 ${item.caseId.toUpperCase()}` : `来源事件 ${item.eventId}`}</span><h2>{item.title}</h2></div>
            </header>
            <p>{item.detail}</p>
            <strong>{item.recommendation}</strong>
          </article>
        )) : <div className="v05-analysis-empty">本班没有需要追加的异常分析。</div>}
      </section>
      <footer className="v05-review-footer"><button type="button" onClick={onStartNextShift}>确认调整并开始下一班<ArrowRight size={17} aria-hidden="true" /></button></footer>
    </main>
  );
}
