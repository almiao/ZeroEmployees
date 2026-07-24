import { ArrowRight, BookOpenText, Brain, Sparkle } from "@phosphor-icons/react";
import { CustomerServiceChat, type CustomerServiceComposer } from "../shared/aftersales/CustomerServiceChat";
import { VerificationWorkbench, type WorkbenchTab } from "../shared/aftersales/VerificationWorkbench";
import type { VerificationState } from "../shared/aftersales/verification";
import { standardOrderOperations } from "../shared/aftersales/orderOperations";
import { ACTION_LABELS } from "./content";
import type { PlaybookPage, ShiftTicket } from "./types";
import type { OwnerWorkflowState } from "./ownerWorkflow";
import { useEffect, useState } from "react";
import type { AftersalesAction } from "../shared/caseSpec/types";

export function OwnerWorkbench({
  ticket,
  workflow,
  playbook,
  aiLoading,
  aiError,
  customerAiLoading,
  customerAiError,
  composerValue,
  onComposerChange,
  onSubmitReply,
  onVerificationChange,
  onAskEuler,
  onRetryCustomer,
  onSelectAction,
  selectedAction,
  onExecuteOperation,
}: {
  readonly ticket: ShiftTicket;
  readonly workflow: OwnerWorkflowState;
  readonly playbook: readonly PlaybookPage[];
  readonly aiLoading: boolean;
  readonly aiError: string | null;
  readonly customerAiLoading: boolean;
  readonly customerAiError: string | null;
  readonly composerValue: string;
  readonly onComposerChange: (value: string) => void;
  readonly onSubmitReply: (value: string) => void;
  readonly onVerificationChange: (updater: (current: VerificationState) => VerificationState) => void;
  readonly onAskEuler: (feedback?: string, previousReply?: string) => void;
  readonly onRetryCustomer: () => void;
  readonly onSelectAction: (action: AftersalesAction) => void;
  readonly selectedAction: AftersalesAction | null;
  readonly onExecuteOperation: () => void;
}) {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("assistant");
  useEffect(() => setActiveTab("assistant"), [ticket.caseSpec.id]);
  const caseSpec = ticket.caseSpec;
  const suggestion = workflow.suggestion;
  const citedPages = suggestion
    ? playbook.filter((page) => suggestion.citedPlaybookPageIds.includes(page.id))
    : [];
  const operations = standardOrderOperations({
    caseSpec,
    selectedAction,
    getAvailability: () => ({
      allowed: ticket.status !== "completed" && ticket.status !== "decision_frozen",
      reason: ticket.status === "decision_frozen" ? "处置动作已经冻结" : ticket.status === "completed" ? "工单已经完成" : null,
    }),
    onSelect: onSelectAction,
  });
  const composer: CustomerServiceComposer = {
    value: composerValue,
    placeholder: "输入本轮要发给客户的回复…",
    disabled: ticket.status === "completed" || ticket.status === "decision_frozen" || customerAiLoading || aiLoading,
    error: customerAiError,
    retryLabel: "重新生成客户回复",
    onRetry: customerAiError ? onRetryCustomer : undefined,
    onChange: onComposerChange,
    onSubmit: onSubmitReply,
  };
  const suggestedReplies = suggestion
    ? [{
      reply: suggestion.replyDraft,
      purpose: suggestion.replyPurpose,
    }]
    : [];
  const assistantSummary = aiError ? (
    <div className="v05-ai-error" role="alert">
      <span>{aiError}</span>
      <button type="button" onClick={() => onAskEuler()}>重试 DeepSeek</button>
    </div>
  ) : suggestion ? (
    <section className="v05-ai-brief" aria-label="欧拉本轮建议" aria-live="polite">
      <header>
        <span>DeepSeek 实时建议</span>
        <small>{suggestion.model}</small>
      </header>
      <div className="v05-next-check">
        <span>下一项核验</span>
        <strong>{suggestion.nextCheck}</strong>
        <small>手册 {suggestion.manualClauseId}，引用 {suggestion.citedFactIds.length} 条当前事实</small>
      </div>
      <div className="v05-next-action">
        <div>
          <span>推荐订单动作</span>
          <strong>{ACTION_LABELS[suggestion.recommendedAction]}</strong>
          <p>{suggestion.actionReason}</p>
        </div>
        <button type="button" onClick={() => {
          onSelectAction(suggestion.recommendedAction);
          setActiveTab("operations");
        }}>
          {selectedAction === suggestion.recommendedAction ? "前往确认操作" : "选择并前往确认"}
          <ArrowRight size={14} weight="bold" aria-hidden="true" />
        </button>
      </div>
      <div className="v05-playbook-trace">
        <BookOpenText size={15} weight="duotone" aria-hidden="true" />
        <span>已读取小本本 {playbook.length} 页</span>
        <strong>{citedPages.length
          ? `本轮采用：${citedPages.map((page) => page.title).join("、")}`
          : "本轮未命中可引用经验"}</strong>
      </div>
    </section>
  ) : null;

  return (
    <section className="v05-owner-workspace" aria-label="人工处理工作台">
      <CustomerServiceChat
        customer={caseSpec.card.customer.split(/[，,]/)[0].trim()}
        subject={caseSpec.card.title}
        agentLabel="你"
        lines={workflow.conversation}
        status={ticket.status === "decision_frozen" ? "处置已冻结" : ticket.status === "completed" ? "已完成" : customerAiLoading ? "客户正在输入" : customerAiError ? "客户 AI 中断" : "DeepSeek 客户 AI 在线"}
        ariaLabel="客户会话"
        footerNote="客户 AI 只读取角色目标与本单聊天，不读取订单后台、服务手册或欧拉小本本。"
        pendingLabel={customerAiLoading ? `${caseSpec.card.customer.split(/[，,]/)[0].trim()}正在输入…` : undefined}
        pendingSide="customer"
        composer={composer}
      />
      <aside className="v04-service-console" aria-label="公司处理后台" role="region">
        <div className="v05-euler-strip">
          <div>
            <span className="eyebrow">CURRENT TURN COPILOT</span>
            <strong><Brain size={16} weight="duotone" aria-hidden="true" />欧拉推荐本轮回复、核验与订单动作</strong>
          </div>
          <button type="button" onClick={() => onAskEuler()} disabled={aiLoading || customerAiLoading || ticket.status === "completed" || ticket.status === "decision_frozen"}>
            <Sparkle size={15} weight="fill" aria-hidden="true" />
            {aiLoading ? "读取已揭示事实…" : suggestion ? "重新分析本轮" : "分析当前回合"}
          </button>
        </div>
        <VerificationWorkbench
          caseSpec={caseSpec}
          state={workflow.verification}
          onChange={onVerificationChange}
          suggestedReplies={suggestedReplies}
          onUseSuggestedReply={onComposerChange}
          onDirectSuggestedReply={onSubmitReply}
          directSuggestedReplyDisabled={composer.disabled}
          onRegenerateSuggestedReply={(reply, feedback) => onAskEuler(feedback, reply)}
          orderOperations={operations}
          executeOperationDisabled={ticket.status === "completed" || ticket.status === "decision_frozen" || !selectedAction}
          onExecuteOperation={onExecuteOperation}
          allowAuthoredCustomerFollowUps={false}
          assistantSummary={assistantSummary}
          activeTab={activeTab}
          onActiveTabChange={setActiveTab}
        />
      </aside>
    </section>
  );
}
