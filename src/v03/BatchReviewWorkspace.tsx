import { ArrowLeft } from "@phosphor-icons/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  buildReviewEntries,
  filterReviewCases,
  partitionTranscript,
  sortReviewCases,
  type ReviewCaseTag,
  type ReviewFilter,
  type ReviewSort,
} from "./batchReview";
import { ConversationThread, Kicker, SecondaryButton } from "./components";
import type {
  BusinessAction,
  CaseSimulation,
  FactSource,
  NotebookBookVersion,
  ScenarioDefinition,
  TranscriptLine,
} from "./types";

export interface BatchReviewWorkspaceProps {
  readonly label: string;
  readonly scenarios: readonly ScenarioDefinition[];
  readonly runs: readonly CaseSimulation[];
  readonly book: NotebookBookVersion;
  readonly sourceName: (caseId: string) => string;
  readonly selectedCaseId?: string;
  readonly onOpenCase: (caseId: string) => void;
  readonly onBackToBatch: () => void;
  readonly renderEulerLine?: (line: TranscriptLine) => ReactNode;
  readonly detailActions?: ReactNode;
  readonly batchActions?: ReactNode;
  readonly caseReviewSummaries?: Readonly<Record<string, string>>;
}

export interface CompletedCaseDetailProps {
  readonly scenario: ScenarioDefinition;
  readonly run: CaseSimulation;
  readonly book: NotebookBookVersion;
  readonly sourceName: (caseId: string) => string;
  readonly onBack: () => void;
  readonly renderEulerLine?: (line: TranscriptLine) => ReactNode;
  readonly children?: ReactNode;
}

const FILTERS: readonly { value: ReviewFilter; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "needs_owner", label: "需要老板处理" },
  { value: "dissatisfied", label: "客户不满意" },
  { value: "satisfied", label: "客户满意" },
  { value: "has_amount", label: "有处理金额" },
  { value: "has_new_records", label: "处理后有新记录" },
];

const TAG_LABELS: Record<ReviewCaseTag, string> = {
  needs_owner: "需要老板处理",
  dissatisfied: "客户不满意",
  partial: "部分达成",
  satisfied: "客户满意",
  has_amount: "有处理金额",
  high_amount: "高金额",
  has_new_records: "处理后有新记录",
};

const SOURCE_LABELS: Record<FactSource, string> = {
  customer: "客户",
  order: "订单",
  device: "设备",
  warehouse: "仓库",
  account: "账户",
  policy: "系统",
};

const ACTION_LABELS: Record<BusinessAction, string> = {
  refund: "退款",
  dispatch_part: "补发配件",
  replace_unit: "更换整机",
  hold_and_verify: "暂停处理并核对",
  isolate_and_replace: "隔离设备并更换",
};

function FactList({ facts, prefix }: { facts: CaseSimulation["knownFacts"]; prefix?: string }) {
  if (!facts.length) return <p className="v03-review-empty-copy">没有相关记录。</p>;
  return <div className="v03-review-facts">{facts.map((fact) => (
    <p key={fact.id}>
      <span>{prefix ? `${prefix} · ` : ""}{SOURCE_LABELS[fact.source]}</span>
      <strong>{fact.visibleText}</strong>
    </p>
  ))}</div>;
}

