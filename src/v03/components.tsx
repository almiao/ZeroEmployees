import { Fragment, type ButtonHTMLAttributes, type ReactNode } from "react";
import {
  ArrowRight,
  BookOpenText,
  CheckCircle,
  ClockCounterClockwise,
  FileMagnifyingGlass,
  GitMerge,
  Notebook,
  ShieldCheck,
  Warning,
} from "@phosphor-icons/react";
import type {
  CaseSimulation,
  KnownFact,
  NotebookBookVersion,
  NotebookPageVersion,
  ScenarioDefinition,
  TranscriptLine,
} from "./types";
import { partitionTranscript } from "./batchReview";

export type V03Stage =
  | "welcome"
  | "coach-a"
  | "lesson-a"
  | "review-one"
  | "coach-b"
  | "lesson-b"
  | "review-two"
  | "merge"
  | "end";

const PROGRESS = [
  { id: "first", label: "教第一单" },
  { id: "first-run", label: "第一次放权" },
  { id: "second", label: "教第二单" },
  { id: "conflict", label: "两页冲突" },
  { id: "third", label: "再次放权" },
] as const;

function stageGroup(stage: V03Stage): string {
  if (["coach-a", "lesson-a"].includes(stage)) return "first";
  if (stage === "review-one") return "first-run";
  if (["coach-b", "lesson-b"].includes(stage)) return "second";
  if (["review-two", "merge"].includes(stage)) return "conflict";
  if (stage === "end") return "third";
  return "first";
}

export function AppFrame({
  stage,
  book,
  runs,
  sourceName,
  openedPageIds,
  onOpenPage,
  children,
}: {
  stage: V03Stage;
  book: NotebookBookVersion;
  runs: readonly CaseSimulation[];
  sourceName: (caseId: string) => string;
  openedPageIds: ReadonlySet<string>;
  onOpenPage: (pageId: string) => void;
  children: ReactNode;
}) {
  const group = stageGroup(stage);
  const current = PROGRESS.findIndex((item) => item.id === group);
  const hasTwoExperienceLineages = new Set(
    Object.values(book.pagesById).map((page) => page.familyId),
  ).size >= 2;
  return (
    <div className="v03-shell">
      <header className="v03-header">
        <div className="v03-brand"><span>零员工公司</span><strong>欧拉的第一班 · V0.3</strong></div>
        <div className="v03-local"><ShieldCheck size={17} weight="fill" />记录只保存在本机</div>
      </header>
      <nav className="v03-progress" aria-label="体验进度">
        {PROGRESS.map((item, index) => (
          <div className={index === current ? "active" : index < current ? "done" : ""} key={item.id}>
            <i>{index < current || stage === "end" ? <CheckCircle size={16} weight="fill" /> : index + 1}</i>
            <span>{item.id === "conflict" && !hasTwoExperienceLineages ? "第二次回顾" : item.label}</span>
          </div>
        ))}
      </nav>
      <div className="v03-layout">
        <main className="v03-main">{children}</main>
        <aside className="v03-side">
          <div className="v03-vera">
            <div className="v03-avatar">欧</div>
            <div><span>你的数字同事</span><strong>欧拉</strong><small>总想尽快结束眼前的焦虑</small></div>
          </div>
          <NotebookBook
            book={book}
            runs={runs}
            sourceName={sourceName}
            openedPageIds={openedPageIds}
            onOpenPage={onOpenPage}
          />
        </aside>
      </div>
    </div>
  );
}

export function NotebookBook({
  book,
  runs,
  sourceName,
  openedPageIds,
  onOpenPage,
  standalone = false,
}: {
  book: NotebookBookVersion;
  runs: readonly CaseSimulation[];
  sourceName: (caseId: string) => string;
  openedPageIds: ReadonlySet<string>;
  onOpenPage: (pageId: string) => void;
  standalone?: boolean;
}) {
  const pages = book.activePageIds.map((pageId) => book.pagesById[pageId]).filter(Boolean);
  return (
    <section className={`v03-book${standalone ? " standalone" : ""}`} aria-label="欧拉的小本本">
      <div className="v03-book-head"><Notebook size={19} weight="duotone" /><strong>欧拉的小本本</strong><span>{pages.length} 页常用经验</span></div>
      {pages.length === 0 ? (
        <div className="v03-blank"><BookOpenText size={28} weight="duotone" /><strong>还没有常用经验</strong><p>实时辅导后，欧拉会先说她学到了什么。</p></div>
      ) : pages.map((page) => (
        <NotebookPage
          key={page.id}
          page={page}
          runs={runs}
          sourceName={sourceName}
          opened={openedPageIds.has(page.id)}
          onOpen={() => onOpenPage(page.id)}
        />
      ))}
    </section>
  );
}

