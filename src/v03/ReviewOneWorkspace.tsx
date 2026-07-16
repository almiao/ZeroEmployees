import { PrimaryButton, SecondaryButton } from "./components";
import { BatchReviewWorkspace } from "./BatchReviewWorkspace";
import type {
  CaseSimulation,
  ConfirmedReviewTeaching,
  NotebookBookVersion,
  PlayerReviewAssessment,
  ScenarioDefinition,
  TeachingProposal,
  TranscriptLine,
} from "./types";

export interface ReviewOneWorkspaceProps {
  scenarios: readonly ScenarioDefinition[];
  runs: readonly CaseSimulation[];
  book: NotebookBookVersion;
  sourceName: (caseId: string) => string;
  selectedCaseId?: string;
  selectedTranscriptLineId?: string;
  selectedProposalId?: string;
  proposals: readonly TeachingProposal[];
  assessments: readonly PlayerReviewAssessment[];
  confirmedTeachings: readonly ConfirmedReviewTeaching[];
  notice?: string;
  replyLessonGeneration?: {
    readonly status: "fallback" | "idle" | "loading" | "ready";
    readonly message?: string;
    readonly aiCandidateCount?: number;
  };
  aiProposalIds?: ReadonlySet<string>;
  onOpenCase: (caseId: string) => void;
  onBackToBatch: () => void;
  onMarkReply: (transcriptLineId: string) => void;
  onApproveReply: () => void;
  onRequestCoaching: () => void;
  onSelectProposal: (proposalId: string) => void;
  onConfirmProposal: () => void;
  onRetryReplyLessonGeneration?: () => void;
  onFinishReview: () => void;
}

