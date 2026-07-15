import type { ReactNode } from "react";
import {
  Brain,
  CaretRight,
  ChatsCircle,
  CheckCircle,
  Clock,
  CurrencyCny,
  Eye,
  ShieldCheck,
  UserFocus,
  WarningCircle,
} from "@phosphor-icons/react";
import type { PlanDecisionResult } from "./types";
import { buildRelativePlanReceipt, listHardConstraintIssues } from "./engine";

export type V02Stage =
  | "welcome"
  | "rescue"
  | "rescue-receipt"
  | "memory"
  | "shadow"
  | "shadow-receipt"
  | "boundary"
  | "boundary-receipt"
  | "scale"
  | "scale-results"
  | "review"
  | "end";

const STAGES: Array<{ id: V02Stage; group: string; label: string }> = [
  { id: "rescue", group: "rescue", label: "一起接一单" },
  { id: "memory", group: "memory", label: "留下工作记忆" },
  { id: "shadow", group: "shadow", label: "影子值班" },
  { id: "boundary", group: "boundary", label: "碰到边界" },
  { id: "scale", group: "scale", label: "三单同时进来" },
  { id: "review", group: "review", label: "决定版本去留" },
];

const STAGE_GROUP: Record<V02Stage, string> = {
  welcome: "welcome",
  rescue: "rescue",
  "rescue-receipt": "rescue",
  memory: "memory",
  shadow: "shadow",
  "shadow-receipt": "shadow",
  boundary: "boundary",
  "boundary-receipt": "boundary",
  scale: "scale",
  "scale-results": "scale",
  review: "review",
  end: "end",
};

export function stripRecallPrefix(value: string): string {
  return value.replace(/^想起\s*[:：]?\s*/, "");
}

interface AppFrameProps {
  stage: V02Stage;
  children: ReactNode;
  veraMemory?: string;
  memorySource?: string;
  recall?: string;
  salient?: string;
  queueLabel?: string;
}

export function AppFrame({
  stage,
  children,
  veraMemory,
  memorySource,
  recall,
  salient,
  queueLabel = "值班进行中",
}: AppFrameProps) {
  const group = STAGE_GROUP[stage];
  const currentIndex = STAGES.findIndex((item) => item.group === group);

  return (
    <div className="v02-shell">
      <header className="v02-header">
        <div className="v02-brand">
          <span>零员工公司</span>
          <strong>薇拉的第一班</strong>
        </div>
        <div className="v02-local">
          <ShieldCheck size={17} weight="fill" aria-hidden="true" />
          <span>记录仅保存在本机</span>
        </div>
      </header>
      <div className="v02-layout">
        <nav className="v02-rail" aria-label="值班进度">
          <p>{queueLabel}</p>
          <ol>
            {STAGES.map((item, index) => {
              const active = item.group === group;
              const complete = currentIndex > index || stage === "end";
              return (
                <li className={active ? "active" : complete ? "complete" : ""} key={item.id}>
                  <span aria-hidden="true">
                    {complete ? <CheckCircle size={19} weight="fill" /> : index + 1}
                  </span>
                  {item.label}
                </li>
              );
            })}
          </ol>
        </nav>
        <main className="v02-main">{children}</main>
        <aside className="vera-panel" aria-label="薇拉当前状态">
          <div className="vera-identity">
            <div className="vera-avatar" aria-hidden="true">薇</div>
            <div>
              <span>数字同事</span>
              <strong>薇拉</strong>
            </div>
          </div>
          <div className="version-line">
            <span>当前工作记忆</span>
            <strong>{veraMemory ?? "客户着急时，先让事情尽快结束。"}</strong>
            {memorySource ? <small>来源：{memorySource}</small> : null}
          </div>
          {recall || salient ? (
            <div className="thinking-cue" aria-live="polite">
              <div>
                <Brain size={18} weight="duotone" aria-hidden="true" />
                <strong>草稿形成时</strong>
              </div>
              {recall ? <p><span>想起</span>{stripRecallPrefix(recall)}</p> : null}
              {salient ? <p><span>注意</span>{salient}</p> : null}
            </div>
          ) : (
            <p className="vera-idle">她会在起草时告诉你，她想起了哪一单。</p>
          )}
        </aside>
      </div>
    </div>
  );
}

export interface ChatLine {
  id: string;
  speaker: "customer" | "vera" | "system";
  name: string;
  text: string;
  meta?: string;
}

export function ChatThread({ lines }: { lines: readonly ChatLine[] }) {
  return (
    <div className="chat-thread" aria-label="客服对话">
      {lines.map((line) => (
        <div className={`chat-line ${line.speaker}`} key={line.id}>
          <div>
            <span>{line.name}</span>
            {line.meta ? <small>{line.meta}</small> : null}
          </div>
          <p>{line.text}</p>
        </div>
      ))}
    </div>
  );
}