function NotebookPage({
  page,
  runs,
  sourceName,
  opened,
  onOpen,
}: {
  page: NotebookPageVersion;
  runs: readonly CaseSimulation[];
  sourceName: (caseId: string) => string;
  opened: boolean;
  onOpen: () => void;
}) {
  const uses = runs.filter((run) =>
    run.decision.trace.candidatePages.some((candidate) => candidate.pageId === page.id)
  );
  return (
    <article className={`v03-page-card${opened ? " opened" : ""}`}>
      <button className="v03-page-toggle" type="button" onClick={onOpen} aria-expanded={opened}>
        <span>{page.parentPageIds.length === 2 ? <GitMerge size={16} /> : <BookOpenText size={16} />}{page.sourceCaseIds.map(sourceName).join(" + ")}</span>
        <strong>{page.sentence}</strong>
      </button>
      {opened ? (
        <div className="v03-page-detail">
          {page.notes.length ? <div className="v03-notes">{page.notes.map((note) => <p key={note.id}><strong>{note.sentence}</strong><small>来自 {sourceName(note.sourceCaseId)}</small></p>)}</div> : <p className="v03-muted">页下还没有补充。</p>}
          <div className="v03-uses"><span>她想起过 {uses.length} 次</span>{uses.slice(-4).map((run) => <p key={`${page.id}-${run.scenarioId}`}><strong>{run.customer}</strong><small>{run.outcome.summary}</small></p>)}</div>
        </div>
      ) : null}
    </article>
  );
}

export function Kicker({ children }: { children: ReactNode }) {
  return <p className="v03-kicker"><FileMagnifyingGlass size={17} weight="duotone" />{children}</p>;
}

export function PrimaryButton({ children, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={`v03-button primary ${className}`.trim()} type="button" {...props}>{children}</button>;
}

export function SecondaryButton({ children, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={`v03-button secondary ${className}`.trim()} type="button" {...props}>{children}</button>;
}

export function DangerButton({ children, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={`v03-button danger ${className}`.trim()} type="button" {...props}>{children}</button>;
}

export function ConversationThread({
  lines,
  renderEulerLine,
}: {
  lines: readonly TranscriptLine[];
  renderEulerLine?: (line: TranscriptLine) => ReactNode;
}) {
  const conversation = partitionTranscript(lines).conversation;
  return <section className="v03-conversation" aria-labelledby="v03-conversation-heading">
    <h2 id="v03-conversation-heading">客户与欧拉的完整对话</h2>
    <div className="v03-chat">
      {conversation.map((line) => (
        <Fragment key={line.id}>
          {line.speaker === "vera" && renderEulerLine ? renderEulerLine(line) : (
            <article className={`v03-chat-line ${line.speaker}`}>
              <span>{line.speaker === "customer" ? "客户" : "欧拉"}</span>
              <p>{line.text}</p>
            </article>
          )}
        </Fragment>
      ))}
    </div>
  </section>;
}

export function FactChoice({ fact, selected, onClick }: { fact: KnownFact; selected: boolean; onClick: () => void }) {
  return <button className={`v03-fact${selected ? " selected" : ""}`} type="button" onClick={onClick} aria-pressed={selected}>
    <span>{fact.source === "customer" ? "客户原话" : fact.source === "warehouse" ? "仓库" : fact.source === "device" ? "设备" : "记录"}</span>
    <strong>{fact.visibleText}</strong>
  </button>;
}

export function OutcomeStrip({ run }: { run: CaseSimulation }) {
  const followup = run.outcome.consequences.followupWork > 0 ? "仍需跟进" : "无需跟进";
  const customerGoal = run.outcome.consequences.customerGoal === "met"
    ? "已达成"
    : run.outcome.consequences.customerGoal === "partial"
      ? "部分达成"
      : "尚未达成";
  return <div className="v03-outcome">
    <div><ClockCounterClockwise size={18} /><span>后续</span><strong>{followup}</strong></div>
    <div>{run.outcome.consequences.factsResolved ? <CheckCircle size={18} /> : <Warning size={18} />}<span>客户目标</span><strong>{customerGoal}</strong></div>
  </div>;
}

export function CaseFileChoice({
  scenario,
  run,
  selected,
  disabled = false,
  onClick,
}: {
  scenario: ScenarioDefinition;
  run: CaseSimulation;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return <button className={`v03-case-choice${selected ? " selected" : ""}`} type="button" disabled={disabled} onClick={onClick} aria-pressed={selected}>
    <span>{scenario.customer}</span><strong>{scenario.title}</strong><small>{disabled ? "先打开完整记录" : run.outcome.summary}</small>
  </button>;
}

export function NextIcon() {
  return <ArrowRight size={18} />;
}
