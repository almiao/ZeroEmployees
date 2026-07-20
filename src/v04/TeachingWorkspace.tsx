import { CheckCircle, ChatCenteredText, Notebook, SkipForward } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { PrimaryButton, SecondaryButton } from "./components";
import { CustomerServiceChat } from "./CustomerServiceChat";
import { CaseEvidenceWorkbench } from "./CaseEvidenceWorkbench";
import { VerificationWorkbench } from "./VerificationWorkbench";
import {
  composeGuidedOption,
  guidedBoundaryExamples,
  guidedCritiquesFor,
  guidedRestatementFor,
  type GuidedCritiqueView,
} from "./teaching";
import {
  activeCitations,
  citationComparison,
  commitCitations,
  initialVerification,
  toggleCitation,
  type VerificationState,
} from "./verification";
import { verificationSpecFor } from "./verificationContent";
import type {
  AftersalesAction,
  AftersalesCaseDefinition,
  CaseRun,
  EvidenceKind,
  GuidedTeachingChoices,
  CustomerServiceLine,
} from "./types";

const ACTION_LABELS: Readonly<Partial<Record<AftersalesAction, string>>> = {
  remote_guide: "先远程指导安装",
  reship_part: "只补发缺少的配件",
  replace: "直接安排整机换新",
};

function money(value: number): string {
  return `¥${value.toLocaleString("zh-CN")}`;
}

function completedChoices(
  critique: GuidedCritiqueView,
  answers: Readonly<Record<string, string>>,
): GuidedTeachingChoices | null {
  const picked: Record<string, string> = {};
  for (const question of critique.questions) {
    const answer = answers[question.id];
    if (!answer) return null;
    picked[question.id] = answer;
  }
  return { critiqueId: critique.id, answers: picked };
}