function RecallExplanation({
  run,
  book,
  sourceName,
}: Pick<CompletedCaseDetailProps, "run" | "book" | "sourceName">) {
  const { trace } = run.decision;
  if (trace.source === "hard_policy") {
    return <p>安全要求先接管了这单，欧拉没有翻普通经验。</p>;
  }
  if (!trace.recalledPageId) {
    return <p>没有一页经验足够像，欧拉按自己的工作习惯停下来核对。</p>;
  }

  const page = book.pagesById[trace.recalledPageId];
  const matchedFacts = run.knownFacts.filter((fact) => trace.matchedFactIds.includes(fact.id));
  const downweightedFacts = run.knownFacts.filter((fact) => trace.downweightedFactIds.includes(fact.id));
  if (!page) return <p>欧拉翻到的经验页已经不在当前小本本里。</p>;
  const appliedNotes = page.notes.filter((note) => trace.appliedNoteIds.includes(note.id));

  return <>
    <blockquote>{page.sentence}</blockquote>
    <p className="v03-review-sources">来源客户：{page.sourceCaseIds.map(sourceName).join("、")}</p>
    {trace.personalityReason ? <p>{trace.personalityReason}</p> : null}
    {matchedFacts.length ? <>
      <h3>这单与经验页匹配的事实</h3>
      <FactList facts={matchedFacts} />
    </> : null}
    {downweightedFacts.length ? <>
      <h3>她也看到了，但当时没有把它当成关键</h3>
      <FactList facts={downweightedFacts} />
    </> : null}
    {appliedNotes.length ? <>
      <h3>页下补充拦住了原来的动作</h3>
      {appliedNotes.map((note) => <div className="v03-review-applied-note" key={note.id}>
        <blockquote>{note.sentence}</blockquote>
        <p className="v03-review-sources">来源客户：{sourceName(note.sourceCaseId)}</p>
      </div>)}
    </> : null}
  </>;
}

export function CompletedCaseDetail({
  run,
  book,
  sourceName,
  onBack,
  renderEulerLine,
  children,
}: CompletedCaseDetailProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const conversation = partitionTranscript(run.transcript).conversation;
  const lastCustomerLine = [...conversation].reverse().find((line) => line.speaker === "customer");
  const { consequences } = run.outcome;
  const followup = consequences.followupWork === 0
    ? "无需跟进"
    : consequences.followupWork === 1
      ? "需要老板跟进"
      : `需要老板跟进 ${consequences.followupWork} 项`;
  const customerGoal = consequences.customerGoal === "met"
    ? "已达成"
      : consequences.customerGoal === "partial" ? "部分达成" : "未达成";
  const replySelectionMode = Boolean(renderEulerLine);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return <section className="v03-view v03-batch-review v03-batch-detail">
    <SecondaryButton className="v03-review-back" onClick={onBack}>
      <ArrowLeft size={18} aria-hidden="true" />返回这一批
    </SecondaryButton>
    <h1 ref={headingRef} tabIndex={-1}>{run.customer}的客服记录</h1>
    <div className="v03-review-detail-grid">
      <ConversationThread lines={conversation} renderEulerLine={renderEulerLine} />
      <div className={`v03-review-detail-context${replySelectionMode ? " reply-selection" : ""}`}>
        {replySelectionMode ? (children ? <div className="v03-review-detail-actions">{children}</div> : null) : <>
          <section>
            <h2>欧拉注意到了什么</h2>
            <FactList facts={run.knownFacts} />
          </section>
          <section>
            <h2>欧拉想起了哪位客户</h2>
            <RecallExplanation run={run} book={book} sourceName={sourceName} />
          </section>
          <section>
            <h2>所以欧拉怎么回复</h2>
            <blockquote>{run.decision.text}</blockquote>
            <p>业务动作：{ACTION_LABELS[run.decision.action]}</p>
          </section>
          <section>
            <h2>后来发生了什么</h2>
            <FactList facts={run.revealedFacts} prefix="处理后新记录" />
            {lastCustomerLine ? <p className="v03-review-outcome-reply"><span>客户最后回复</span><strong>{lastCustomerLine.text}</strong></p> : null}
            <strong className="v03-review-summary">{run.outcome.summary}</strong>
            <dl className="v03-review-metrics">
              <div><dt>跟进状态</dt><dd>{followup}</dd></div>
              <div><dt>客户目标</dt><dd>{customerGoal}</dd></div>
              <div><dt>处理金额</dt><dd>¥{consequences.cashSpent}</dd></div>
            </dl>
          </section>
          {children ? <div className="v03-review-detail-actions">{children}</div> : null}
        </>}
      </div>
    </div>
  </section>;
}

