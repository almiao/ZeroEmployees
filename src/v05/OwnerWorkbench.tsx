import { Brain, Sparkle } from "@phosphor-icons/react";
import { CustomerServiceChat, type CustomerServiceComposer } from "../v04/CustomerServiceChat";
import { VerificationWorkbench } from "../v04/VerificationWorkbench";
import { routeUnlocked, type VerificationState } from "../v04/verification";
import { standardOrderOperations } from "../v04/orderOperations";
import { verificationSpecForScenario } from "../v04/verificationContent";
import type { AftersalesAction } from "../v04/types";
import type { ShiftTicket } from "./types";
import type { OwnerWorkflowState } from "./ownerWorkflow";

export function OwnerWorkbench({
  ticket,
  workflow,
  aiLoading,
  composerValue,
  onComposerChange,
  onSubmitReply,
  onVerificationChange,
  onAskEuler,
  onSelectAction,
  selectedAction,
  onExecuteOperation,
}: {
  readonly ticket: ShiftTicket;
  readonly workflow: OwnerWorkflowState;
  readonly aiLoading: boolean;
  readonly composerValue: string;
  readonly onComposerChange: (value: string) => void;
  readonly onSubmitReply: (value: string) => void;
  readonly onVerificationChange: (updater: (current: VerificationState) => VerificationState) => void;
  readonly onAskEuler: () => void;
  readonly onSelectAction: (action: AftersalesAction) => void;
  readonly selectedAction: AftersalesAction | null;
  readonly onExecuteOperation: () => void;
}) {
  const scenario = ticket.scenario;
  const spec = verificationSpecForScenario(scenario);
  const suggestion = workflow.suggestion;
  const operations = standardOrderOperations({
    scenario,
    selectedAction,
    getAvailability: (action) => ({
      allowed: ticket.status !== "completed" && routeUnlocked(spec, workflow.verification, action),
      reason: ticket.status === "completed"
        ? "工单已经完成"
        : routeUnlocked(spec, workflow.verification, action)
        ? null
        : "请先打开所需材料并完成核验记录",
    }),
    onSelect: onSelectAction,
  });
  const composer: CustomerServiceComposer = {
    value: composerValue,
    placeholder: "输入本轮要发给客户的回复…",
    disabled: ticket.status === "completed",
    onChange: onComposerChange,
    onSubmit: onSubmitReply,
  };
  const suggestedReplies = suggestion
    ? [{
      reply: suggestion.replyDraft,
      purpose: suggestion.replyPurpose,
    }]
    : [];

  return (
    <section className="v05-owner-workspace" aria-label="人工处理工作台">
      <CustomerServiceChat
        customer={scenario.customer}
        subject={scenario.title}
        agentLabel="你"
        lines={workflow.conversation}
        status={ticket.status === "completed" ? "已完成" : "等待老板处理"}
        ariaLabel="客户会话"
        footerNote="每次发送或追问都会推进当前工单的处理回合。"
        composer={composer}
      />
      <aside className="v04-service-console" aria-label="公司处理后台" role="region">
        <div className="v05-euler-strip">
          <div>
            <span className="eyebrow">CURRENT TURN COPILOT</span>
            <strong><Brain size={16} weight="duotone" aria-hidden="true" />欧拉只建议本轮回复与下一项核验</strong>
          </div>
          <button type="button" onClick={onAskEuler} disabled={aiLoading || ticket.status === "completed"}>
            <Sparkle size={15} weight="fill" aria-hidden="true" />
            {aiLoading ? "读取已揭示事实…" : suggestion ? "重新分析本轮" : "分析当前回合"}
          </button>
        </div>
        {suggestion ? (
          <div className="v05-next-check" role="status">
            <span>下一项核验</span>
            <strong>{suggestion.nextCheck}</strong>
            <small>手册 {suggestion.manualClauseId} · 引用 {suggestion.citedFactIds.length} 条当前事实</small>
          </div>
        ) : null}
        <VerificationWorkbench
          spec={spec}
          state={workflow.verification}
          onChange={onVerificationChange}
          suggestedReplies={suggestedReplies}
          onUseSuggestedReply={onComposerChange}
          orderOperations={operations}
          executeOperationDisabled={ticket.status === "completed" || !selectedAction || !routeUnlocked(spec, workflow.verification, selectedAction)}
          onExecuteOperation={onExecuteOperation}
        />
      </aside>
    </section>
  );
}