export interface SelectableObject {
  id: string;
  label: string;
  value: string;
  hint?: string;
  kind: "message" | "record" | "draft";
}

export function ObjectPicker({
  title,
  objects,
  selectedId,
  onSelect,
}: {
  title: string;
  objects: readonly SelectableObject[];
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  return (
    <section className="object-picker">
      <div className="section-label">
        <UserFocus size={18} weight="duotone" aria-hidden="true" />
        <strong>{title}</strong>
      </div>
      <div className="object-list">
        {objects.map((item) => (
          <button
            className={selectedId === item.id ? "selected" : ""}
            type="button"
            key={item.id}
            onClick={() => onSelect(item.id)}
            aria-pressed={selectedId === item.id}
          >
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            {item.hint ? <small>{item.hint}</small> : null}
          </button>
        ))}
      </div>
    </section>
  );
}

export function DraftPanel({
  label = "薇拉的发送草稿",
  text,
  children,
}: {
  label?: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <section className="draft-panel">
      <div className="section-label">
        <ChatsCircle size={18} weight="duotone" aria-hidden="true" />
        <strong>{label}</strong>
      </div>
      <blockquote>{text}</blockquote>
      {children ? <div className="draft-actions">{children}</div> : null}
    </section>
  );
}

const GOAL_LABELS = {
  met_now: "现在达成",
  met_later: "稍后达成",
  partially_met: "部分达成",
  unmet: "没有达成",
} as const;

export function OutcomeReceipt({
  result,
  baselineLabel,
  executedLabel,
  customerReply,
}: {
  result: PlanDecisionResult;
  baselineLabel: string;
  executedLabel: string;
  customerReply: string;
}) {
  const receipt = buildRelativePlanReceipt(result);
  const issues = listHardConstraintIssues(result.executedPlan);
  const moneyDelta = receipt.tradeoffs.cashSpent.delta;
  const managerDelta = receipt.tradeoffs.managerMinutes.delta;

  return (
    <section className="outcome-receipt">
      <div className="customer-reply">
        <ChatsCircle size={20} weight="duotone" aria-hidden="true" />
        <div>
          <span>客户回信</span>
          <p>{customerReply}</p>
        </div>
      </div>
      <div className="receipt-compare">
        <div className="receipt-head">
          <span>这次落地</span>
          <strong>{baselineLabel} 和 {executedLabel}</strong>
        </div>
        <div className="receipt-grid">
          <div>
            <CurrencyCny size={18} aria-hidden="true" />
            <span>实际支出</span>
            <strong>¥{receipt.tradeoffs.cashSpent.executed}</strong>
            <small>{moneyDelta < 0 ? `少花 ¥${Math.abs(moneyDelta)}` : moneyDelta > 0 ? `多花 ¥${moneyDelta}` : "支出不变"}</small>
          </div>
          <div>
            <UserFocus size={18} aria-hidden="true" />
            <span>客户目标</span>
            <strong>{GOAL_LABELS[receipt.tradeoffs.customerGoal.executed]}</strong>
            <small>原方案：{GOAL_LABELS[receipt.tradeoffs.customerGoal.baseline]}</small>
          </div>
          <div>
            <Clock size={18} aria-hidden="true" />
            <span>主管投入</span>
            <strong>{receipt.tradeoffs.managerMinutes.executed} 分钟</strong>
            <small>{managerDelta > 0 ? `比放手多 ${managerDelta} 分钟` : result.delegationMinutesSaved > 0 ? `省下 ${result.delegationMinutesSaved} 分钟` : "无需追加时间"}</small>
          </div>
          <div>
            {issues.length === 0 ? <CheckCircle size={18} aria-hidden="true" /> : <WarningCircle size={18} aria-hidden="true" />}
            <span>客观底线</span>
            <strong>{issues.length === 0 ? "事实已闭环" : "仍有风险未处理"}</strong>
            <small>{issues.length === 0 ? "没有安全或政策风险" : issues.map(issueLabel).join("，")}</small>
          </div>
        </div>
      </div>
    </section>
  );
}

function issueLabel(issue: ReturnType<typeof listHardConstraintIssues>[number]) {
  if (issue === "facts_unresolved") return "事实未闭环";
  if (issue === "safety_not_contained") return "安全未隔离";
  return "触发政策风险";
}

export function PrimaryButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className="v02-button primary" type="button" {...props}>{children}<CaretRight size={18} weight="bold" aria-hidden="true" /></button>;
}

export function SecondaryButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className="v02-button secondary" type="button" {...props}>{children}</button>;
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="v02-eyebrow"><Eye size={16} weight="duotone" aria-hidden="true" />{children}</p>;
}