export function TeachingWorkspace({
  scenario,
  run,
  onApprove,
  onConfirm,
  onSkip,
}: {
  readonly scenario: AftersalesCaseDefinition & { readonly id: "t01" | "t05" };
  readonly run: CaseRun | null;
  readonly onApprove: (
    action: AftersalesAction,
    ownerReply: string,
    verificationState?: VerificationState,
  ) => void;
  readonly onConfirm: (choices: GuidedTeachingChoices) => void;
  readonly onSkip: () => void;
}) {
  const [selectedAction, setSelectedAction] = useState<AftersalesAction | null>(null);
  const [critiqueId, setCritiqueId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Readonly<Record<string, string>>>({});
  const [reviewedEvidence, setReviewedEvidence] = useState<readonly EvidenceKind[]>([]);
  const [verification, setVerification] = useState<VerificationState>(initialVerification);
  const [replyDraft, setReplyDraft] = useState("");
  const [sentReply, setSentReply] = useState<string | null>(null);

  useEffect(() => {
    setSelectedAction(null);
    setCritiqueId(null);
    setAnswers({});
    setReviewedEvidence([]);
    setVerification(initialVerification());
    setReplyDraft("");
    setSentReply(null);
  }, [scenario.id]);

  const critiques = guidedCritiquesFor(scenario.id);
  const critique = critiques.find(({ id }) => id === critiqueId) ?? null;
  const choices = critique ? completedChoices(critique, answers) : null;
  const preview = choices
    ? {
        sentence: composeGuidedOption(scenario.id, choices).sentence,
        examples: guidedBoundaryExamples(scenario.id, choices),
      }
    : null;
  const verificationSpec = verificationSpecFor(scenario.id);
  const citations = verificationSpec ? activeCitations(verificationSpec, verification) : [];
  const comparison = verificationSpec ? citationComparison(verificationSpec, verification) : null;
  const completedRoute = run
    ? scenario.routes.find(({ action }) => action === run.action) ?? null
    : null;
  const committedReply = run?.attempts?.at(-1)?.ownerReply ?? null;
  let replacedOwnerReply = false;
  const outcomeLines: readonly CustomerServiceLine[] = completedRoute
    ? completedRoute.outcomeTranscript.map((line) => {
      if (line.speaker !== "vera") return line;
      if (!replacedOwnerReply && committedReply) {
        replacedOwnerReply = true;
        return { ...line, speaker: "owner" as const, text: committedReply };
      }
      return { ...line, speaker: "owner" as const };
    })
    : [];
  const openingLine = scenario.transcript.find(({ speaker }) => speaker === "customer") ??
    scenario.transcript[0];
  const chatLines: readonly CustomerServiceLine[] = run
    ? [openingLine, ...outcomeLines]
    : sentReply
      ? [openingLine, { speaker: "owner", text: sentReply }]
      : [openingLine];
  const resolved = Boolean(run?.satisfied && !run.repeatCase && !run.majorIncident);

  return (
    <section className="v04-teaching" aria-labelledby="v04-teaching-case-title">
      <div className="v04-workspace-header">
        <div>
          <p className="v04-kicker">
            <ChatCenteredText size={18} weight="duotone" aria-hidden="true" />
            老板亲自处理 · {scenario.id === "t01" ? "1/2" : "2/2"}
          </p>
          <h1 id="v04-teaching-case-title">{scenario.customer} · {scenario.title}</h1>
          <p>{run
            ? "这笔真实订单已经结案。欧拉旁听了全过程，现在想知道你为什么这样判断。"
            : "这次由你直接接待客户和决定处置，欧拉只在旁边观察。"}</p>
        </div>
        <span className="v04-case-status">{run ? resolved ? "订单已解决" : "客户继续追问" : "等待老板决定"}</span>
      </div>

      <div className="v04-teaching-grid">
        <CustomerServiceChat
          customer={scenario.customer}
          subject={scenario.title}
          agentLabel="你"
          lines={chatLines}
          status={run ? resolved ? "已解决" : "客户仍在追问" : "接待中"}
          ariaLabel={`${scenario.customer}与老板的售后对话`}
          footerNote={run
            ? resolved ? "本次客户问题已解决" : "当前方案未解决问题，客户仍在等待"
            : sentReply
              ? "回复已进入会话；现在从右侧选择售后动作"
              : "用自己的话回复客户。Enter 发送，Shift+Enter 换行"}
          composer={!run && !sentReply ? {
            value: replyDraft,
            placeholder: "说明你核对到了什么、准备怎样继续处理…",
            maxLength: 500,
            onChange: setReplyDraft,
            onSubmit: (value) => {
              setSentReply(value.trim());
              setReplyDraft("");
              setVerification((current) => commitCitations(current));
            },
          } : undefined}
          citationMessages={!run ? verificationSpec?.statements.map(({ id, quote }) => ({
            id: `statement:${id}`,
            quote,
          })) : undefined}
          activeCitations={citations}
          citationStatus={comparison?.kind === "conflict" ? comparison.label : null}
          onToggleCitation={!run && verificationSpec ? (citationId) =>
            setVerification((current) => toggleCitation(verificationSpec, current, citationId)) : undefined}
          onRemoveCitation={!run && verificationSpec ? (citationId) =>
            setVerification((current) => toggleCitation(verificationSpec, current, citationId)) : undefined}
        />

        <section className="v04-correction" aria-labelledby="v04-correction-title">
          <div className="v04-panel-heading">
            <Notebook size={20} weight="duotone" aria-hidden="true" />
            <div>
              <h2 id="v04-correction-title">{run
                ? "本单处理结果"
                : "你来决定怎么处理这笔真实订单"}</h2>
              <p>{run
                ? "先看客户、成本、时效与质检结果，再决定是否把这次判断教给欧拉。"
                : "这是合同里的真实订单，处置结果会影响客户满意度和甲方预算。"}</p>
            </div>
          </div>

          {!run ? (
            <>
              {verificationSpec ? (
                <VerificationWorkbench
                  spec={verificationSpec}
                  state={verification}
                  onChange={(updater) => setVerification((current) => updater(current))}
                />
              ) : (
                <CaseEvidenceWorkbench
                  scenario={scenario}
                  reviewedKinds={reviewedEvidence}
                  onReview={(kind) => setReviewedEvidence((current) =>
                    current.includes(kind) ? current : [...current, kind])}
                />
              )}
              <div className="v04-guided-actions" role="group" aria-label="选择售后动作">
                {scenario.routes.map((route) => {
                  const reason = !sentReply ? "请先在会话中回复客户" : null;
                  return (
                    <button
                      type="button"
                      key={route.action}
                      disabled={reason !== null}
                      aria-pressed={selectedAction === route.action}
                      aria-label={`${ACTION_LABELS[route.action] ?? route.summary}，甲方预算 ${money(route.cost)}${reason ? `，${reason}` : ""}`}
                      onClick={() => setSelectedAction(route.action)}
                    >
                      <span>{ACTION_LABELS[route.action] ?? route.summary}</span>
                      <small>甲方预算 {money(route.cost)}{reason ? ` · ${reason}` : ""}</small>
                    </button>
                  );
                })}
              </div>
              <div className="v04-action-row">
                <PrimaryButton
                  disabled={!selectedAction || !sentReply}
                  onClick={() => selectedAction && sentReply && onApprove(
                    selectedAction,
                    sentReply,
                    verificationSpec ? verification : undefined,
                  )}
                >
                  <CheckCircle size={19} weight="bold" aria-hidden="true" />
                  确认并执行
                </PrimaryButton>
              </div>
            </>
          ) : (
            <>
              <section className={`v04-guided-result ${run.satisfied ? "is-success" : "is-warning"}`} aria-label="订单处理结果">
                <p>{run.satisfied ? "客户问题已解决" : "处理结果需要改进"}</p>
                <strong>{ACTION_LABELS[run.action] ?? "已完成处置"} · {money(run.dispositionSpend)}</strong>
                <span>{run.summary}</span>
                <dl className="v04-case-feedback-facts">
                  <div><dt>客户状态</dt><dd>{run.satisfied ? "已接受方案" : "仍有异议"}</dd></div>
                  <div><dt>实际支出</dt><dd>{money(run.dispositionSpend)}</dd></div>
                  <div><dt>处理时效</dt><dd>{run.onTime ? "按时完成" : "响应超时"}</dd></div>
                  <div><dt>当前质检</dt><dd>{run.qualityAuditPassed === undefined
                    ? "等待抽查"
                    : run.qualityAuditPassed ? "现有依据通过" : "过程依据不足"}</dd></div>
                </dl>
              </section>

              <div className="v04-vera-request">
                <span>欧拉</span>
                <p>{guidedRestatementFor(scenario.id, run.action)}</p>
              </div>

              <div className="v04-critique-chips" role="group" aria-label="选择要沉淀的判断重点">
                {critiques.map((item) => (
              <button
                type="button"
                key={item.id}
                aria-pressed={critiqueId === item.id}
                onClick={() => {
                  setCritiqueId(item.id);
                  setAnswers({});
                }}
              >
                {item.label}
              </button>
                ))}
              </div>

              {critique ? (
            <div className="v04-teaching-dialogue">
              <p className="v04-vera-says">
                <span>欧拉</span>
                {critique.reply}
              </p>
              {critique.questions.map((question, index) => {
                const previousAnswered = index === 0 ||
                  Boolean(answers[critique.questions[index - 1].id]);
                if (!previousAnswered) return null;
                return (
                  <div className="v04-followup" key={question.id}>
                    <p className="v04-vera-says">
                      <span>欧拉</span>
                      {question.prompt}
                    </p>
                    <div className="v04-answer-chips" role="group" aria-label={question.prompt}>
                      {question.answers.map((answer) => (
                        <button
                          type="button"
                          key={answer.id}
                          aria-pressed={answers[question.id] === answer.id}
                          onClick={() => setAnswers((current) => ({
                            ...current,
                            [question.id]: answer.id,
                          }))}
                        >
                          {answer.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
              ) : null}

              {preview ? (
            <section className="v04-experience-preview" aria-label="经验写入预览">
              <p className="v04-preview-label">
                <CheckCircle size={18} weight="fill" aria-hidden="true" />
                小本本将写下
              </p>
              <blockquote>{preview.sentence}</blockquote>
              <dl>
                <div>
                  <dt>欧拉会这样处理</dt>
                  <dd>{preview.examples[0]}</dd>
                </div>
                <div>
                  <dt>欧拉会先来问你</dt>
                  <dd>{preview.examples[1]}</dd>
                </div>
              </dl>
            </section>
              ) : null}

              <div className="v04-action-row">
                <PrimaryButton
                  disabled={!choices}
                  onClick={() => choices && onConfirm(choices)}
                >
                  <Notebook size={19} weight="bold" aria-hidden="true" />
                  教给欧拉
                </PrimaryButton>
                <SecondaryButton onClick={onSkip}>
                  <SkipForward size={18} weight="bold" aria-hidden="true" />
                  这次不教
                </SecondaryButton>
              </div>
              <p className="v04-skip-consequence">不教学不会影响这笔订单结案，但同类问题下次仍会回到老板手里。</p>
            </>
          )}
        </section>
      </div>
    </section>
  );
}
