import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  DownloadSimple,
  GitMerge,
  PencilLine,
  Warning,
} from "@phosphor-icons/react";
import {
  acceptMerge,
  appendPageNote,
  compileMemoryDraft,
  createNotebookBook,
  proposeMerge,
  saveMemoryDraft,
  simulateCase,
  skipTeaching,
  strikePage,
} from "./engine";
import {
  AppFrame,
  CaseFileChoice,
  DangerButton,
  Kicker,
  NotebookBook,
  PrimaryButton,
  SecondaryButton,
  type V03Stage,
} from "./components";
import { LiveCoachingWorkspace } from "./LiveCoachingWorkspace";
import { recordAutomatedBatch } from "./batchReview";
import {
  DEADLINE_NOTE,
  DEFAULT_DISPOSITION,
  DEFAULT_HARD_POLICIES,
  MERGE_DRAFT,
  ROUND_ONE_CASES,
  ROUND_THREE_CASES,
  ROUND_TWO_CASES,
  TEACHING_A,
  TEACHING_B,
  TEACHING_EPISODE_A,
  TEACHING_EPISODE_B,
  V03_ALL_CASES,
} from "./scenario";
import { V03TelemetryRecorder } from "./telemetry";
import { ReviewOneWorkspace } from "./ReviewOneWorkspace";
import { BatchReviewWorkspace } from "./BatchReviewWorkspace";
import {
  AUTHORED_REPLY_LESSON_PROVIDER,
  confirmTeachingProposal,
  getTeachingProposals,
} from "./review";
import {
  buildReplyLessonGenerationRequest,
  createReplyLessonSnapshotProvider,
  REPLY_LESSON_PROMPT_VERSION,
  replyLessonFailureCopy,
  requestReplyLessonSnapshot,
  ReplyLessonGenerationError,
  type ReplyLessonFailureCategory,
  type ReplyLessonSnapshot,
} from "./aiReplyLessons";
import { recordTeachingProposalConfirmation } from "./reviewTelemetry";
import type {
  CaseSimulation,
  ConfirmedReviewTeaching,
  LiveCoachingResult,
  MemoryDraft,
  MemoryScope,
  MergeProposal,
  NotebookBookVersion,
  PlayerReviewAssessment,
  ReviewTwoAction,
  ScenarioDefinition,
  TeachingEpisode,
  TeachingProposal,
} from "./types";
import "./styles.css";

const SCOPE_COPY: Record<MemoryScope, { label: string; tradeoff: string }> = {
  exact: { label: "只记这件", tradeoff: "最稳，但很少替你独立处理新品类。" },
  bounded: { label: "记一类情况", tradeoff: "能迁移，也会在边缘客户上发生冲突。" },
  broad: { label: "说得更宽", tradeoff: "自治最多，也最容易把客户说法当成事实。" },
};

function sourceName(caseId: string): string {
  return V03_ALL_CASES.find((scenario) => scenario.id === caseId)?.customer ?? caseId;
}

function simulateBatch(book: NotebookBookVersion | null, cases: readonly ScenarioDefinition[]): CaseSimulation[] {
  if (!book) return [];
  return cases.map((scenario) => simulateCase({
    scenario,
    notebook: book,
    disposition: DEFAULT_DISPOSITION,
    hardPolicies: DEFAULT_HARD_POLICIES,
  }));
}

function reviewTargetKey(caseId: string, transcriptLineId: string): string {
  return `${caseId}:${transcriptLineId}`;
}

function pageDescendsFrom(
  book: NotebookBookVersion,
  pageId: string,
  ancestorPageId: string,
  visited = new Set<string>(),
): boolean {
  if (pageId === ancestorPageId) return true;
  if (visited.has(pageId)) return false;
  visited.add(pageId);
  const page = book.pagesById[pageId];
  return page?.parentPageIds.some((parentId) =>
    pageDescendsFrom(book, parentId, ancestorPageId, visited)) ?? false;
}

function activeDescendantOf(
  book: NotebookBookVersion,
  ancestorPageId: string,
): string | undefined {
  return book.activePageIds.find((pageId) => pageDescendsFrom(book, pageId, ancestorPageId));
}

type ReplyLessonGenerationState =
  | { readonly status: "loading"; readonly inputHash: string }
  | { readonly status: "ready"; readonly snapshot: ReplyLessonSnapshot }
  | {
    readonly status: "fallback";
    readonly inputHash: string;
    readonly failure: ReplyLessonFailureCategory;
  };

