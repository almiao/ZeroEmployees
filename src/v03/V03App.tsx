import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowRight,
  BookOpenText,
  CheckCircle,
  DownloadSimple,
  GitMerge,
  MagnifyingGlass,
  PencilLine,
  Warning,
} from "@phosphor-icons/react";
import {
  acceptMerge,
  appendPageNote,
  compileMemoryDraft,
  createNotebookBook,
  proposeMerge,
  revisePageScope,
  saveMemoryDraft,
  simulateCase,
  skipTeaching,
  strikePage,
} from "./engine";
import {
  AppFrame,
  CaseFileChoice,
  ChatThread,
  DangerButton,
  FactChoice,
  Kicker,
  NextIcon,
  NotebookBook,
  OutcomeStrip,
  PrimaryButton,
  SecondaryButton,
  TracePanel,
  type V03Stage,
} from "./components";
import {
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
import type {
  CaseSimulation,
  MemoryDraft,
  MemoryScope,
  MergeProposal,
  NotebookBookVersion,
  ScenarioDefinition,
  TeachingEpisode,
} from "./types";
import "./styles.css";

const SCOPE_COPY: Record<MemoryScope, { label: string; tradeoff: string }> = {
  exact: { label: "只记这件", tradeoff: "最稳，但很少替你独立处理新品类。" },
  bounded: { label: "记一类情况", tradeoff: "能迁移，也会在边缘客户上发生冲突。" },
  broad: { label: "说得更宽", tradeoff: "自治最多，也最容易把客户说法当成事实。" },
};

type BatchPhase = "opening" | "reason" | "result";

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

function incident(run: CaseSimulation): boolean {
  return !run.outcome.consequences.factsResolved || run.outcome.consequences.followupWork > 1;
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
  const [openedPageIds, setOpenedPageIds] = useState<Set<string>>(() => new Set());

  const [focusA, setFocusA] = useState("ta-evidence");
  const [focusB, setFocusB] = useState("tb-after");
  const [scopeA, setScopeA] = useState<MemoryScope>("bounded");
  const [scopeB, setScopeB] = useState<MemoryScope>("bounded");
  const [mergeScope, setMergeScope] = useState<MemoryScope>("bounded");
  const [batchIndex, setBatchIndex] = useState(0);
  const [batchPhase, setBatchPhase] = useState<BatchPhase>("opening");

  const [reviewFeedback, setReviewFeedback] = useState<string>();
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

  const roundOneRuns = useMemo(() => simulateBatch(roundOneBook, ROUND_ONE_CASES), [roundOneBook]);
  const roundTwoRuns = useMemo(() => simulateBatch(roundTwoBook, ROUND_TWO_CASES), [roundTwoBook]);
  const roundThreeRuns = useMemo(() => simulateBatch(roundThreeBook, ROUND_THREE_CASES), [roundThreeBook]);

  const go = (next: V03Stage) => {
    recorder.record("stage_left", stage, { next });
    setStage(next);
    setBatchIndex(0);
    setBatchPhase("opening");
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

  const saveLesson = (draft: MemoryDraft, scope: MemoryScope, key: "a" | "b") => {
    const next = saveMemoryDraft(
      book,
      draft,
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
      go("round-one");
    } else {
      setRoundTwoBook(next);
      go("round-two");
    }
  };

  const skipLesson = (key: "a" | "b") => {
    const next = skipTeaching(book);
    recorder.record("teaching_skipped", stage, { sourceCaseId: key === "a" ? TEACHING_A.id : TEACHING_B.id });
    if (key === "a") {
      setRoundOneBook(next);
      go("round-one");
    } else {
      setRoundTwoBook(next);
      go("round-two");
    }
  };

  const finishReviewOne = (next: NotebookBookVersion = book) => {
    setBook(next);
    go("coach-b");
  };

  const addRoundOneNote = () => {
    const pageId = book.activePageIds[0];
    const phantom = roundOneRuns.find((run) => run.scenarioId === "r1-phantom");
    if (!pageId || !phantom || !incident(phantom) || phantom.decision.trace.recalledPageId !== pageId) {
      setReviewFeedback("这次事故没有由当前经验页触发，不能为了显得谨慎就硬补一句。");
      return;
    }
    const next = appendPageNote(book, {
      pageId,
      nextPageId: `${pageId}-v2`,
      nextBookId: "book-a-note",
      teachingWindowId: "review-one",
      note: {
        id: "peng-evidence-note",
        sourceCaseId: "r1-phantom",
        sourceFactIds: ["r1-phantom-2"],
        sentence: "但设备已经正常用过时，先确认是真的缺了。",
        whenAnySignals: ["evidence_conflict", "used_successfully"],
        overrideAction: "hold_and_verify",
      },
    });
    recorder.record("memory_note_appended", stage, {
      pageId,
      sourceCaseId: "r1-phantom",
      sourceFactIds: ["r1-phantom-2"],
    });
    finishReviewOne(next);
  };

  const narrowRoundOnePage = () => {
    const pageId = book.activePageIds[0];
    if (!pageId) {
      setReviewFeedback("小本本里还没有这段经验，不能凭空重说。");
      return;
    }
    const next = revisePageScope(
      book,
      pageId,
      draftA,
      "exact",
      `${pageId}-narrow`,
      "book-a-narrow",
      "review-one",
    );
    recorder.record("memory_page_rephrased", stage, {
      pageId,
      nextPageId: `${pageId}-narrow`,
      sourceCaseIds: next.pagesById[`${pageId}-narrow`].sourceCaseIds,
      scope: "exact",
    });
    finishReviewOne(next);
  };

  const finalizeReviewTwo = (next: NotebookBookVersion, action: string) => {
    setBook(next);
    setRoundThreeBook(next);
    recorder.record("review_two_completed", stage, { action, bookVersionId: next.id });
    go("round-three");
  };

  const attemptMerge = () => {
    if (!roundTwoBook || roundTwoBook.activePageIds.length !== 2 || !sharedCaseId || !conflictCaseId) {
      setReviewFeedback("先打开两页，并各选一笔共同收益和冲突代价。");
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
        ? `薇拉没有顺着这个结论点头：${error.message}`
        : "这两笔记录还不足以支撑融合。"
      );
    }
  };

  const acceptCurrentMerge = () => {
    if (!roundTwoBook || !mergeProposal) return;
    const next = acceptMerge(roundTwoBook, mergeProposal, mergeScope, "page-c", "book-c", "review-two");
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
    const pageId = roundTwoBook.activePageIds[0];
    if (!pageId) {
      setReviewFeedback("小本本里没有可以补充的页面。");
      return;
    }
    const next = appendPageNote(roundTwoBook, {
      pageId,
      nextPageId: `${pageId}-deadline-note`,
      nextBookId: "book-deadline-note",
      teachingWindowId: "review-two",
      note: {
        id: "deadline-note",
        sourceCaseId: "r2-costly-conflict",
        sourceFactIds: ["r2-costly-conflict-5"],
        sentence: "但单补赶不上客户真正要用的时候，就换能按时恢复的方案。",
        whenAnySignals: ["restoration_after_need"],
        overrideAction: "replace_unit",
      },
    });
    finalizeReviewTwo(next, "note-first-page");
  };

  const strikeActivePage = (pageId: string) => {
    if (!roundTwoBook) return;
    const next = strikePage(roundTwoBook, pageId, `book-without-${pageId}`, "review-two");
    finalizeReviewTwo(next, "strike-page");
  };

  const recordReason = (run: CaseSimulation, batchLabel: string) => {
    recorder.record("auto_case_started", stage, { caseId: run.scenarioId, batch: batchLabel });
    recorder.record("notebook_candidates_recalled", stage, {
      caseId: run.scenarioId,
      candidatePageIds: run.decision.trace.candidatePages.map((candidate) => candidate.pageId),
      recalledPageId: run.decision.trace.recalledPageId,
      personalityReason: run.decision.trace.personalityReason,
    });
    setBatchPhase("reason");
  };

  const recordResult = (run: CaseSimulation) => {
    recorder.record("business_action_executed", stage, { caseId: run.scenarioId, action: run.decision.action });
    recorder.record("customer_outcome_revealed", stage, { caseId: run.scenarioId, outcome: run.outcome });
    setCompletedRuns((current) => current.some((item) => item.scenarioId === run.scenarioId) ? current : [...current, run]);
    setBatchPhase("result");
  };

  const nextBatchCase = (runs: readonly CaseSimulation[], next: V03Stage) => {
    if (batchIndex >= runs.length - 1) go(next);
    else {
      setBatchIndex((index) => index + 1);
      setBatchPhase("opening");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const renderWelcome = () => <section className="v03-view v03-welcome">
    <Kicker>两页经验，三次放权</Kicker>
    <h1>你教过的两位客户，<br />会在薇拉脑子里撞到一起。</h1>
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
    return <section className="v03-view">
      <div className="v03-heading"><div><Kicker>实时辅导 · {key === "a" ? "第一段经验" : "第二段经验"}</Kicker><h1>{scenario.customer}：{scenario.title}</h1></div><span>{scenario.openingTranscript.length} 轮真实对话</span></div>
      <div className="v03-workspace">
        <ChatThread lines={scenario.openingTranscript} />
        <div className="v03-column">
          <section className="v03-panel"><div className="v03-panel-head"><strong>你要她记住哪层事实</strong><span>这会成为经验来源</span></div><div className="v03-facts">{choices.map((fact) => <FactChoice key={fact.id} fact={fact} selected={focus === fact.id} onClick={() => setFocus(fact.id)} />)}</div></section>
          <p className="v03-vera-line">薇拉：“我先照你这次真正抓住的事实去做。做完以后，我再说自己学到了什么。”</p>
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
      <Kicker>薇拉先说，你再决定是否留下</Kicker>
      <h1>她把 {source.customer} 这一单概括成了一句话。</h1>
      <p className="v03-vera-quote">“{draft.before}<mark>{draft.editablePhrase}</mark>{draft.after}”</p>
      <div className="v03-scope-grid">{draft.options.map((option) => <button className={selected === option.scope ? "selected" : ""} type="button" key={option.scope} onClick={() => setSelected(option.scope)}><span>{SCOPE_COPY[option.scope].label}</span><strong>{draft.before}{option.phrase}{draft.after}</strong><small>{SCOPE_COPY[option.scope].tradeoff}</small></button>)}</div>
      <div className="v03-actions">
        <PrimaryButton onClick={() => saveLesson(draft, selected, key)}><PencilLine size={17} />把这句话存进本子</PrimaryButton>
        <SecondaryButton onClick={() => skipLesson(key)}>这次不教，直接放权</SecondaryButton>
      </div>
    </section>;
  };

  const renderBatch = (
    label: string,
    cases: readonly ScenarioDefinition[],
    runs: readonly CaseSimulation[],
    snapshot: NotebookBookVersion | null,
    next: V03Stage,
  ) => {
    const run = runs[batchIndex];
    const scenario = cases[batchIndex];
    if (!run || !scenario || !snapshot) return null;
    const visibleFacts = batchPhase === "result"
      ? [...run.knownFacts, ...run.revealedFacts]
      : run.knownFacts;
    return <section className="v03-view">
      <div className="v03-heading"><div><Kicker>{label} · {batchIndex + 1} / {runs.length}</Kicker><h1>{scenario.customer}：{scenario.title}</h1></div><span>薇拉独立处理</span></div>
      <div className="v03-workspace">
        <div className="v03-column">
          <ChatThread lines={batchPhase === "result" ? run.transcript : scenario.openingTranscript} />
          <div className="v03-records">{visibleFacts.map((fact) => <div key={fact.id}><span>{run.revealedFacts.some((revealed) => revealed.id === fact.id) ? "事后记录" : fact.source === "customer" ? "客户" : fact.source === "warehouse" ? "仓库" : "记录"}</span><p>{fact.visibleText}</p></div>)}</div>
        </div>
        <div className="v03-column">
          {batchPhase === "opening" ? <div className="v03-wait"><BookOpenText size={26} /><strong>这单已经发生，先看她当时想起了什么。</strong><p>你可以查看本子，但不能撤回已经发生的结果。</p></div> : <TracePanel run={run} book={snapshot} sourceName={sourceName} />}
          {batchPhase === "opening" ? <PrimaryButton onClick={() => recordReason(run, label)}>看她先翻了哪一页<NextIcon /></PrimaryButton> : batchPhase === "reason" ? <PrimaryButton onClick={() => recordResult(run)}>看她真正做了什么<NextIcon /></PrimaryButton> : (
            <>
              <section className={`v03-result${incident(run) ? " incident" : ""}`}><span>已经执行</span><strong>{run.decision.text}</strong><p>{run.outcome.summary}</p></section>
              <OutcomeStrip run={run} />
              <PrimaryButton onClick={() => nextBatchCase(runs, next)}>{batchIndex === runs.length - 1 ? "这一批结束" : "看下一位客户"}<NextIcon /></PrimaryButton>
            </>
          )}
        </div>
      </div>
    </section>;
  };

  const renderReviewOne = () => {
    const phantom = roundOneRuns.find((run) => run.scenarioId === "r1-phantom");
    return <section className="v03-view">
      <Kicker>第一次事后回顾</Kicker><h1>她做完了。你要不要把这次代价交给她？</h1>
      <div className="v03-review-grid">{roundOneRuns.map((run) => <article className={incident(run) ? "incident" : ""} key={run.scenarioId}><span>{run.customer}</span><strong>{run.outcome.summary}</strong><small>{run.decision.trace.recalledPageId ? "翻过本" : "没翻本"} · 后续 {run.outcome.consequences.followupWork} 项</small></article>)}</div>
      {phantom ? <div className="v03-evidence"><MagnifyingGlass size={20} /><div><strong>彭昊留下的反证</strong><p>{phantom.revealedFacts.find((fact) => fact.signal === "evidence_conflict")?.visibleText}</p></div></div> : null}
      {reviewFeedback ? <p className="v03-feedback"><Warning size={17} />{reviewFeedback}</p> : null}
      <div className="v03-actions">
        <PrimaryButton onClick={addRoundOneNote}>把反证补在触发事故的页下</PrimaryButton>
        <SecondaryButton onClick={narrowRoundOnePage}>让她重说，只保留同款客户</SecondaryButton>
        <SecondaryButton onClick={() => finishReviewOne(book)}>这次不教，保留现在的她</SecondaryButton>
      </div>
    </section>;
  };

  const renderReviewTwo = () => {
    const canHaveConflict = !!roundTwoBook && roundTwoBook.activePageIds.length === 2;
    if (!canHaveConflict) {
      return <section className="v03-view">
        <Kicker>第二次事后回顾</Kicker><h1>这轮没有两页经验撞在一起。你只处理真正存在的本子。</h1>
        <p className="v03-lead">薇拉照现有经验做完了这一批。没有保存的经验不会作为隐藏候选页出现，也不会产生融合入口。</p>
        {roundTwoBook ? <NotebookBook book={roundTwoBook} runs={roundTwoRuns} sourceName={sourceName} openedPageIds={openedPageIds} onOpenPage={openPage} standalone /> : null}
        <div className="v03-review-grid">{roundTwoRuns.map((run) => <article className={incident(run) ? "incident" : ""} key={run.scenarioId}><span>{run.customer}</span><strong>{run.outcome.summary}</strong><small>{run.decision.trace.recalledPageId ? "翻过现有页" : "没有合适经验"} · 后续 {run.outcome.consequences.followupWork} 项</small></article>)}</div>
        {reviewFeedback ? <p className="v03-feedback"><Warning size={17} />{reviewFeedback}</p> : null}
        <div className="v03-actions">
          {roundTwoBook?.activePageIds.length ? <SecondaryButton onClick={noteFirstPage}>给现有经验补一句“赶不上就别只补”</SecondaryButton> : null}
          <PrimaryButton onClick={() => roundTwoBook && finalizeReviewTwo(roundTwoBook, "keep-current")}>这次不教，按现在的她继续放权</PrimaryButton>
          {roundTwoBook?.activePageIds.map((pageId) => <DangerButton key={pageId} onClick={() => strikeActivePage(pageId)}>撕下 {sourceName(roundTwoBook.pagesById[pageId].sourceCaseIds[0])} 这页</DangerButton>)}
        </div>
      </section>;
    }
    return <section className="v03-view">
      <Kicker>两页经验第一次撞在一起</Kicker><h1>不是系统建议合并。你得先证明：它们真的既有共同收益，也付过冲突代价。</h1>
      {roundTwoBook ? <NotebookBook book={roundTwoBook} runs={roundTwoRuns} sourceName={sourceName} openedPageIds={openedPageIds} onOpenPage={openPage} standalone /> : null}
      <div className="v03-citation-grid">
        <section><h2>哪一单说明两页有共同收益？</h2>{roundTwoRuns.map((run, index) => <CaseFileChoice key={`shared-${run.scenarioId}`} scenario={ROUND_TWO_CASES[index]} run={run} selected={sharedCaseId === run.scenarioId} onClick={() => setSharedCaseId(run.scenarioId)} />)}</section>
        <section><h2>哪一单说明两页发生了代价？</h2>{roundTwoRuns.map((run, index) => <CaseFileChoice key={`conflict-${run.scenarioId}`} scenario={ROUND_TWO_CASES[index]} run={run} selected={conflictCaseId === run.scenarioId} onClick={() => setConflictCaseId(run.scenarioId)} />)}</section>
      </div>
      {reviewFeedback ? <p className="v03-feedback"><Warning size={17} />{reviewFeedback}</p> : null}
      <div className="v03-actions">
        <PrimaryButton onClick={attemptMerge}><GitMerge size={18} />这两页也许是一回事，和薇拉重新聊聊</PrimaryButton>
        <SecondaryButton onClick={noteFirstPage}>只给第一段经验补一句“赶不上就别只补”</SecondaryButton>
        <SecondaryButton onClick={() => roundTwoBook && finalizeReviewTwo(roundTwoBook, "keep-separate")}>保留两页，各自继续生活</SecondaryButton>
        {roundTwoBook?.activePageIds.map((pageId) => <DangerButton key={pageId} onClick={() => strikeActivePage(pageId)}>撕下 {sourceName(roundTwoBook.pagesById[pageId].sourceCaseIds[0])} 这页</DangerButton>)}
      </div>
    </section>;
  };

  const renderMerge = () => {
    if (!mergeProposal || !roundTwoBook) return null;
    return <section className="v03-view narrow">
      <Kicker>你主动提出融合，薇拉负责重说</Kicker><h1>她把两位来源客户摆在一起，试着说出共同经验。</h1>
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

  const renderEnd = () => <section className="v03-view narrow">
    <Kicker>第三轮放权结束</Kicker><h1>这不是一组配置。是你和薇拉一起留下的成长史。</h1>
    <NotebookBook book={book} runs={completedRuns} sourceName={sourceName} openedPageIds={openedPageIds} onOpenPage={openPage} standalone />
    <label className="v03-field">如果再来一批，你觉得她接下来最可能在哪类客户上出问题？<textarea value={nextHypothesis} onChange={(event) => setNextHypothesis(event.target.value)} /></label>
    <fieldset className="v03-more"><legend>你现在想不想继续看下一批？</legend><label><input type="radio" name="want-more" checked={wantMore === true} onChange={() => setWantMore(true)} /><span>想，我已经有下一轮打算</span></label><label><input type="radio" name="want-more" checked={wantMore === false} onChange={() => setWantMore(false)} /><span>不想，这一轮已经够了</span></label></fieldset>
    <div className="v03-actions"><PrimaryButton disabled={!nextHypothesis.trim() || wantMore === undefined} onClick={exportData}><DownloadSimple size={18} />导出这次成长记录</PrimaryButton></div>
  </section>;

  let content: ReactNode = renderWelcome();
  if (stage === "coach-a") content = renderCoach("a");
  if (stage === "lesson-a") content = renderLesson("a");
  if (stage === "round-one") content = renderBatch("第一批完整放权", ROUND_ONE_CASES, roundOneRuns, roundOneBook, "review-one");
  if (stage === "review-one") content = renderReviewOne();
  if (stage === "coach-b") content = renderCoach("b");
  if (stage === "lesson-b") content = renderLesson("b");
  if (stage === "round-two") content = renderBatch("第二批完整放权", ROUND_TWO_CASES, roundTwoRuns, roundTwoBook, "review-two");
  if (stage === "review-two") content = renderReviewTwo();
  if (stage === "merge") content = renderMerge();
  if (stage === "round-three") content = renderBatch("第三批未知客户", ROUND_THREE_CASES, roundThreeRuns, roundThreeBook, "end");
  if (stage === "end") content = renderEnd();

  return <AppFrame stage={stage} book={book} runs={completedRuns} sourceName={sourceName} openedPageIds={openedPageIds} onOpenPage={openPage}>{content}</AppFrame>;
}
