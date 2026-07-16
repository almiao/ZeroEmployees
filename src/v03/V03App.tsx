import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowRight,
  CheckCircle,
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
  ConversationThread,
  DangerButton,
  FactChoice,
  Kicker,
  NextIcon,
  NotebookBook,
  PrimaryButton,
  SecondaryButton,
  type V03Stage,
} from "./components";
import { partitionTranscript, recordAutomatedBatch } from "./batchReview";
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
import { confirmTeachingProposal, getTeachingProposals } from "./review";
import { recordTeachingProposalConfirmation } from "./reviewTelemetry";
import type {
  CaseSimulation,
  MemoryDraft,
  MemoryScope,
  MergeProposal,
  NotebookBookVersion,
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

export function conversationCountLabel(count: number): string {
  return `${count} 条对话`;
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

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

function episodeWithFocus(
  base: TeachingEpisode,
  fixedFacts: readonly string[],
  focusFactId: string,
): TeachingEpisode {
  return { ...base, usedFactIds: unique([...fixedFacts, focusFactId]) };
}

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

  const [focusA, setFocusA] = useState("ta-evidence");
  const [focusB, setFocusB] = useState("tb-after");
  const [scopeA, setScopeA] = useState<MemoryScope>("bounded");
  const [scopeB, setScopeB] = useState<MemoryScope>("bounded");
  const [mergeScope, setMergeScope] = useState<MemoryScope>("bounded");
  const [reviewFeedback, setReviewFeedback] = useState<string>();
  const [reviewCaseId, setReviewCaseId] = useState<string>();
  const [reviewTranscriptLineId, setReviewTranscriptLineId] = useState<string>();
  const [reviewProposalId, setReviewProposalId] = useState<string>();
  const [reviewTwoCaseId, setReviewTwoCaseId] = useState<string>();
  const [reviewThreeCaseId, setReviewThreeCaseId] = useState<string>();
  const [reviewedRoundTwoCaseIds, setReviewedRoundTwoCaseIds] = useState<Set<string>>(() => new Set());
  const [sharedCaseId, setSharedCaseId] = useState<string>();
  const [conflictCaseId, setConflictCaseId] = useState<string>();
  const [mergeProposal, setMergeProposal] = useState<MergeProposal>();
  const [nextHypothesis, setNextHypothesis] = useState("");
  const [wantMore, setWantMore] = useState<boolean>();

  const episodeA = useMemo(
    () => episodeWithFocus(TEACHING_EPISODE_A, ["ta-localized"], focusA),
    [focusA],
  );
  const episodeB = useMemo(
    () => episodeWithFocus(TEACHING_EPISODE_B, ["tb-urgent", "tb-localized"], focusB),
    [focusB],
  );
  const draftA = useMemo(() => compileMemoryDraft(episodeA, TEACHING_A), [episodeA]);
  const draftB = useMemo(() => compileMemoryDraft(episodeB, TEACHING_B), [episodeB]);

  const reviewContext = useMemo(() => ({
    book,
    runs: roundOneRuns,
    revisionDraftsByFamily: { [draftA.familyId]: draftA },
  }), [book, draftA, roundOneRuns]);
  const reviewProposals = useMemo<readonly TeachingProposal[]>(() => {
    if (!reviewCaseId || !reviewTranscriptLineId) return [];
    const run = roundOneRuns.find((candidate) => candidate.scenarioId === reviewCaseId);
    const line = run?.transcript.find((candidate) => candidate.id === reviewTranscriptLineId);
    if (!run || line?.speaker !== "vera") return [];
    return getTeachingProposals({
      scenarioId: reviewCaseId,
      transcriptLineId: reviewTranscriptLineId,
    }, reviewContext);
  }, [reviewCaseId, reviewContext, reviewTranscriptLineId, roundOneRuns]);

  const go = (next: V03Stage) => {
    recorder.record("stage_left", stage, { next });
    setStage(next);
    setReviewFeedback(undefined);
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
    if (batch === "round-one") setRoundOneRuns([...runs]);
    else if (batch === "round-two") {
      setRoundTwoRuns([...runs]);
      setReviewedRoundTwoCaseIds(new Set());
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

  const finishReviewOne = (next: NotebookBookVersion = book) => {
    setReviewCaseId(undefined);
    setReviewTranscriptLineId(undefined);
    setReviewProposalId(undefined);
    setBook(next);
    go("coach-b");
  };

  const openReviewCase = (caseId: string) => {
    const completed = completedRuns.some((run) => run.scenarioId === caseId);
    if (!completed || !roundOneRuns.some((run) => run.scenarioId === caseId)) return;
    setReviewCaseId(caseId);
    setReviewTranscriptLineId(undefined);
    setReviewProposalId(undefined);
    recorder.record("case_review_opened", stage, { caseId });
  };

  const leaveReviewCase = () => {
    if (reviewCaseId) {
      recorder.record("case_review_abandoned", stage, { caseId: reviewCaseId });
    }
    setReviewCaseId(undefined);
    setReviewTranscriptLineId(undefined);
    setReviewProposalId(undefined);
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
      setReviewTranscriptLineId(undefined);
      setReviewProposalId(undefined);
      return;
    }
    const proposals = getTeachingProposals({
      scenarioId: reviewCaseId,
      transcriptLineId,
    }, reviewContext);
    setReviewTranscriptLineId(transcriptLineId);
    setReviewProposalId(undefined);
    recorder.record("vera_reply_marked", stage, { caseId: reviewCaseId, transcriptLineId });
    recorder.record("teaching_proposal_viewed", stage, {
      caseId: reviewCaseId,
      transcriptLineId,
      proposalIds: proposals.map((proposal) => proposal.id),
    });
  };

  const confirmReviewProposal = () => {
    const proposal = reviewProposals.find((candidate) => candidate.id === reviewProposalId);
    if (!proposal) return;
    const next = confirmTeachingProposal(proposal, reviewContext);
    recordTeachingProposalConfirmation(recorder, stage, proposal, book, next);
    finishReviewOne(next);
  };

  const finalizeReviewTwo = (next: NotebookBookVersion, action: string) => {
    setBook(next);
    setRoundThreeBook(next);
    recorder.record("review_two_completed", stage, { action, bookVersionId: next.id });
    launchBatch("round-three", next);
    go("end");
  };

  const attemptMerge = () => {
    if (!roundTwoBook || roundTwoBook.activePageIds.length !== 2 || !sharedCaseId || !conflictCaseId) {
      setReviewFeedback("先打开两页，并各选一笔共同收益和冲突代价。");
      return;
    }
    if (!reviewedRoundTwoCaseIds.has(sharedCaseId) || !reviewedRoundTwoCaseIds.has(conflictCaseId)) {
      setReviewFeedback("引用客户前，先打开并读完对应的完整处理记录。");
      return;
    }
    if (!roundTwoBook.activePageIds.every((pageId) => openedPageIds.has(pageId))) {
      setReviewFeedback("你还没有完整翻过两页的来源和使用记录。");
      return;
    }
    try {
      const proposal = proposeMerge(roundTwoBook, {
        sourcePageIds: [roundTwoBook.activePageIds[0], roundTwoBook.activePageIds[1]],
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
      setReviewFeedback(error instanceof Error
        ? `欧拉没有顺着这个结论点头：${error.message}`
        : "这两笔记录还不足以支撑融合。"
      );
    }
  };

  const acceptCurrentMerge = () => {
    if (!roundTwoBook || !mergeProposal) return;
    const next = acceptMerge(roundTwoBook, mergeProposal, roundTwoRuns, mergeScope, "page-c", "book-c", "review-two");
    recorder.record("merge_page_saved", stage, {
      pageId: "page-c",
      parentPageIds: mergeProposal.sourcePageIds,
      scope: mergeScope,
      sentence: next.pagesById["page-c"].sentence,
    });
    finalizeReviewTwo(next, "merge");
  };

  const noteFirstPage = () => {
    if (!roundTwoBook) return;
    if (!reviewedRoundTwoCaseIds.has(DEADLINE_NOTE.sourceCaseId)) {
      setReviewFeedback("先打开顾棠的完整处理记录，再引用这笔代价补充经验。");
      return;
    }
    const sourceRun = roundTwoRuns.find((run) => run.scenarioId === DEADLINE_NOTE.sourceCaseId);
    if (!sourceRun) {
      setReviewFeedback("缺少这条补充所依据的客户处理记录。");
      return;
    }
    const pageId = roundTwoBook.activePageIds[0];
    if (!pageId) {
      setReviewFeedback("小本本里没有可以补充的页面。");
      return;
    }
    const nextPageId = `${pageId}-deadline-note`;
    const nextBookId = "book-deadline-note";
    const next = appendPageNote(roundTwoBook, {
      pageId,
      nextPageId,
      nextBookId,
      teachingWindowId: "review-two",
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
    finalizeReviewTwo(next, "note-first-page");
  };

  const strikeActivePage = (pageId: string) => {
    if (!roundTwoBook) return;
    const page = roundTwoBook.pagesById[pageId];
    if (!page) return;
    const nextBookId = `book-without-${pageId}`;
    const next = strikePage(roundTwoBook, pageId, nextBookId, "review-two");
    recorder.record("memory_page_struck", stage, {
      pageId,
      sourceCaseIds: page.sourceCaseIds,
      nextBookId,
    });
    finalizeReviewTwo(next, "strike-page");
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
    const focus = key === "a" ? focusA : focusB;
    const setFocus = key === "a" ? setFocusA : setFocusB;
    const choices = key === "a"
      ? scenario.facts.filter((fact) => ["ta-evidence", "ta-before", "ta-minor"].includes(fact.id))
      : scenario.facts.filter((fact) => ["tb-critical", "tb-after", "tb-whole"].includes(fact.id));
    const opening = partitionTranscript(scenario.openingTranscript);
    return <section className="v03-view">
      <div className="v03-heading"><div><Kicker>实时辅导 · {key === "a" ? "第一段经验" : "第二段经验"}</Kicker><h1>{scenario.customer}：{scenario.title}</h1></div><span>{conversationCountLabel(opening.conversation.length)}</span></div>
      <div className="v03-workspace">
        <ConversationThread lines={opening.conversation} />
        <div className="v03-column">
          <section className="v03-panel"><div className="v03-panel-head"><strong>你在旁边怎么教</strong></div><div className="v03-chat">{opening.coaching.map((line) => <article className="v03-chat-line manager" key={line.id}><span>你</span><p>{line.text}</p></article>)}</div></section>
          <section className="v03-panel"><div className="v03-panel-head"><strong>这单核对了哪些业务记录</strong></div><div className="v03-chat">{opening.businessRecords.map((line) => <article className="v03-chat-line warehouse" key={line.id}><span>业务记录</span><p>{line.text}</p></article>)}</div></section>
          <section className="v03-panel"><div className="v03-panel-head"><strong>让欧拉带走哪条依据</strong></div><div className="v03-facts">{choices.map((fact) => <FactChoice key={fact.id} fact={fact} selected={focus === fact.id} onClick={() => setFocus(fact.id)} />)}</div></section>
          <p className="v03-vera-line">她会先照你选中的依据处理；结束后，再用自己的话总结经验。</p>
          <PrimaryButton onClick={() => {
            recorder.record("live_coaching_completed", stage, { sourceCaseId: scenario.id, focusFactId: focus });
            go(key === "a" ? "lesson-a" : "lesson-b");
          }}>完成这单，听她怎么记<NextIcon /></PrimaryButton>
        </div>
      </div>
    </section>;
  };

  const renderLesson = (key: "a" | "b") => {
    const draft = key === "a" ? draftA : draftB;
    const selected = key === "a" ? scopeA : scopeB;
    const setSelected = key === "a" ? setScopeA : setScopeB;
    const source = key === "a" ? TEACHING_A : TEACHING_B;
    return <section className="v03-view narrow">
      <Kicker>欧拉先说，你再决定是否留下</Kicker>
      <h1>她把 {source.customer} 这一单概括成了一句话。</h1>
      <p className="v03-vera-quote">“{draft.before}<mark>{draft.editablePhrase}</mark>{draft.after}”</p>
      <div className="v03-scope-grid">{draft.options.map((option) => <button className={selected === option.scope ? "selected" : ""} type="button" key={option.scope} onClick={() => setSelected(option.scope)}><span>{SCOPE_COPY[option.scope].label}</span><strong>{draft.before}{option.phrase}{draft.after}</strong><small>{SCOPE_COPY[option.scope].tradeoff}</small></button>)}</div>
      <div className="v03-actions">
        <PrimaryButton onClick={() => saveLesson(draft, selected, key)}><PencilLine size={17} />把这句话存进本子</PrimaryButton>
        <SecondaryButton onClick={() => skipLesson(key)}>这次不教，直接放权</SecondaryButton>
      </div>
    </section>;
  };

  const renderReviewTwo = () => {
    const canHaveConflict = !!roundTwoBook && roundTwoBook.activePageIds.length === 2;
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
          <Kicker>第二次事后回顾</Kicker><h1>这轮没有两页经验撞在一起。你只处理真正存在的本子。</h1>
          <p className="v03-lead">欧拉照现有经验做完了这一批。没有保存的经验不会作为隐藏候选页出现，也不会产生融合入口。</p>
          {roundTwoBook ? <NotebookBook book={roundTwoBook} runs={roundTwoRuns} sourceName={sourceName} openedPageIds={openedPageIds} onOpenPage={openPage} standalone /> : null}
          {reviewFeedback ? <p className="v03-feedback"><Warning size={17} />{reviewFeedback}</p> : null}
          <div className="v03-actions">
            {roundTwoBook?.activePageIds.length ? <SecondaryButton disabled={!reviewedRoundTwoCaseIds.has(DEADLINE_NOTE.sourceCaseId)} onClick={noteFirstPage}>给现有经验补一句“赶不上就别只补”</SecondaryButton> : null}
            <PrimaryButton onClick={() => roundTwoBook && finalizeReviewTwo(roundTwoBook, "keep-current")}>这次不教，按现在的她继续放权</PrimaryButton>
            {roundTwoBook?.activePageIds.map((pageId) => <DangerButton key={pageId} onClick={() => strikeActivePage(pageId)}>撕下 {sourceName(roundTwoBook.pagesById[pageId].sourceCaseIds[0])} 这页</DangerButton>)}
          </div>
        </section></>;
    }
    return <>{workspace}<section className="v03-view">
        <Kicker>两页经验第一次撞在一起</Kicker><h1>不是系统建议合并。你得先证明：它们真的既有共同收益，也付过冲突代价。</h1>
        {roundTwoBook ? <NotebookBook book={roundTwoBook} runs={roundTwoRuns} sourceName={sourceName} openedPageIds={openedPageIds} onOpenPage={openPage} standalone /> : null}
        <div className="v03-citation-grid">
          <section><h2>哪一单说明两页有共同收益？</h2>{roundTwoRuns.map((run, index) => <CaseFileChoice key={`shared-${run.scenarioId}`} scenario={ROUND_TWO_CASES[index]} run={run} selected={sharedCaseId === run.scenarioId} disabled={!reviewedRoundTwoCaseIds.has(run.scenarioId)} onClick={() => setSharedCaseId(run.scenarioId)} />)}</section>
          <section><h2>哪一单说明两页发生了代价？</h2>{roundTwoRuns.map((run, index) => <CaseFileChoice key={`conflict-${run.scenarioId}`} scenario={ROUND_TWO_CASES[index]} run={run} selected={conflictCaseId === run.scenarioId} disabled={!reviewedRoundTwoCaseIds.has(run.scenarioId)} onClick={() => setConflictCaseId(run.scenarioId)} />)}</section>
        </div>
        {reviewFeedback ? <p className="v03-feedback"><Warning size={17} />{reviewFeedback}</p> : null}
        <div className="v03-actions">
          <PrimaryButton onClick={attemptMerge}><GitMerge size={18} />这两页也许是一回事，和欧拉重新聊聊</PrimaryButton>
          <SecondaryButton disabled={!reviewedRoundTwoCaseIds.has(DEADLINE_NOTE.sourceCaseId)} onClick={noteFirstPage}>只给第一段经验补一句“赶不上就别只补”</SecondaryButton>
          <SecondaryButton onClick={() => roundTwoBook && finalizeReviewTwo(roundTwoBook, "keep-separate")}>保留两页，各自继续生活</SecondaryButton>
          {roundTwoBook?.activePageIds.map((pageId) => <DangerButton key={pageId} onClick={() => strikeActivePage(pageId)}>撕下 {sourceName(roundTwoBook.pagesById[pageId].sourceCaseIds[0])} 这页</DangerButton>)}
        </div>
      </section></>;
  };

  const renderMerge = () => {
    if (!mergeProposal || !roundTwoBook) return null;
    return <section className="v03-view narrow">
      <Kicker>你主动提出融合，欧拉负责重说</Kicker><h1>她把两位来源客户摆在一起，试着说出共同经验。</h1>
      <p className="v03-vera-quote">“林茉让我别动整套，周可让我别只看便宜。它们可能都在说：<mark>{MERGE_DRAFT.editablePhrase}</mark>时，要看客户到底什么时候能恢复。”</p>
      <div className="v03-merge-cost"><strong>接受融合会失去什么</strong><p>本轮不能再做其他教学；两页不再独立召回；下一批未知客户不会提前预演。</p></div>
      <div className="v03-scope-grid">{MERGE_DRAFT.options.map((option) => <button className={mergeScope === option.scope ? "selected" : ""} type="button" key={option.scope} onClick={() => setMergeScope(option.scope)}><span>{SCOPE_COPY[option.scope].label}</span><strong>{MERGE_DRAFT.before}{option.phrase}{MERGE_DRAFT.after}</strong><small>{SCOPE_COPY[option.scope].tradeoff}</small></button>)}</div>
      <div className="v03-actions"><PrimaryButton onClick={acceptCurrentMerge}><GitMerge size={18} />接受她的融合，完整放权</PrimaryButton><SecondaryButton onClick={() => finalizeReviewTwo(roundTwoBook, "abandon-merge")}>算了，仍然保留两页</SecondaryButton></div>
    </section>;
  };

  const exportData = () => {
    recorder.record("session_finished", stage, { wantMore, nextHypothesis, activeBookId: book.id });
    recorder.download({
      teaching: { focusA, focusB, scopeA, scopeB, mergeScope },
      activeBook: book,
      books: { roundOneBook, roundTwoBook, roundThreeBook },
      completedRuns,
      mergeProposal,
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
    onOpenCase={openReviewCase}
    onBackToBatch={leaveReviewCase}
    onMarkReply={markReviewReply}
    onSelectProposal={setReviewProposalId}
    onConfirmProposal={confirmReviewProposal}
  />;
  if (stage === "coach-b") content = renderCoach("b");
  if (stage === "lesson-b") content = renderLesson("b");
  if (stage === "review-two") content = renderReviewTwo();
  if (stage === "merge") content = renderMerge();
  if (stage === "end") content = renderEnd();

  return <AppFrame stage={stage} book={book} runs={completedRuns} sourceName={sourceName} openedPageIds={openedPageIds} onOpenPage={openPage}>{content}</AppFrame>;
}
