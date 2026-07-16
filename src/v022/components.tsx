import type { ReactNode } from "react";
import {
  BookOpenText,
  CheckCircle,
  Clock,
  CurrencyCny,
  FileMagnifyingGlass,
  Notebook,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";

export type V022Stage =
  | "welcome"
  | "rescue"
  | "rescue-receipt"
  | "lesson"
  | "shift-brief"
  | "shift-run"
  | "audit"
  | "annotate"
  | "reflection"
  | "holdout"
  | "holdout-reveal"
  | "end";

export interface NotebookNoteView {
  id: string;
  sentence: string;
  source: string;
}

export interface NotebookUseView {
  id: string;
  customer: string;
  result: string;
  tone: "good" | "open" | "neutral";
}

export interface NotebookPageView {
  sentence: string;
  source: string;
  scopeLabel: string;
  notes: readonly NotebookNoteView[];
  uses: readonly NotebookUseView[];
}

const GROUPS = [
  { id: "rescue", label: "一起救一单" },
  { id: "lesson", label: "记下一页" },
  { id: "shift", label: "让她自己做" },
  { id: "audit", label: "从事故补一句" },
  { id: "verify", label: "预测下一单" },
] as const;

function stageGroup(stage: V022Stage): string {
  if (stage === "rescue" || stage === "rescue-receipt") return "rescue";
  if (stage === "lesson") return "lesson";
  if (stage === "shift-brief" || stage === "shift-run") return "shift";
  if (stage === "audit" || stage === "annotate") return "audit";
  if (["reflection", "holdout", "holdout-reveal"].includes(stage)) return "verify";
  return stage;
}

export function AppFrame({
  stage,
  page,
  managerMinutes,
  queueLabel,
  children,
}: {
  stage: V022Stage;
  page: NotebookPageView | null;
  managerMinutes: number;
  queueLabel?: string;
  children: ReactNode;
}) {
  const group = stageGroup(stage);
  const currentIndex = GROUPS.findIndex((item) => item.id === group);

  return (
    <div className="v022-shell">
      <header className="v022-header">
        <div className="v022-brand"><span>零员工公司</span><strong>欧拉的第一班</strong></div>
        <div className="v022-local"><ShieldCheck size={17} weight="fill" aria-hidden="true" />记录只保存在本机</div>
      </header>
      <nav className="v022-progress" aria-label="本班进度">
        <span>{queueLabel ?? "第一班"}</span>
        <ol>
          {GROUPS.map((item, index) => {
            const active = item.id === group;
            const complete = currentIndex > index || stage === "end";
            return (
              <li className={active ? "active" : complete ? "complete" : ""} key={item.id}>
                <i aria-hidden="true">{complete ? <CheckCircle size={17} weight="fill" /> : index + 1}</i>
                {item.label}
              </li>
            );
          })}
        </ol>
      </nav>
      <div className="v022-layout">
        <main className="v022-main">{children}</main>
        <aside className="v022-side" aria-label="欧拉的小本子">
          <div className="v022-vera">
            <div className="v022-avatar" aria-hidden="true">欧</div>
            <div><span>你的数字同事</span><strong>欧拉</strong><small>总想尽快结束眼前的焦虑</small></div>
          </div>
          <NotebookPage page={page} />
          <div className="v022-time"><Clock size={18} aria-hidden="true" /><span>经理时间</span><strong>{managerMinutes} 分钟</strong></div>
        </aside>
      </div>
    </div>
  );
}

export function NotebookPage({ page, standalone = false }: { page: NotebookPageView | null; standalone?: boolean }) {
  return (
    <section className={`v022-notebook${standalone ? " standalone" : ""}`} aria-label="经验页">
      <div className="v022-paper-head"><Notebook size={18} weight="duotone" aria-hidden="true" /><span>欧拉的小本子</span></div>
      {page ? (
        <>
          <blockquote>{page.sentence}</blockquote>
          <div className="v022-paper-meta"><span>从 {page.source} 学到</span><span>{page.scopeLabel}</span></div>
          {page.notes.length ? (
            <div className="v022-margin-notes" aria-label="事故补充">
              {page.notes.map((note) => <p key={note.id}><strong>{note.sentence}</strong><small>{note.source}</small></p>)}
            </div>
          ) : <p className="v022-empty-line">页下还没有补充。</p>}
          {page.uses.length ? (
            <details className="v022-ledger">
              <summary>她翻过 {page.uses.length} 次</summary>
              <div>{page.uses.map((use) => <p className={use.tone} key={use.id}><strong>{use.customer}</strong><span>{use.result}</span></p>)}</div>
            </details>
          ) : <p className="v022-paper-foot">还没有在别的客户身上用过。</p>}
        </>
      ) : (
        <div className="v022-blank-page">
          <BookOpenText size={30} weight="duotone" aria-hidden="true" />
          <strong>第一页还是空的</strong>
          <p>救下林茉后，欧拉会先说她学到了什么。</p>
        </div>
      )}
    </section>
  );
}

export function Kicker({ children }: { children: ReactNode }) {
  return <p className="v022-kicker"><FileMagnifyingGlass size={17} weight="duotone" aria-hidden="true" />{children}</p>;
}

export function PrimaryButton({ children, className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={`v022-button primary ${className}`.trim()} type="button" {...props}>{children}</button>;
}

export function SecondaryButton({ children, className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={`v022-button secondary ${className}`.trim()} type="button" {...props}>{children}</button>;
}

export interface ChatLine {
  id: string;
  speaker: "customer" | "vera" | "record" | "manager";
  name: string;
  text: string;
  meta?: string;
}

export function ChatThread({ lines, compact = false }: { lines: readonly ChatLine[]; compact?: boolean }) {
  return (
    <div className={`v022-chat${compact ? " compact" : ""}`} aria-label="对话转录">
      {lines.map((line) => (
        <article className={`v022-chat-line ${line.speaker}`} key={line.id}>
          <div><strong>{line.name}</strong>{line.meta ? <small>{line.meta}</small> : null}</div>
          <p>{line.text}</p>
        </article>
      ))}
    </div>
  );
}

export function FactButton({
  label,
  value,
  selected,
  disabled,
  onClick,
}: {
  label: string;
  value: string;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button className={`v022-fact${selected ? " selected" : ""}`} type="button" aria-pressed={selected} disabled={disabled} onClick={onClick}>
      <span>{label}</span><strong>{value}</strong>
    </button>
  );
}

export function OutcomeStrip({ cash, managerMinutes, followupWork, customerGoal }: {
  cash: number;
  managerMinutes: number;
  followupWork: number;
  customerGoal: string;
}) {
  const GoalIcon = customerGoal === "现在达成" ? CheckCircle : WarningCircle;
  return (
    <div className="v022-outcome-strip">
      <div><CurrencyCny size={18} aria-hidden="true" /><span>现金支出</span><strong>¥{cash}</strong></div>
      <div><Clock size={18} aria-hidden="true" /><span>经理时间</span><strong>{managerMinutes} 分钟</strong></div>
      <div><FileMagnifyingGlass size={18} aria-hidden="true" /><span>后续工作</span><strong>{followupWork} 项</strong></div>
      <div><GoalIcon size={18} aria-hidden="true" /><span>客户目标</span><strong>{customerGoal}</strong></div>
    </div>
  );
}

export function Rating({ label, value, max = 5, left, right, onChange }: {
  label: string;
  value: number;
  max?: number;
  left: string;
  right: string;
  onChange: (value: number) => void;
}) {
  return (
    <fieldset className="v022-rating">
      <legend>{label}</legend>
      <div><span>{left}</span><div>{Array.from({ length: max }, (_, index) => index + 1).map((score) => (
        <label key={score}><input type="radio" name={label} checked={value === score} onChange={() => onChange(score)} /><span>{score}</span></label>
      ))}</div><span>{right}</span></div>
    </fieldset>
  );
}