export function ReviewOneWorkspace(props: ReviewOneWorkspaceProps) {
  const selectedRun = props.runs.find((run) => run.scenarioId === props.selectedCaseId);
  const selectedReply = selectedRun?.transcript.find((line) =>
    line.id === props.selectedTranscriptLineId && line.speaker === "vera");
  const teachableProposals = props.proposals.filter((proposal) => proposal.effect.kind !== "keep_book");
  const selectedProposal = teachableProposals.find((proposal) => proposal.id === props.selectedProposalId);
  const selectedAssessment = props.assessments.find((assessment) =>
    assessment.caseId === props.selectedCaseId
    && assessment.transcriptLineId === props.selectedTranscriptLineId);
  const selectedTeaching = props.confirmedTeachings.find((teaching) =>
    teaching.caseId === props.selectedCaseId
    && teaching.transcriptLineId === props.selectedTranscriptLineId);
  const generation = props.replyLessonGeneration ?? { status: "idle" as const };

  const lineStatus = (line: TranscriptLine): string => {
    const teaching = props.confirmedTeachings.find((candidate) =>
      candidate.caseId === props.selectedCaseId && candidate.transcriptLineId === line.id);
    if (teaching) return "已教过";
    const assessment = props.assessments.find((candidate) =>
      candidate.caseId === props.selectedCaseId && candidate.transcriptLineId === line.id);
    if (assessment?.verdict === "approved") return "已认可";
    if (assessment?.verdict === "needs_coaching") return "需要调整";
    return props.selectedTranscriptLineId === line.id ? "正在看这句" : "查看这句";
  };

  const caseReviewSummaries = Object.fromEntries(props.scenarios.flatMap((scenario) => {
    const approvedCount = props.assessments.filter((assessment) =>
      assessment.caseId === scenario.id && assessment.verdict === "approved").length;
    const taughtCount = props.confirmedTeachings.filter((teaching) => teaching.caseId === scenario.id).length;
    const taughtLineIds = new Set(props.confirmedTeachings
      .filter((teaching) => teaching.caseId === scenario.id)
      .map((teaching) => teaching.transcriptLineId));
    const needsCoachingCount = props.assessments.filter((assessment) =>
      assessment.caseId === scenario.id
      && assessment.verdict === "needs_coaching"
      && !taughtLineIds.has(assessment.transcriptLineId)).length;
    const parts = [
      approvedCount ? `认可 ${approvedCount}` : "",
      taughtCount ? `教过 ${taughtCount}` : "",
      needsCoachingCount ? `待教 ${needsCoachingCount}` : "",
    ].filter(Boolean);
    return parts.length ? [[scenario.id, `已复盘 · ${parts.join(" · ")}`]] : [];
  }));

  const renderEulerLine = (line: TranscriptLine) => <button
    className="v03-review-reply"
    type="button"
    aria-pressed={props.selectedTranscriptLineId === line.id}
    onClick={() => props.onMarkReply(line.id)}
  >
    <span>欧拉</span>
    <span className="text">{line.text}</span>
    <small>{lineStatus(line)}</small>
  </button>;

  const detailActions = selectedReply ? (
    <section className="v03-review-teaching" aria-labelledby="review-proposals">
      <span className="v03-review-selected-label">你选中的回复</span>
      <blockquote>{selectedReply.text}</blockquote>
      {selectedTeaching ? <>
        <h2 id="review-proposals">这句已经教过了</h2>
        <p className="v03-review-assessment-result">教法已经记下。你可以继续看同一单里的其他回复，或返回这一批。</p>
      </> : <>
        <h2 id="review-proposals">你怎么看这句？</h2>
        <div className="v03-review-assessment-actions">
          <PrimaryButton disabled={selectedAssessment?.verdict === "approved"} onClick={props.onApproveReply}>{selectedAssessment?.verdict === "approved" ? "已认可这句" : "认可这句"}</PrimaryButton>
          <SecondaryButton disabled={selectedAssessment?.verdict === "needs_coaching"} onClick={props.onRequestCoaching}>{selectedAssessment?.verdict === "needs_coaching" ? "已标为需要调整" : "这句要改"}</SecondaryButton>
        </div>
        {selectedAssessment?.verdict === "approved" ? <p className="v03-review-assessment-result">
          已认可这句。不会改动已经发生的聊天，也不会修改小本本。
        </p> : null}
        {selectedAssessment?.verdict === "needs_coaching" ? <>
          <h2 className="v03-review-coaching-heading">要怎么教欧拉？</h2>
          {generation.status === "loading" ? <p className="v03-reply-generation-status" role="status">
            <strong>正在生成更多建议</strong><span>固定候选已经可以使用，不需要等待。</span>
          </p> : null}
          {generation.status === "ready" ? <p className="v03-reply-generation-status ready" role="status">
            <strong>即时建议已追加</strong><span>新增 {generation.aiCandidateCount ?? 0} 条，可以和固定候选一起比较。</span>
          </p> : null}
          {generation.status === "fallback" ? <div className="v03-reply-generation-status fallback" role="status">
            <p><strong>继续使用固定候选</strong><span>{generation.message}</span></p>
            {props.onRetryReplyLessonGeneration ? <SecondaryButton onClick={props.onRetryReplyLessonGeneration}>重新生成即时建议</SecondaryButton> : null}
          </div> : null}
          {teachableProposals.length ? <div className="v03-review-proposals">
            {teachableProposals.map((proposal) => (
              <button
                key={proposal.id}
                type="button"
                aria-pressed={props.selectedProposalId === proposal.id}
                onClick={() => props.onSelectProposal(proposal.id)}
              >
                <small className="v03-review-proposal-kind">
                  {proposal.effect.kind === "rewrite_reply"
                    ? props.aiProposalIds?.has(proposal.id) ? "AI 即时建议" : "固定候选"
                    : "写进小本本"}
                </small>
                <strong>{proposal.label}</strong>
                {proposal.effect.kind === "rewrite_reply" ? <>
                  <span>{proposal.effect.coachingPoint}</span>
                  <span className="v03-review-revised-text">建议改成：{proposal.effect.revisedText}</span>
                </> : <span>{proposal.notebookSentence}</span>}
              </button>
            ))}
          </div> : <p className="v03-review-no-proposal">这句目前没有可用的教学改法。可以换一条回复，或先留作待教。</p>}
          {teachableProposals.length ? <PrimaryButton disabled={!teachableProposals.some((proposal) => proposal.id === props.selectedProposalId)} onClick={props.onConfirmProposal}>
            确认这次教法
          </PrimaryButton> : null}
          {selectedProposal ? <p className="v03-review-confirm-hint">
            {selectedProposal.effect.kind === "rewrite_reply"
              ? "会记录这次回复应该怎么改，不改已经发生的聊天，也不动小本本。"
              : "确认后会生成一个新的小本本版本，但仍留在这一批继续复盘。"}
          </p> : null}
        </> : null}
      </>}
      <div className="v03-actions v03-review-change-reply">
        <SecondaryButton onClick={() => props.onMarkReply(selectedReply.id)}>换一条回复</SecondaryButton>
      </div>
    </section>
  ) : <section className="v03-review-prompt">
    <h2>从聊天里选一条回复</h2>
    <p>认可处理得好的回复；发现问题时，再决定只改这句话，还是写进小本本。你可以连续复盘多条。</p>
    {props.notice ? <p className="v03-review-notice" role="status">{props.notice}</p> : null}
  </section>;

  const approvedCount = props.assessments.filter((assessment) => assessment.verdict === "approved").length;
  const taughtCount = props.confirmedTeachings.length;
  const taughtLineIds = new Set(props.confirmedTeachings.map((teaching) => teaching.transcriptLineId));
  const pendingCount = props.assessments.filter((assessment) =>
    assessment.verdict === "needs_coaching" && !taughtLineIds.has(assessment.transcriptLineId)).length;

  return <BatchReviewWorkspace
    label="非实时复盘"
    scenarios={props.scenarios}
    runs={props.runs}
    book={props.book}
    sourceName={props.sourceName}
    selectedCaseId={props.selectedCaseId}
    onOpenCase={props.onOpenCase}
    onBackToBatch={props.onBackToBatch}
    renderEulerLine={renderEulerLine}
    detailActions={detailActions}
    caseReviewSummaries={caseReviewSummaries}
    batchActions={<div className="v03-review-completion">
      <p><strong>这一批由你收尾</strong><span>已认可 {approvedCount} 条 · 已教 {taughtCount} 条{pendingCount ? ` · 待教 ${pendingCount} 条` : ""}</span></p>
      <PrimaryButton onClick={props.onFinishReview}>这批看完了，继续下一轮</PrimaryButton>
    </div>}
  />;
}
