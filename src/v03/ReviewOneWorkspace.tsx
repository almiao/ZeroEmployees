import { PrimaryButton } from "./components";
import { BatchReviewWorkspace } from "./BatchReviewWorkspace";
import type {
  CaseSimulation,
  NotebookBookVersion,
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
  onOpenCase: (caseId: string) => void;
  onBackToBatch: () => void;
  onMarkReply: (transcriptLineId: string) => void;
  onSelectProposal: (proposalId: string) => void;
  onConfirmProposal: () => void;
}

export function ReviewOneWorkspace(props: ReviewOneWorkspaceProps) {
  const selectedRun = props.runs.find((run) => run.scenarioId === props.selectedCaseId);
  const selectedReply = selectedRun?.transcript.find((line) =>
    line.id === props.selectedTranscriptLineId && line.speaker === "vera");

  const renderEulerLine = (line: TranscriptLine) => <button
    className="v03-review-reply"
    type="button"
    aria-pressed={props.selectedTranscriptLineId === line.id}
    onClick={() => props.onMarkReply(line.id)}
  >
    <span>欧拉</span>
    <span className="text">{line.text}</span>
    <small>标记这条回复有问题</small>
  </button>;

  const detailActions = selectedReply ? (
    <section className="v03-review-teaching" aria-labelledby="review-proposals">
      <h2 id="review-proposals">这句回复要怎样带回小本本？</h2>
      <div className="v03-review-proposals">
        {props.proposals.map((proposal) => (
          <button
            key={proposal.id}
            type="button"
            aria-pressed={props.selectedProposalId === proposal.id}
            onClick={() => props.onSelectProposal(proposal.id)}
          >
            <strong>{proposal.label}</strong>
            <span>{proposal.notebookSentence ?? "小本本保持原样。"}</span>
          </button>
        ))}
      </div>
      <PrimaryButton disabled={!props.selectedProposalId} onClick={props.onConfirmProposal}>
        确认这次教学
      </PrimaryButton>
    </section>
  ) : null;

  return <BatchReviewWorkspace
    label="第一次事后回顾"
    scenarios={props.scenarios}
    runs={props.runs}
    book={props.book}
    sourceName={props.sourceName}
    selectedCaseId={props.selectedCaseId}
    onOpenCase={props.onOpenCase}
    onBackToBatch={props.onBackToBatch}
    renderEulerLine={renderEulerLine}
    detailActions={detailActions}
  />;
}
