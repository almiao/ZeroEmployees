import { ArrowCounterClockwise, CheckCircle, PaperPlaneTilt, XCircle } from "@phosphor-icons/react";
import { useState } from "react";
import { ConversationThread, Kicker, PrimaryButton, SecondaryButton } from "./components";
import type {
  FactSource,
  KnownFact,
  LiveCoachingResult,
  LiveCoachingScript,
  ScenarioDefinition,
  TranscriptLine,
} from "./types";

const SOURCE_LABELS: Record<FactSource, string> = {
  customer: "客户原话",
  order: "业务记录",
  warehouse: "仓库记录",
  account: "账户记录",
  device: "设备记录",
  policy: "系统要求",
};

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

export interface LiveCoachingWorkspaceProps {
  readonly label: string;
  readonly scenario: ScenarioDefinition;
  readonly script: LiveCoachingScript;
  readonly onReplyRejected: (turnId: string, draftText: string) => void;
  readonly onReplySent: (turnId: string, text: string, revised: boolean) => void;
  readonly onComplete: (result: LiveCoachingResult) => void;
  readonly onReviewMemory: () => void;
  readonly onSkipMemory: () => void;
}

export function LiveCoachingWorkspace({
  label,
  scenario,
  script,
  onReplyRejected,
  onReplySent,
  onComplete,
  onReviewMemory,
  onSkipMemory,
}: LiveCoachingWorkspaceProps) {
  const [turnIndex, setTurnIndex] = useState(0);
  const [revising, setRevising] = useState(false);
  const [complete, setComplete] = useState(false);
  const [chatLines, setChatLines] = useState<readonly TranscriptLine[]>(script.openingLines);
  const [knownFactIds, setKnownFactIds] = useState<readonly string[]>(script.initialFactIds);
  const [rejectedTurnIds, setRejectedTurnIds] = useState<readonly string[]>([]);
  const activeTurn = script.turns[turnIndex];
  const knownFacts = scenario.facts.filter((fact) => knownFactIds.includes(fact.id));

  const rejectDraft = () => {
    if (!activeTurn || revising || complete) return;
    const nextRejected = unique([...rejectedTurnIds, activeTurn.id]);
    setRejectedTurnIds(nextRejected);
    setRevising(true);
    onReplyRejected(activeTurn.id, activeTurn.draftText);
  };

  const sendDraft = () => {
    if (!activeTurn || complete) return;
    const text = revising ? activeTurn.revisedDraftText : activeTurn.draftText;
    const sentLine: TranscriptLine = {
      id: `${script.scenarioId}-${activeTurn.id}-${revising ? "revised" : "original"}-sent`,
      speaker: "vera",
      text,
    };
    const receivedConversation = activeTurn.afterSendLines.filter((line) =>
      line.speaker === "customer" || line.speaker === "vera"
    );
    const nextFactIds = unique([...knownFactIds, ...activeTurn.revealedFactIds]);
    const nextChatLines = [...chatLines, sentLine, ...receivedConversation];

    setChatLines(nextChatLines);
    setKnownFactIds(nextFactIds);
    onReplySent(activeTurn.id, text, revising);

    if (turnIndex === script.turns.length - 1) {
      setComplete(true);
      onComplete({
        actionSequence: rejectedTurnIds.length
          ? ["ask", "check", "rewrite", "approve"]
          : ["approve"],
        usedFactIds: nextFactIds,
        rejectedTurnIds: [...rejectedTurnIds],
      });
      return;
    }

    setTurnIndex((current) => current + 1);
    setRevising(false);
  };

  return <section className="v03-view">
    <div className="v03-heading">
      <div><Kicker>{label}</Kicker><h1>{scenario.customer}：{scenario.title}</h1></div>
      <span>{complete ? "本单已结束" : `待确认回复 ${turnIndex + 1}/${script.turns.length}`}</span>
    </div>
    <div className="v03-live-workspace">
      <ConversationThread heading="已经发出的消息" lines={chatLines} />
      <div className="v03-live-column">
        <section className="v03-live-facts" aria-labelledby="live-known-facts">
          <h2 id="live-known-facts">欧拉此刻掌握的情况</h2>
          <div>{knownFacts.map((fact: KnownFact) => <p key={fact.id}><span>{SOURCE_LABELS[fact.source]}</span><strong>{fact.visibleText}</strong></p>)}</div>
        </section>
        {complete ? <section className="v03-live-complete" aria-live="polite">
          <CheckCircle size={24} weight="fill" aria-hidden="true" />
          <h2>客户已确认，这单处理完了</h2>
          <p>{rejectedTurnIds.length
            ? `你退回过 ${rejectedTurnIds.length} 次回复。现在再决定，这次纠偏要不要留进小本本。`
            : "回复都已发出。这次没有发生纠偏，不需要凭空写一条经验。"}</p>
          <div className="v03-actions">
            {rejectedTurnIds.length ? <>
              <PrimaryButton onClick={onReviewMemory}>整理成小本本</PrimaryButton>
              <SecondaryButton onClick={onSkipMemory}>这次不记</SecondaryButton>
            </> : <PrimaryButton onClick={onSkipMemory}>继续下一步</PrimaryButton>}
          </div>
        </section> : activeTurn ? <section className={`v03-live-draft${revising ? " revising" : ""}`} aria-live="polite">
          <header><div><span>{revising ? "你退回了原稿" : "等待你确认"}</span><h2>{revising ? "欧拉重新拟了一句" : "欧拉准备这样回复"}</h2></div><strong>尚未发送</strong></header>
          {revising ? <div className="v03-live-rejected"><span>原稿 · 未发送</span><del>{activeTurn.draftText}</del></div> : null}
          {revising ? <p className="v03-live-reason"><XCircle size={18} aria-hidden="true" />{activeTurn.correctionReason}</p> : null}
          <blockquote>{revising ? activeTurn.revisedDraftText : activeTurn.draftText}</blockquote>
          <p className="v03-live-helper">{revising
            ? "改稿仍未发给客户。先把当前客户处理完，结束后再决定是否把这次纠偏记进小本本。"
            : "这段文字还不在客户聊天里。只有你确认后，欧拉才会发送。"}</p>
          <div className="v03-actions">
            <PrimaryButton onClick={sendDraft}><PaperPlaneTilt size={18} aria-hidden="true" />{revising ? "发送改好的回复" : "认可并发送"}</PrimaryButton>
            {revising
              ? <SecondaryButton onClick={() => setRevising(false)}><ArrowCounterClockwise size={18} aria-hidden="true" />恢复原稿</SecondaryButton>
              : <SecondaryButton onClick={rejectDraft}><XCircle size={18} aria-hidden="true" />不认可，退回重拟</SecondaryButton>}
          </div>
        </section> : null}
      </div>
    </div>
  </section>;
}
