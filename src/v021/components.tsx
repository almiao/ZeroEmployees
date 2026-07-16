import type { ReactNode } from "react";
import {
  Brain,
  CheckCircle,
  Clock,
  CurrencyCny,
  FileMagnifyingGlass,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";

export type V021Stage =
  | "welcome"
  | "rescue"
  | "rescue-receipt"
  | "teach"
  | "shift-brief"
  | "watch"
  | "shift-run"
  | "audit"
  | "diagnosis"
  | "recovery"
  | "revise"
  | "predict"
  | "prediction-reveal"
  | "reflection"
  | "end";

const GROUPS = [
  { id: "rescue", label: "一起救一单" },
  { id: "teach", label: "留下工作记忆" },
  { id: "shift", label: "让她独立值班" },
  { id: "audit", label: "从结果里查原因" },
  { id: "verify", label: "改完再测一次" },
] as const;

function stageGroup(stage: V021Stage): string {
  if (stage === "rescue" || stage === "rescue-receipt") return "rescue";
  if (stage === "teach") return "teach";
  if (stage === "shift-brief" || stage === "watch" || stage === "shift-run") return "shift";
  if (stage === "audit" || stage === "diagnosis" || stage === "recovery") return "audit";
  if (stage === "revise" || stage === "predict" || stage === "prediction-reveal" || stage === "reflection") return "verify";
  return stage;
}

export function AppFrame({
  stage,
  memory,
  memorySource,
  managerMinutes,
  queueLabel,
  children,
}: {
  stage: V021Stage;
  memory: string;
  memorySource?: string;
  managerMinutes: number;
  queueLabel?: string;
  children: ReactNode;
}) {
  const group = stageGroup(stage);
  const currentIndex = GROUPS.findIndex((item) => item.id === group);

  return (
    <div className="v021-shell">
      <header className="v021-header">
        <div className="v021-brand"><span>零员工公司</span><strong>欧拉的第一班</strong></div>
        <div className="v021-local"><ShieldCheck size={17} weight="fill" aria-hidden="true" />记录只保存在本机</div>
      </header>
      <div className="v021-layout">
        <nav className="v021-rail" aria-label="本班进度">
          <p>{queueLabel ?? "复盘值班"}</p>
          <ol>
            {GROUPS.map((item, index) => {
              const active = item.id === group;
              const complete = currentIndex > index || stage === "end";
              return (
                <li className={active ? "active" : complete ? "complete" : ""} key={item.id}>
                  <span aria-hidden="true">{complete ? <CheckCircle size={19} weight="fill" /> : index + 1}</span>
                  {item.label}
                </li>
              );
            })}
          </ol>
        </nav>
        <main className="v021-main">{children}</main>
        <aside className="v021-vera" aria-label="欧拉当前状态">
          <div className="v021-identity">
            <div className="v021-avatar" aria-hidden="true">欧</div>
            <div><span>数字同事</span><strong>欧拉</strong><small>总想尽快结束眼前的焦虑</small></div>
          </div>
          <section className="v021-memory">
            <div><Brain size={18} weight="duotone" aria-hidden="true" /><span>当前工作记忆</span></div>
            <strong>{memory}</strong>
            {memorySource ? <small>来自 {memorySource}</small> : null}
          </section>
          <section className="v021-resources">
            <div><Clock size={18} aria-hidden="true" /><span>你的经理时间</span><strong>{managerMinutes} 分钟</strong></div>
            <p>盯守和补救会花时间。读完值班转录不收费。</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

export function Kicker({ children }: { children: ReactNode }) {
  return <p className="v021-kicker"><FileMagnifyingGlass size={17} weight="duotone" aria-hidden="true" />{children}</p>;
}

export function PrimaryButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className="v021-button primary" type="button" {...props}>{children}</button>;
}

export function SecondaryButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className="v021-button secondary" type="button" {...props}>{children}</button>;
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
    <div className={`v021-chat${compact ? " compact" : ""}`} aria-label="对话转录">
      {lines.map((line) => (
        <article className={`v021-chat-line ${line.speaker}`} key={line.id}>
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
    <button className={`v021-fact${selected ? " selected" : ""}`} type="button" aria-pressed={selected} disabled={disabled} onClick={onClick}>
      <span>{label}</span><strong>{value}</strong>
    </button>
  );
}

export function OutcomeStrip({
  cash,
  managerMinutes,
  followupWork,
  customerGoal,
}: {
  cash: number;
  managerMinutes: number;
  followupWork: number;
  customerGoal: string;
}) {
  const GoalIcon = customerGoal === "现在达成" ? CheckCircle : WarningCircle;
  return (
    <div className="v021-outcome-strip">
      <div><CurrencyCny size={18} aria-hidden="true" /><span>现金支出</span><strong>¥{cash}</strong></div>
      <div><Clock size={18} aria-hidden="true" /><span>经理时间</span><strong>{managerMinutes} 分钟</strong></div>
      <div><FileMagnifyingGlass size={18} aria-hidden="true" /><span>后续工作</span><strong>{followupWork} 项</strong></div>
      <div><GoalIcon size={18} aria-hidden="true" /><span>客户目标</span><strong>{customerGoal}</strong></div>
    </div>
  );
}

export function Rating({
  label,
  value,
  max = 5,
  left,
  right,
  onChange,
}: {
  label: string;
  value: number;
  max?: number;
  left: string;
  right: string;
  onChange: (value: number) => void;
}) {
  return (
    <fieldset className="v021-rating">
      <legend>{label}</legend>
      <div><span>{left}</span><div>{Array.from({ length: max }, (_, index) => index + 1).map((score) => (
        <label key={score}><input type="radio" name={label} checked={value === score} onChange={() => onChange(score)} /><span>{score}</span></label>
      ))}</div><span>{right}</span></div>
    </fieldset>
  );
}