export function V03App() {
  const recorder = useMemo(() => new V03TelemetryRecorder(), []);
  const [stage, setStage] = useState<V03Stage>("welcome");
  const [book, setBook] = useState<NotebookBookVersion>(() => createNotebookBook("book-0"));
  const [roundOneBook, setRoundOneBook] = useState<NotebookBookVersion | null>(null);
  const [roundTwoBook, setRoundTwoBook] = useState<NotebookBookVersion | null>(null);
  const [roundThreeBook, setRoundThreeBook] = useState<NotebookBookVersion | null>(null);
  const [completedRuns, setCompletedRuns] = useState<CaseSimulation[]>([]);
  const [roundOneRuns, setRoundOneRuns] = useState<CaseSimulation[]>([]);
  const [roundTwoRuns, setRoundTwoRuns] = useState<CaseSimulation[]>([]);
  const [roundThreeRuns, setRoundThreeRuns] = useState<CaseSimulation[]>([]);
  const [openedPageIds, setOpenedPageIds] = useState<Set<string>>(() => new Set());

  const [episodeA, setEpisodeA] = useState<TeachingEpisode>(TEACHING_EPISODE_A);
  const [episodeB, setEpisodeB] = useState<TeachingEpisode>(TEACHING_EPISODE_B);
  const [scopeA, setScopeA] = useState<MemoryScope>("bounded");
  const [scopeB, setScopeB] = useState<MemoryScope>("bounded");
  const [mergeScope, setMergeScope] = useState<MemoryScope>("bounded");
  const [reviewFeedback, setReviewFeedback] = useState<string>();
  const [reviewNotice, setReviewNotice] = useState<string>();
  const [reviewCaseId, setReviewCaseId] = useState<string>();
  const [reviewTranscriptLineId, setReviewTranscriptLineId] = useState<string>();
  const [reviewProposalId, setReviewProposalId] = useState<string>();
  const [reviewTwoCaseId, setReviewTwoCaseId] = useState<string>();
  const [reviewThreeCaseId, setReviewThreeCaseId] = useState<string>();
  const [reviewedRoundTwoCaseIds, setReviewedRoundTwoCaseIds] = useState<Set<string>>(() => new Set());
  const [openedRoundOneCaseIds, setOpenedRoundOneCaseIds] = useState<Set<string>>(() => new Set());
  const [roundOneAssessments, setRoundOneAssessments] = useState<PlayerReviewAssessment[]>([]);
  const [roundOneTeachings, setRoundOneTeachings] = useState<ConfirmedReviewTeaching[]>([]);
  const [roundOneReviewCompleted, setRoundOneReviewCompleted] = useState(false);
  const [roundTwoActions, setRoundTwoActions] = useState<ReviewTwoAction[]>([]);
  const [roundTwoReviewCompleted, setRoundTwoReviewCompleted] = useState(false);
  const [sharedCaseId, setSharedCaseId] = useState<string>();
  const [conflictCaseId, setConflictCaseId] = useState<string>();
  const [mergeProposal, setMergeProposal] = useState<MergeProposal>();
  const [nextHypothesis, setNextHypothesis] = useState("");
  const [wantMore, setWantMore] = useState<boolean>();
  const [replyLessonGenerations, setReplyLessonGenerations] = useState<
    Record<string, ReplyLessonGenerationState>
  >({});
  const reviewConfirmationInFlight = useRef(false);
  const replyLessonAbortRef = useRef<{ key: string; controller: AbortController } | undefined>(undefined);

  useEffect(() => () => replyLessonAbortRef.current?.controller.abort(), []);

  const draftA = useMemo(() => compileMemoryDraft(episodeA, TEACHING_A), [episodeA]);
  const draftB = useMemo(() => compileMemoryDraft(episodeB, TEACHING_B), [episodeB]);

  const reviewContext = useMemo(() => ({
    book,
    runs: roundOneRuns,
    revisionDraftsByFamily: { [draftA.familyId]: draftA },
  }), [book, draftA, roundOneRuns]);
  const authoredReviewProposals = useMemo<readonly TeachingProposal[]>(() => {
    if (!reviewCaseId || !reviewTranscriptLineId) return [];
    if (roundOneTeachings.some((teaching) =>
      teaching.caseId === reviewCaseId && teaching.transcriptLineId === reviewTranscriptLineId)) return [];
    const run = roundOneRuns.find((candidate) => candidate.scenarioId === reviewCaseId);
    const line = run?.transcript.find((candidate) => candidate.id === reviewTranscriptLineId);
    if (!run || line?.speaker !== "vera") return [];
    return getTeachingProposals({
      scenarioId: reviewCaseId,
      transcriptLineId: reviewTranscriptLineId,
    }, reviewContext);
  }, [reviewCaseId, reviewContext, reviewTranscriptLineId, roundOneRuns, roundOneTeachings]);
  const selectedReviewTargetKey = reviewCaseId && reviewTranscriptLineId
    ? reviewTargetKey(reviewCaseId, reviewTranscriptLineId)
    : undefined;
  const selectedReplyLessonGeneration = selectedReviewTargetKey
    ? replyLessonGenerations[selectedReviewTargetKey]
    : undefined;
  const aiReviewProposals = useMemo<readonly TeachingProposal[]>(() => {
    if (
      !reviewCaseId
      || !reviewTranscriptLineId
      || selectedReplyLessonGeneration?.status !== "ready"
      || roundOneTeachings.some((teaching) =>
        teaching.caseId === reviewCaseId && teaching.transcriptLineId === reviewTranscriptLineId)
    ) return [];
    return getTeachingProposals({
      scenarioId: reviewCaseId,
      transcriptLineId: reviewTranscriptLineId,
    }, reviewContext, createReplyLessonSnapshotProvider(selectedReplyLessonGeneration.snapshot))
      .filter((proposal) => proposal.effect.kind === "rewrite_reply");
  }, [
    reviewCaseId,
    reviewContext,
    reviewTranscriptLineId,
    roundOneTeachings,
    selectedReplyLessonGeneration,
  ]);
  const reviewProposals = useMemo<readonly TeachingProposal[]>(
    () => [...authoredReviewProposals, ...aiReviewProposals],
    [aiReviewProposals, authoredReviewProposals],
  );
  const aiProposalIds = useMemo(
    () => new Set(aiReviewProposals.map((proposal) => proposal.id)),
    [aiReviewProposals],
  );

  const abortReplyLessonGeneration = (nextKey?: string) => {
    const active = replyLessonAbortRef.current;
    if (active && active.key !== nextKey) active.controller.abort();
  };

  const beginReplyLessonGeneration = async (
    caseId: string,
    transcriptLineId: string,
    force = false,
  ) => {
    const key = reviewTargetKey(caseId, transcriptLineId);
    const existing = replyLessonGenerations[key];
    if (!force && (existing?.status === "loading" || existing?.status === "ready")) return;
    const run = roundOneRuns.find((candidate) => candidate.scenarioId === caseId);
    const scenario = ROUND_ONE_CASES.find((candidate) => candidate.id === caseId);
    if (!run || !scenario) return;

    let request: ReturnType<typeof buildReplyLessonGenerationRequest>;
    try {
      request = buildReplyLessonGenerationRequest(run, scenario, transcriptLineId);
    } catch {
      return;
    }

    replyLessonAbortRef.current?.controller.abort();
    const controller = new AbortController();
    replyLessonAbortRef.current = { key, controller };
    setReplyLessonGenerations((current) => ({
      ...current,
      [key]: { status: "loading", inputHash: request.inputHash },
    }));
    recorder.record("reply_lesson_generation_requested", stage, {
      caseId,
      transcriptLineId,
      inputHash: request.inputHash,
      promptVersion: REPLY_LESSON_PROMPT_VERSION,
    });

    try {
      const snapshot = await requestReplyLessonSnapshot(request, controller.signal);
      if (controller.signal.aborted || replyLessonAbortRef.current?.controller !== controller) return;
      setReplyLessonGenerations((current) => ({
        ...current,
        [key]: { status: "ready", snapshot },
      }));
      const generatedProposalIds = getTeachingProposals(
        request.target,
        reviewContext,
        createReplyLessonSnapshotProvider(snapshot),
      ).filter((proposal) => proposal.effect.kind === "rewrite_reply").map((proposal) => proposal.id);
      recorder.record("reply_lesson_generation_completed", stage, {
        caseId,
        transcriptLineId,
        inputHash: snapshot.inputHash,
        snapshotId: snapshot.snapshotId,
        providerId: snapshot.providerId,
        model: snapshot.model,
        promptVersion: snapshot.promptVersion,
        latencyMs: snapshot.latencyMs,
        candidateCount: generatedProposalIds.length,
      });
      recorder.record("reply_lesson_candidates_shown", stage, {
        caseId,
        transcriptLineId,
        proposalIds: generatedProposalIds,
        candidateSource: "ai",
        snapshotId: snapshot.snapshotId,
      });
    } catch (error) {
      const failure = error instanceof ReplyLessonGenerationError
        ? error.category
        : "provider_error";
      if (failure === "cancelled" || controller.signal.aborted) {
        const replacement = replyLessonAbortRef.current;
        if (replacement?.controller !== controller && replacement?.key === key) return;
        setReplyLessonGenerations((current) => {
          const generation = current[key];
          if (generation?.status !== "loading" || generation.inputHash !== request.inputHash) return current;
          return {
            ...current,
            [key]: { status: "fallback", inputHash: request.inputHash, failure: "cancelled" },
          };
        });
        recorder.record("reply_lesson_generation_cancelled", stage, {
          caseId,
          transcriptLineId,
          inputHash: request.inputHash,
        });
        return;
      }
      if (replyLessonAbortRef.current?.controller !== controller) return;
      setReplyLessonGenerations((current) => ({
        ...current,
        [key]: { status: "fallback", inputHash: request.inputHash, failure },
      }));
      recorder.record("reply_lesson_generation_failed", stage, {
        caseId,
        transcriptLineId,
        inputHash: request.inputHash,
        failure,
      });
      recorder.record("reply_lesson_fallback_used", stage, {
        caseId,
        transcriptLineId,
        inputHash: request.inputHash,
        failure,
        providerId: AUTHORED_REPLY_LESSON_PROVIDER.id,
      });
    } finally {
      if (replyLessonAbortRef.current?.controller === controller) {
        replyLessonAbortRef.current = undefined;
      }
    }
  };

  const go = (next: V03Stage) => {
    recorder.record("stage_left", stage, { next });
    setStage(next);
    setReviewFeedback(undefined);
    setReviewNotice(undefined);
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    recorder.record("stage_entered", next);
  };

  const start = () => {
    recorder.start("welcome");
    go("coach-a");
  };

  const openPage = (pageId: string) => {
    setOpenedPageIds((current) => new Set([...current, pageId]));
    recorder.record("notebook_page_opened", stage, { pageId });
  };

  const launchBatch = (
    batch: "round-one" | "round-two" | "round-three",
    nextBook: NotebookBookVersion,
  ): readonly CaseSimulation[] => {
    const scenarios = batch === "round-one"
      ? ROUND_ONE_CASES
      : batch === "round-two" ? ROUND_TWO_CASES : ROUND_THREE_CASES;
    const runs = simulateBatch(nextBook, scenarios);
    recordAutomatedBatch(
      recorder,
      batch,
      batch === "round-one"
        ? "第一批完整放权"
        : batch === "round-two" ? "第二批完整放权" : "第三批未知客户",
      runs,
    );
    setCompletedRuns((current) => [
      ...current.filter((existing) => !runs.some((run) => run.scenarioId === existing.scenarioId)),
      ...runs,
    ]);
    if (batch === "round-one") {
      abortReplyLessonGeneration();
      setRoundOneRuns([...runs]);
      setOpenedRoundOneCaseIds(new Set());
      setRoundOneAssessments([]);
      setRoundOneTeachings([]);
      setRoundOneReviewCompleted(false);
      setReplyLessonGenerations({});
    }
    else if (batch === "round-two") {
      setRoundTwoRuns([...runs]);
      setReviewedRoundTwoCaseIds(new Set());
      setRoundTwoActions([]);
      setRoundTwoReviewCompleted(false);
      setSharedCaseId(undefined);
      setConflictCaseId(undefined);
    }
    else setRoundThreeRuns([...runs]);
    return runs;
  };

  const saveLesson = (draft: MemoryDraft, scope: MemoryScope, key: "a" | "b") => {
    const next = saveMemoryDraft(
      book,
      draft,
      [key === "a" ? TEACHING_A : TEACHING_B],
      scope,
      `page-${key}`,
      key === "a" ? "book-a" : "book-ab",
      `lesson-${key}`,
    );
    setBook(next);
    recorder.record("memory_page_saved", stage, {
      pageId: `page-${key}`,
      sourceCaseIds: draft.sourceCaseIds,
      scope,
      sentence: next.pagesById[`page-${key}`].sentence,
    });
    if (key === "a") {
      setRoundOneBook(next);
      launchBatch("round-one", next);
      go("review-one");
    } else {
      setRoundTwoBook(next);
      launchBatch("round-two", next);
      go("review-two");
    }
  };

  const skipLesson = (key: "a" | "b") => {
    const next = skipTeaching(book);
    recorder.record("teaching_skipped", stage, { sourceCaseId: key === "a" ? TEACHING_A.id : TEACHING_B.id });
    if (key === "a") {
      setRoundOneBook(next);
      launchBatch("round-one", next);
      go("review-one");
    } else {
      setRoundTwoBook(next);
      launchBatch("round-two", next);
      go("review-two");
    }
  };

  const completeLiveCoaching = (key: "a" | "b", result: LiveCoachingResult) => {
    const base = key === "a" ? TEACHING_EPISODE_A : TEACHING_EPISODE_B;
    if (result.rejectedTurnIds.length) {
      const next: TeachingEpisode = {
        ...base,
        actionSequence: [...result.actionSequence],
        usedFactIds: [...result.usedFactIds],
        managerMinutes: result.rejectedTurnIds.length * 2,
      };
      if (key === "a") setEpisodeA(next);
      else setEpisodeB(next);
    }
    recorder.record("live_coaching_completed", stage, {
      sourceCaseId: base.caseId,
      rejectedTurnIds: result.rejectedTurnIds,
      usedFactIds: result.usedFactIds,
    });
  };

  const finishReviewOne = () => {
    abortReplyLessonGeneration();
    const taughtLineIds = new Set(roundOneTeachings.map((teaching) => teaching.transcriptLineId));
    recorder.record("review_batch_completed", stage, {
      batch: "round-one",
      openedCaseCount: openedRoundOneCaseIds.size,
      reviewedReplyCount: roundOneAssessments.length,
      approvedReplyCount: roundOneAssessments.filter((assessment) => assessment.verdict === "approved").length,
      needsCoachingReplyCount: roundOneAssessments.filter((assessment) =>
        assessment.verdict === "needs_coaching" && !taughtLineIds.has(assessment.transcriptLineId)).length,
      taughtReplyCount: roundOneTeachings.length,
      finalBookId: book.id,
    });
    setRoundOneReviewCompleted(true);
    setReviewCaseId(undefined);
    setReviewTranscriptLineId(undefined);
    setReviewProposalId(undefined);
    go("coach-b");
  };

  const openReviewCase = (caseId: string) => {
    const completed = completedRuns.some((run) => run.scenarioId === caseId);
    if (!completed || !roundOneRuns.some((run) => run.scenarioId === caseId)) return;
    abortReplyLessonGeneration();
    setReviewCaseId(caseId);
    setReviewTranscriptLineId(undefined);
    setReviewProposalId(undefined);
    setReviewNotice(undefined);
    reviewConfirmationInFlight.current = false;
    setOpenedRoundOneCaseIds((current) => new Set([...current, caseId]));
    recorder.record("case_review_opened", stage, { caseId });
  };

  const leaveReviewCase = () => {
    abortReplyLessonGeneration();
    if (reviewCaseId) {
      const hasReview = roundOneAssessments.some((assessment) => assessment.caseId === reviewCaseId)
        || roundOneTeachings.some((teaching) => teaching.caseId === reviewCaseId);
      recorder.record(hasReview ? "case_review_closed" : "case_review_abandoned", stage, {
        caseId: reviewCaseId,
      });
    }
    setReviewCaseId(undefined);
    setReviewTranscriptLineId(undefined);
    setReviewProposalId(undefined);
    reviewConfirmationInFlight.current = false;
  };

  const openCompletedBatchCase = (
    batch: "round-two" | "round-three",
    runs: readonly CaseSimulation[],
    setSelectedCaseId: (caseId: string | undefined) => void,
    caseId: string,
  ) => {
    if (!runs.some((run) => run.scenarioId === caseId)) return;
    setSelectedCaseId(caseId);
    if (batch === "round-two") {
      setReviewedRoundTwoCaseIds((current) => new Set([...current, caseId]));
    }
    recorder.record("case_review_opened", stage, { caseId, batch });
  };

  const markReviewReply = (transcriptLineId: string) => {
    if (!reviewCaseId) return;
    if (reviewTranscriptLineId === transcriptLineId) {
      abortReplyLessonGeneration();
      setReviewTranscriptLineId(undefined);
      setReviewProposalId(undefined);
      return;
    }
    abortReplyLessonGeneration(reviewTargetKey(reviewCaseId, transcriptLineId));
    setReviewTranscriptLineId(transcriptLineId);
    setReviewProposalId(undefined);
    setReviewNotice(undefined);
    reviewConfirmationInFlight.current = false;
    recorder.record("review_reply_opened", stage, { caseId: reviewCaseId, transcriptLineId });
  };

  const recordReviewAssessment = (verdict: PlayerReviewAssessment["verdict"]) => {
    if (!reviewCaseId || !reviewTranscriptLineId) return;
    if (roundOneTeachings.some((teaching) =>
      teaching.caseId === reviewCaseId && teaching.transcriptLineId === reviewTranscriptLineId)) return;
    const sourceRun = roundOneRuns.find((run) => run.scenarioId === reviewCaseId);
    if (!sourceRun) return;
    const previous = roundOneAssessments.find((assessment) =>
      assessment.caseId === reviewCaseId && assessment.transcriptLineId === reviewTranscriptLineId);
    const assessment: PlayerReviewAssessment = {
      scope: "reply",
      caseId: reviewCaseId,
      transcriptLineId: reviewTranscriptLineId,
      verdict,
      sourceBookVersionId: sourceRun.bookVersionId,
      reviewBookVersionId: book.id,
    };
    setRoundOneAssessments((current) => [
      ...current.filter((candidate) => reviewTargetKey(candidate.caseId, candidate.transcriptLineId)
        !== reviewTargetKey(assessment.caseId, assessment.transcriptLineId)),
      assessment,
    ]);
    setReviewProposalId(undefined);
    recorder.record("review_assessment_recorded", stage, {
      scope: assessment.scope,
      caseId: assessment.caseId,
      transcriptLineId: assessment.transcriptLineId,
      verdict,
      previousVerdict: previous?.verdict ?? null,
      sourceBookVersionId: assessment.sourceBookVersionId,
      reviewBookVersionId: assessment.reviewBookVersionId,
    });
  };

  const approveReviewReply = () => {
    abortReplyLessonGeneration();
    reviewConfirmationInFlight.current = false;
    recordReviewAssessment("approved");
  };

  const requestReviewCoaching = () => {
    if (!reviewCaseId || !reviewTranscriptLineId) return;
    reviewConfirmationInFlight.current = false;
    recordReviewAssessment("needs_coaching");
    recorder.record("vera_reply_marked", stage, {
      caseId: reviewCaseId,
      transcriptLineId: reviewTranscriptLineId,
    });
    recorder.record("teaching_proposal_viewed", stage, {
      caseId: reviewCaseId,
      transcriptLineId: reviewTranscriptLineId,
      proposalIds: authoredReviewProposals.map((proposal) => proposal.id),
      candidateSource: "authored",
      providerId: AUTHORED_REPLY_LESSON_PROVIDER.id,
    });
    void beginReplyLessonGeneration(reviewCaseId, reviewTranscriptLineId);
  };

  const confirmReviewProposal = () => {
    const proposal = reviewProposals.find((candidate) => candidate.id === reviewProposalId);
    if (!proposal || proposal.effect.kind === "keep_book" || !reviewCaseId || !reviewTranscriptLineId) return;
    if (reviewConfirmationInFlight.current) return;
    if (roundOneTeachings.some((teaching) =>
      teaching.caseId === reviewCaseId && teaching.transcriptLineId === reviewTranscriptLineId)) return;
    const candidateSource = aiProposalIds.has(proposal.id) ? "ai" : "authored";
    const aiSnapshot = candidateSource === "ai" && selectedReplyLessonGeneration?.status === "ready"
      ? selectedReplyLessonGeneration.snapshot
      : undefined;
    if (candidateSource === "ai" && !aiSnapshot) {
      setReviewNotice("这条即时建议已经过期，请重新生成后再确认。");
      return;
    }
    reviewConfirmationInFlight.current = true;
    const previousBookId = book.id;
    let next: NotebookBookVersion;
    try {
      next = confirmTeachingProposal(
        proposal,
        reviewContext,
        aiSnapshot
          ? createReplyLessonSnapshotProvider(aiSnapshot)
          : AUTHORED_REPLY_LESSON_PROVIDER,
      );
    } catch (error) {
      reviewConfirmationInFlight.current = false;
      setReviewNotice(error instanceof Error ? `这条教法暂时不能保存：${error.message}` : "这条教法暂时不能保存。");
      return;
    }
    recordTeachingProposalConfirmation(recorder, stage, proposal, book, next);
    const teaching: ConfirmedReviewTeaching = {
      id: `round-one-${roundOneTeachings.length + 1}-${proposal.id}`,
      caseId: reviewCaseId,
      transcriptLineId: reviewTranscriptLineId,
      proposalId: proposal.id,
      effectKind: proposal.effect.kind,
      previousBookId,
      resultingBookId: next.id,
      candidateSource,
      providerId: aiSnapshot
        ? aiSnapshot.providerId
        : proposal.effect.kind === "rewrite_reply"
          ? AUTHORED_REPLY_LESSON_PROVIDER.id
          : "authored-review-engine-v1",
      snapshotId: aiSnapshot?.snapshotId ?? null,
      model: aiSnapshot?.model ?? null,
      promptVersion: aiSnapshot?.promptVersion ?? "authored-review-v1",
      proposalSnapshot: proposal,
    };
    abortReplyLessonGeneration();
    setBook(next);
    setRoundOneTeachings((current) => [...current, teaching]);
    recorder.record("review_item_completed", stage, {
      ...teaching,
      reviewActionId: teaching.id,
    });
    setReviewTranscriptLineId(undefined);
    setReviewProposalId(undefined);
    setReviewNotice("这条教法已经记下。你还可以继续看这一单里的其他回复。");
  };

  const selectReviewProposal = (proposalId: string) => {
    const proposal = reviewProposals.find((candidate) => candidate.id === proposalId);
    if (!proposal) return;
    setReviewProposalId(proposalId);
    const candidateSource = aiProposalIds.has(proposalId) ? "ai" : "authored";
    const aiSnapshot = candidateSource === "ai" && selectedReplyLessonGeneration?.status === "ready"
      ? selectedReplyLessonGeneration.snapshot
      : undefined;
    recorder.record("teaching_proposal_selected", stage, {
      proposalId,
      effectKind: proposal.effect.kind,
      sourceCaseIds: proposal.sourceCaseIds,
      sourceTranscriptLineIds: proposal.sourceTranscriptLineIds,
      candidateSource,
      providerId: aiSnapshot?.providerId
        ?? (proposal.effect.kind === "rewrite_reply"
          ? AUTHORED_REPLY_LESSON_PROVIDER.id
          : "authored-review-engine-v1"),
      snapshotId: aiSnapshot?.snapshotId ?? null,
      model: aiSnapshot?.model ?? null,
      promptVersion: aiSnapshot?.promptVersion ?? "authored-review-v1",
    });
  };

  const finishReviewTwo = () => {
    const actionKinds = roundTwoActions.map((action) => action.kind);
    const legacyAction = actionKinds.length === 0
      ? "keep-current"
      : actionKinds.length === 1
        ? {
            append_note: "note-first-page",
            strike_page: "strike-page",
            merge: "merge",
          }[actionKinds[0]]
        : "multiple-actions";
    setRoundTwoReviewCompleted(true);
    setRoundThreeBook(book);
    recorder.record("review_batch_completed", stage, {
      batch: "round-two",
      openedCaseCount: reviewedRoundTwoCaseIds.size,
      teachingActionCount: roundTwoActions.length,
      finalBookId: book.id,
    });
    recorder.record("review_two_completed", stage, {
      action: legacyAction,
      actions: actionKinds,
      bookVersionId: book.id,
    });
    launchBatch("round-three", book);
    go("end");
  };

  const applyReviewTwoAction = (
    next: NotebookBookVersion,
    kind: ReviewTwoAction["kind"],
    confirmation: string,
  ) => {
    const action: ReviewTwoAction = {
      kind,
      previousBookId: book.id,
      resultingBookId: next.id,
    };
    setBook(next);
    setRoundTwoActions((current) => [...current, action]);
    setReviewFeedback(undefined);
    setReviewNotice(confirmation);
  };

  const showReviewError = (message: string) => {
    setReviewNotice(undefined);
    setReviewFeedback(message);
  };

  const attemptMerge = () => {
    if (book.activePageIds.length !== 2 || !sharedCaseId || !conflictCaseId) {
      showReviewError("先打开两页，并各选一笔共同收益和冲突代价。");
      return;
    }
    if (!reviewedRoundTwoCaseIds.has(sharedCaseId) || !reviewedRoundTwoCaseIds.has(conflictCaseId)) {
      showReviewError("引用客户前，先打开并读完对应的完整处理记录。");
      return;
    }
    if (!book.activePageIds.every((pageId) => openedPageIds.has(pageId))) {
      showReviewError("你还没有完整翻过两页的来源和使用记录。");
      return;
    }
    try {
      const proposal = proposeMerge(book, {
        sourcePageIds: [book.activePageIds[0], book.activePageIds[1]],
        sharedSuccessCaseId: sharedCaseId,
        conflictCaseId,
        observedRuns: roundTwoRuns,
        draft: MERGE_DRAFT,
      });
      setMergeProposal(proposal);
      recorder.record("merge_suggested_by_player", stage, {
        sourcePageIds: proposal.sourcePageIds,
        sharedSuccessCaseId: sharedCaseId,
        conflictCaseId,
      });
      go("merge");
    } catch (error) {
      showReviewError(error instanceof Error
        ? `欧拉没有顺着这个结论点头：${error.message}`
        : "这两笔记录还不足以支撑融合。"
      );
    }
  };

  const acceptCurrentMerge = () => {
    if (!mergeProposal) return;
    const next = acceptMerge(book, mergeProposal, roundTwoRuns, mergeScope, "page-c", "book-c", "review-two-merge");
    recorder.record("merge_page_saved", stage, {
      pageId: "page-c",
      parentPageIds: mergeProposal.sourcePageIds,
      scope: mergeScope,
      sentence: next.pagesById["page-c"].sentence,
    });
    go("review-two");
    applyReviewTwoAction(next, "merge", "融合已经写进小本本。你可以继续复盘，确认看完后再开始下一轮。");
  };

  const noteFirstPage = () => {
    if (!roundTwoBook) return;
    if (!reviewedRoundTwoCaseIds.has(DEADLINE_NOTE.sourceCaseId)) {
      showReviewError("先打开顾棠的完整处理记录，再引用这笔代价补充经验。");
      return;
    }
    const sourceRun = roundTwoRuns.find((run) => run.scenarioId === DEADLINE_NOTE.sourceCaseId);
    if (!sourceRun) {
      showReviewError("缺少这条补充所依据的客户处理记录。");
      return;
    }
    const originalPageId = roundTwoBook.activePageIds[0];
    const pageId = originalPageId ? activeDescendantOf(book, originalPageId) : undefined;
    if (!pageId) {
      showReviewError("小本本里没有可以补充的页面。");
      return;
    }
    if (book.pagesById[pageId].notes.some((note) => note.id === DEADLINE_NOTE.id)) {
      showReviewError("这条时限提醒已经记在小本本里了。");
      return;
    }
    const nextPageId = `${pageId}-deadline-note`;
    const nextBookId = roundTwoActions.length ? `${book.id}-deadline-note` : "book-deadline-note";
    const next = appendPageNote(book, {
      pageId,
      nextPageId,
      nextBookId,
      teachingWindowId: "review-two-deadline-note",
      note: DEADLINE_NOTE,
      sourceRun,
    });
    recorder.record("memory_note_appended", stage, {
      pageId,
      nextPageId,
      noteId: DEADLINE_NOTE.id,
      sourceCaseId: DEADLINE_NOTE.sourceCaseId,
      sourceTranscriptLineIds: DEADLINE_NOTE.sourceTranscriptLineIds,
      sourceFactIds: DEADLINE_NOTE.sourceFactIds,
      nextBookId,
    });
    applyReviewTwoAction(next, "append_note", "这条时限提醒已经记下。你还可以继续检查其他问题。");
  };

  const strikeActivePage = (pageId: string) => {
    const page = book.pagesById[pageId];
    if (!page) return;
    const nextBookId = roundTwoActions.length ? `${book.id}-without-${pageId}` : `book-without-${pageId}`;
    const next = strikePage(book, pageId, nextBookId, `review-two-strike-${pageId}`);
    recorder.record("memory_page_struck", stage, {
      pageId,
      sourceCaseIds: page.sourceCaseIds,
      nextBookId,
    });
    applyReviewTwoAction(next, "strike_page", "这页已经从当前小本本中移除。你还可以继续复盘其他问题。");
  };

  const renderWelcome = () => <section className="v03-view v03-welcome">
    <Kicker>两页经验，三次放权</Kicker>
    <h1>你教过的两位客户，<br />会在欧拉脑子里撞到一起。</h1>
    <p className="v03-lead">先实时辅导她做两单，再把整批客户交给她。她会自己类比、自己选页，也会自信地选错。你可以事后补一句、什么都不教，或者在看见代价后主动提出：这两页也许是一回事。</p>
    <div className="v03-contract">
      <div><strong>你用案例教</strong><span>不写规则，不调模型参数</span></div>
      <div><strong>她独立放权</strong><span>做对和做错都真的发生</span></div>
      <div><strong>成长留下历史</strong><span>来源、翻页与事故都在本子里</span></div>
    </div>
    <PrimaryButton onClick={start}>开始第一轮实时辅导<ArrowRight size={18} /></PrimaryButton>
  </section>;

  const renderCoach = (key: "a" | "b") => {
    const scenario = key === "a" ? TEACHING_A : TEACHING_B;
    const script = scenario.liveCoaching;
    if (!script) return null;
    return <LiveCoachingWorkspace
      key={script.scenarioId}
      label={`实时审批 · ${key === "a" ? "第一段经验" : "第二段经验"}`}
      scenario={scenario}
      script={script}
      onReplyRejected={(turnId, draftText) => recorder.record("live_reply_rejected", stage, {
        sourceCaseId: scenario.id,
        turnId,
        draftText,
      })}
      onReplySent={(turnId, text, revised) => recorder.record("live_reply_sent", stage, {
        sourceCaseId: scenario.id,
        turnId,
        text,
        revised,
      })}
      onComplete={(result) => completeLiveCoaching(key, result)}
      onReviewMemory={() => {
        recorder.record("live_memory_review_requested", stage, { sourceCaseId: scenario.id });
        go(key === "a" ? "lesson-a" : "lesson-b");
      }}
      onSkipMemory={() => skipLesson(key)}
    />;
  };

  const renderLesson = (key: "a" | "b") => {
    const draft = key === "a" ? draftA : draftB;
    const selected = key === "a" ? scopeA : scopeB;
    const setSelected = key === "a" ? setScopeA : setScopeB;
    const source = key === "a" ? TEACHING_A : TEACHING_B;
    return <section className="v03-view narrow">
      <Kicker>案件已经结束，再决定是否长期记住</Kicker>
      <h1>欧拉把 {source.customer} 这一单整理成了一句话。</h1>
      <p className="v03-vera-quote">“{draft.before}<mark>{draft.editablePhrase}</mark>{draft.after}”</p>
      <div className="v03-scope-grid">{draft.options.map((option) => <button className={selected === option.scope ? "selected" : ""} type="button" key={option.scope} onClick={() => setSelected(option.scope)}><span>{SCOPE_COPY[option.scope].label}</span><strong>{draft.before}{option.phrase}{draft.after}</strong><small>{SCOPE_COPY[option.scope].tradeoff}</small></button>)}</div>
      <div className="v03-actions">
        <PrimaryButton onClick={() => saveLesson(draft, selected, key)}><PencilLine size={17} />确认写进小本本</PrimaryButton>
        <SecondaryButton onClick={() => skipLesson(key)}>只改这次，不记进本子</SecondaryButton>
      </div>
    </section>;
  };

  const renderReviewTwo = () => {
    const canHaveConflict = book.activePageIds.length === 2;
    const originalFirstPageId = roundTwoBook?.activePageIds[0];
    const deadlineTargetPageId = originalFirstPageId
      ? activeDescendantOf(book, originalFirstPageId)
      : undefined;
    const deadlineNoteSaved = deadlineTargetPageId
      ? book.pagesById[deadlineTargetPageId].notes.some((note) => note.id === DEADLINE_NOTE.id)
      : false;
    const completion = <div className="v03-review-completion v03-review-two-completion">
      <p><strong>这一批由你决定何时结束</strong><span>已做 {roundTwoActions.length} 次小本本调整</span></p>
      <PrimaryButton onClick={finishReviewTwo}>这批看完了，按当前小本本继续放权</PrimaryButton>
    </div>;
    const workspace = <BatchReviewWorkspace
      label="第二批全部处理记录"
      scenarios={ROUND_TWO_CASES}
      runs={roundTwoRuns}
      book={roundTwoBook ?? book}
      sourceName={sourceName}
      selectedCaseId={reviewTwoCaseId}
      onOpenCase={(caseId) => openCompletedBatchCase("round-two", roundTwoRuns, setReviewTwoCaseId, caseId)}
      onBackToBatch={() => setReviewTwoCaseId(undefined)}
    />;
    if (!canHaveConflict) {
      return <>{workspace}<section className="v03-view">
          <Kicker>继续复盘当前小本本</Kicker><h1>现在的小本本不到两页。你仍可以继续检查，什么时候结束由你决定。</h1>
          <p className="v03-lead">没有保存的经验不会作为隐藏候选页出现。已经做过的调整会保留，你也可以继续补充或移除现有页面。</p>
          <NotebookBook book={book} runs={roundTwoRuns} sourceName={sourceName} openedPageIds={openedPageIds} onOpenPage={openPage} standalone />
          {reviewFeedback ? <p className="v03-feedback"><Warning size={17} />{reviewFeedback}</p> : null}
          {reviewNotice ? <p className="v03-review-notice" role="status">{reviewNotice}</p> : null}
          <div className="v03-actions">
            {deadlineTargetPageId ? <SecondaryButton disabled={!reviewedRoundTwoCaseIds.has(DEADLINE_NOTE.sourceCaseId) || deadlineNoteSaved} onClick={noteFirstPage}>{deadlineNoteSaved ? "时限提醒已经记下" : "给现有经验补一句“赶不上就别只补”"}</SecondaryButton> : null}
            {book.activePageIds.map((pageId) => <DangerButton key={pageId} onClick={() => strikeActivePage(pageId)}>撕下 {sourceName(book.pagesById[pageId].sourceCaseIds[0])} 这页</DangerButton>)}
          </div>
          {completion}
        </section></>;
    }
    return <>{workspace}<section className="v03-view">
        <Kicker>两页经验第一次撞在一起</Kicker><h1>不是系统建议合并。你得先证明：它们真的既有共同收益，也付过冲突代价。</h1>
        <NotebookBook book={book} runs={roundTwoRuns} sourceName={sourceName} openedPageIds={openedPageIds} onOpenPage={openPage} standalone />
        <div className="v03-citation-grid">
          <section><h2>哪一单说明两页有共同收益？</h2>{roundTwoRuns.map((run, index) => <CaseFileChoice key={`shared-${run.scenarioId}`} scenario={ROUND_TWO_CASES[index]} run={run} selected={sharedCaseId === run.scenarioId} disabled={!reviewedRoundTwoCaseIds.has(run.scenarioId)} onClick={() => setSharedCaseId(run.scenarioId)} />)}</section>
          <section><h2>哪一单说明两页发生了代价？</h2>{roundTwoRuns.map((run, index) => <CaseFileChoice key={`conflict-${run.scenarioId}`} scenario={ROUND_TWO_CASES[index]} run={run} selected={conflictCaseId === run.scenarioId} disabled={!reviewedRoundTwoCaseIds.has(run.scenarioId)} onClick={() => setConflictCaseId(run.scenarioId)} />)}</section>
        </div>
        {reviewFeedback ? <p className="v03-feedback"><Warning size={17} />{reviewFeedback}</p> : null}
        {reviewNotice ? <p className="v03-review-notice" role="status">{reviewNotice}</p> : null}
        <div className="v03-actions">
          <SecondaryButton onClick={attemptMerge}><GitMerge size={18} />这两页也许是一回事，和欧拉重新聊聊</SecondaryButton>
          <SecondaryButton disabled={!reviewedRoundTwoCaseIds.has(DEADLINE_NOTE.sourceCaseId) || deadlineNoteSaved} onClick={noteFirstPage}>{deadlineNoteSaved ? "时限提醒已经记下" : "只给第一段经验补一句“赶不上就别只补”"}</SecondaryButton>
          {book.activePageIds.map((pageId) => <DangerButton key={pageId} onClick={() => strikeActivePage(pageId)}>撕下 {sourceName(book.pagesById[pageId].sourceCaseIds[0])} 这页</DangerButton>)}
        </div>
        {completion}
      </section></>;
  };

  const renderMerge = () => {
    if (!mergeProposal) return null;
    return <section className="v03-view narrow">
      <Kicker>你主动提出融合，欧拉负责重说</Kicker><h1>她把两位来源客户摆在一起，试着说出共同经验。</h1>
      <p className="v03-vera-quote">“林茉让我别动整套，周可让我别只看便宜。它们可能都在说：<mark>{MERGE_DRAFT.editablePhrase}</mark>时，要看客户到底什么时候能恢复。”</p>
      <div className="v03-merge-cost"><strong>接受融合会改变什么</strong><p>两页不再独立召回。保存后会回到本批记录，你仍可以继续检查其他问题。</p></div>
      <div className="v03-scope-grid">{MERGE_DRAFT.options.map((option) => <button className={mergeScope === option.scope ? "selected" : ""} type="button" key={option.scope} onClick={() => setMergeScope(option.scope)}><span>{SCOPE_COPY[option.scope].label}</span><strong>{MERGE_DRAFT.before}{option.phrase}{MERGE_DRAFT.after}</strong><small>{SCOPE_COPY[option.scope].tradeoff}</small></button>)}</div>
      <div className="v03-actions"><PrimaryButton onClick={acceptCurrentMerge}><GitMerge size={18} />接受融合，返回这批复盘</PrimaryButton><SecondaryButton onClick={() => { setMergeProposal(undefined); go("review-two"); }}>暂不融合，返回复盘</SecondaryButton></div>
    </section>;
  };

  const exportData = () => {
    recorder.record("session_finished", stage, { wantMore, nextHypothesis, activeBookId: book.id });
    recorder.download({
      teaching: { episodeA, episodeB, scopeA, scopeB, mergeScope },
      activeBook: book,
      books: { roundOneBook, roundTwoBook, roundThreeBook },
      completedRuns,
      mergeProposal,
      reviews: {
        roundOne: {
          assessments: roundOneAssessments,
          confirmedTeachings: roundOneTeachings,
          replyLessonGenerations: Object.entries(replyLessonGenerations).map(([targetKey, generation]) => ({
            targetKey,
            ...generation,
          })),
          openedCaseIds: [...openedRoundOneCaseIds],
          completed: roundOneReviewCompleted,
        },
        roundTwo: {
          actions: roundTwoActions,
          openedCaseIds: [...reviewedRoundTwoCaseIds],
          completed: roundTwoReviewCompleted,
        },
      },
      reflection: { nextHypothesis, wantMore },
    });
  };

  const renderEnd = () => <>
    <BatchReviewWorkspace
      label="第三批全部处理记录"
      scenarios={ROUND_THREE_CASES}
      runs={roundThreeRuns}
      book={roundThreeBook ?? book}
      sourceName={sourceName}
      selectedCaseId={reviewThreeCaseId}
      onOpenCase={(caseId) => openCompletedBatchCase("round-three", roundThreeRuns, setReviewThreeCaseId, caseId)}
      onBackToBatch={() => setReviewThreeCaseId(undefined)}
    />
    <section className="v03-view narrow">
      <Kicker>第三轮放权结束</Kicker><h1>这不是一组配置。是你和欧拉一起留下的成长史。</h1>
      <NotebookBook book={book} runs={completedRuns} sourceName={sourceName} openedPageIds={openedPageIds} onOpenPage={openPage} standalone />
      <label className="v03-field">如果再来一批，你觉得她接下来最可能在哪类客户上出问题？<textarea value={nextHypothesis} onChange={(event) => setNextHypothesis(event.target.value)} /></label>
      <fieldset className="v03-more"><legend>你现在想不想继续看下一批？</legend><label><input type="radio" name="want-more" checked={wantMore === true} onChange={() => setWantMore(true)} /><span>想，我已经有下一轮打算</span></label><label><input type="radio" name="want-more" checked={wantMore === false} onChange={() => setWantMore(false)} /><span>不想，这一轮已经够了</span></label></fieldset>
      <div className="v03-actions"><PrimaryButton disabled={!nextHypothesis.trim() || wantMore === undefined} onClick={exportData}><DownloadSimple size={18} />导出这次成长记录</PrimaryButton></div>
    </section>
  </>;

  let content: ReactNode = renderWelcome();
  if (stage === "coach-a") content = renderCoach("a");
  if (stage === "lesson-a") content = renderLesson("a");
  if (stage === "review-one") content = <ReviewOneWorkspace
    scenarios={ROUND_ONE_CASES}
    runs={roundOneRuns}
    book={roundOneBook ?? book}
    sourceName={sourceName}
    selectedCaseId={reviewCaseId}
    selectedTranscriptLineId={reviewTranscriptLineId}
    selectedProposalId={reviewProposalId}
    proposals={reviewProposals}
    replyLessonGeneration={{
      status: selectedReplyLessonGeneration?.status ?? "idle",
      message: selectedReplyLessonGeneration?.status === "fallback"
        ? replyLessonFailureCopy(selectedReplyLessonGeneration.failure)
        : undefined,
      aiCandidateCount: aiReviewProposals.length,
    }}
    aiProposalIds={aiProposalIds}
    assessments={roundOneAssessments}
    confirmedTeachings={roundOneTeachings}
    notice={reviewNotice}
    onOpenCase={openReviewCase}
    onBackToBatch={leaveReviewCase}
    onMarkReply={markReviewReply}
    onApproveReply={approveReviewReply}
    onRequestCoaching={requestReviewCoaching}
    onSelectProposal={selectReviewProposal}
    onConfirmProposal={confirmReviewProposal}
    onRetryReplyLessonGeneration={reviewCaseId && reviewTranscriptLineId
      ? () => void beginReplyLessonGeneration(reviewCaseId, reviewTranscriptLineId, true)
      : undefined}
    onFinishReview={finishReviewOne}
  />;
  if (stage === "coach-b") content = renderCoach("b");
  if (stage === "lesson-b") content = renderLesson("b");
  if (stage === "review-two") content = renderReviewTwo();
  if (stage === "merge") content = renderMerge();
  if (stage === "end") content = renderEnd();

  return <AppFrame stage={stage} book={book} runs={completedRuns} sourceName={sourceName} openedPageIds={openedPageIds} onOpenPage={openPage}>{content}</AppFrame>;
}