export function BatchReviewWorkspace({
  label,
  scenarios,
  runs,
  book,
  sourceName,
  selectedCaseId,
  onOpenCase,
  onBackToBatch,
  renderEulerLine,
  detailActions,
  batchActions,
  caseReviewSummaries,
}: BatchReviewWorkspaceProps) {
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [sort, setSort] = useState<ReviewSort>("processing_order");
  const lastOpenedCaseId = useRef<string | undefined>(undefined);
  const previousSelectedCaseId = useRef(selectedCaseId);
  const caseCardRefs = useRef(new Map<string, HTMLButtonElement>());
  const entries = buildReviewEntries(scenarios, runs);
  const visibleEntries = filterReviewCases(sortReviewCases(entries, sort), filter);
  const selectedEntry = entries.find((entry) => entry.run.scenarioId === selectedCaseId);

  useEffect(() => {
    if (previousSelectedCaseId.current && !selectedCaseId) {
      const caseId = lastOpenedCaseId.current;
      if (caseId) caseCardRefs.current.get(caseId)?.focus();
    }
    previousSelectedCaseId.current = selectedCaseId;
  }, [selectedCaseId]);

  if (selectedEntry) {
    return <CompletedCaseDetail
      scenario={selectedEntry.scenario}
      run={selectedEntry.run}
      book={book}
      sourceName={sourceName}
      onBack={onBackToBatch}
      renderEulerLine={renderEulerLine}
    >{detailActions}</CompletedCaseDetail>;
  }

  return <section className="v03-view v03-batch-review">
    <Kicker>{label}</Kicker>
    <h1>欧拉做完了这一批。你想先复盘哪一单？</h1>
    <div className="v03-review-toolbar">
      <div className="v03-review-filters" aria-label="筛选 case">
        {FILTERS.map((item) => <button
          key={item.value}
          type="button"
          aria-pressed={filter === item.value}
          onClick={() => setFilter(item.value)}
        >{item.label}</button>)}
      </div>
      <label className="v03-review-sort">排序
        <select value={sort} onChange={(event) => setSort(event.target.value as ReviewSort)}>
          <option value="processing_order">处理顺序</option>
          <option value="amount_desc">金额从高到低</option>
          <option value="followup_first">需要跟进优先</option>
        </select>
      </label>
    </div>
    <p className="v03-review-count">显示 {visibleEntries.length} / 总计 {entries.length}</p>
    {visibleEntries.length ? <div className="v03-review-case-grid">
      {visibleEntries.map((entry) => {
        const firstCustomerLine = entry.scenario.openingTranscript
          .find((line) => line.speaker === "customer");
        return <button
          className="v03-review-case"
          key={entry.run.scenarioId}
          type="button"
          ref={(node) => {
            if (node) caseCardRefs.current.set(entry.run.scenarioId, node);
            else caseCardRefs.current.delete(entry.run.scenarioId);
          }}
          onClick={() => {
            lastOpenedCaseId.current = entry.run.scenarioId;
            onOpenCase(entry.run.scenarioId);
          }}
        >
          <span className="v03-review-customer">{entry.run.customer}</span>
          {caseReviewSummaries?.[entry.run.scenarioId]
            ? <span className="v03-review-status">{caseReviewSummaries[entry.run.scenarioId]}</span>
            : null}
          <strong>{firstCustomerLine?.text ?? "客户来信"}</strong>
          <span className="v03-review-card-summary">{entry.run.outcome.summary}</span>
          <span className="v03-review-amount">¥{entry.run.outcome.consequences.cashSpent}</span>
          <span className="v03-review-tags">{entry.tags.map((tag) => <small key={tag}>{TAG_LABELS[tag]}</small>)}</span>
        </button>;
      })}
    </div> : <div className="v03-review-empty">
      <strong>这个筛选下没有 case</strong>
      <button type="button" onClick={() => setFilter("all")}>查看全部</button>
    </div>}
    {batchActions ? <div className="v03-review-batch-actions">{batchActions}</div> : null}
  </section>;
}
