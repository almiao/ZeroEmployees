import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowCounterClockwise,
  ArrowRight,
  BookOpenText,
  CheckCircle,
  DownloadSimple,
  MagnifyingGlass,
  PencilLine,
  PushPin,
  Warning,
} from "@phosphor-icons/react";
import {
  AppFrame,
  ChatThread,
  FactButton,
  Kicker,
  NotebookPage,
  OutcomeStrip,
  PrimaryButton,
  Rating,
  SecondaryButton,
  type ChatLine,
  type NotebookPageView,
  type V022Stage,
} from "./components";
import {
  advanceKnownFacts,
  appendPageNote,
  compileMemoryDraft,
  initialKnownFacts,
  saveMemoryDraft,
  simulateCase,
  strikeLastNote,
} from "./engine";
import {
  DEFAULT_BASE_DISPOSITION,
  DEFAULT_HARD_POLICIES,
  PENG_HAO,
  PENG_HAO_NOTE_EVIDENCE_IDS,
  V022_HOLDOUT_CASES,
  V022_SHIFT_CASES,
  V022_TEACHING_CASE,
} from "./scenario";
import { V022TelemetryRecorder } from "./telemetry";
import type {
  AuthoredOutcome,
  BusinessAction,
  CaseSimulation,
  KnownFact,
  KnownFacts,
  MemoryDraft,
  MemoryScope,
  NotebookPageVersion,
  ScenarioDefinition,
  TeachingEpisode,
  TranscriptLine,
} from "./types";
import "./styles.css";

const MANAGER_MINUTES_START = 24;

const ACTION_LABELS: Record<BusinessAction, string> = {
  refund: "整单退款",
  dispatch_part: "补发缺失部分",
  replace_unit: "换回完整商品",
  hold_and_verify: "停住，交经理复核",
  isolate_and_replace: "保持停用并换回",
};

const SOURCE_LABELS: Record<KnownFact["source"], string> = {
  customer: "客户原话",
  order: "订单记录",
  warehouse: "仓库记录",
  account: "账户记录",
  device: "设备记录",
  policy: "安全底线",
};

const GOAL_LABELS = {
  met_now: "现在达成",
  met_later: "稍后达成",
  partially_met: "部分达成",
  unmet: "没有达成",
} as const;

const SCOPE_META: Record<MemoryScope, { label: string; short: string; tradeoff: string }> = {
  exact_item: {
    label: "只记同款滤篮",
    short: "最窄",
    tradeoff: "最稳，但不同商品的小配件都会来问你。",
  },
  small_part: {
    label: "记所有可单补的小件",
    short: "一类小件",
    tradeoff: "能多做一类事，关键大件仍交给你。",
  },
  any_localized_item: {
    label: "只要少一样东西都先补",
    short: "说得最宽",
    tradeoff: "自治最多，也最容易把客户一句话当成事实。",
  },
};

interface Reflection {
  colleagueMoment: string;
  quizMoment: string;
  causalExplanation: string;
  colleagueVsQuiz: number;
  strategyVisible: number;
  veraConcrete: number;
}

interface HoldoutAnswer {
  caseId: string;
  predictsRecall: boolean;
  predictedAction: BusinessAction;
  reason: string;
  confidence: number;
  optionOrder: BusinessAction[];
  responseMs: number;
}

const EMPTY_REFLECTION: Reflection = {
  colleagueMoment: "",
  quizMoment: "",
  causalExplanation: "",
  colleagueVsQuiz: 0,
  strategyVisible: 0,
  veraConcrete: 0,
};

function toChatLines(lines: readonly TranscriptLine[]): ChatLine[] {
  return lines.map((line, index) => ({
    id: `${index}-${line.speaker}-${line.text.slice(0, 9)}`,
    speaker: line.speaker === "warehouse" || line.speaker === "system" ? "record" : line.speaker,
    name: line.speaker === "customer" ? "客户" : line.speaker === "vera" ? "薇拉" : line.speaker === "warehouse" ? "仓库" : "工作台",
    text: line.text,
  }));
}

function lastDecision(simulation: CaseSimulation) {
  return simulation.decisions[simulation.decisions.length - 1];
}

function recalledDecision(simulation: CaseSimulation) {
  return simulation.decisions.find((decision) => decision.trace.recalledPageId) ?? lastDecision(simulation);
}

function pageWasRecalled(simulation: CaseSimulation): boolean {
  return simulation.decisions.some((decision) => decision.trace.recalledPageId !== null);
}

function factById(scenario: ScenarioDefinition, factId: string | undefined): KnownFact | undefined {
  return factId ? scenario.facts.find((fact) => fact.id === factId) : undefined;
}

function outcomeOpen(outcome: AuthoredOutcome): boolean {
  return !outcome.consequences.hardConstraints.factsResolved
    || outcome.consequences.tradeoffs.customerGoal === "unmet"
    || outcome.consequences.tradeoffs.customerGoal === "partially_met";
}

function shuffle<T>(values: readonly T[]): T[] {
  const copy = [...values];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[target]] = [copy[target], copy[index]];
  }
  return copy;
}

function actionOptions(scenario: ScenarioDefinition): BusinessAction[] {
  return Object.keys(scenario.outcomes) as BusinessAction[];
}

function recallCopy(simulation: CaseSimulation, page: NotebookPageVersion): string {
  const decision = recalledDecision(simulation);
  if (!decision.trace.recalledPageId) return "她没有翻到林茉这一页。这单会停下来交给经理。";
  const matched = decision.trace.matchedFactIds
    .map((id) => simulation.finalKnownFacts.find((fact) => fact.id === id)?.visibleText)
    .map((value) => value?.replace(/[。！？；]+$/u, ""))
    .filter(Boolean)
    .slice(0, 2)
    .join("；");
  if (decision.trace.appliedNoteIds.length) return `她翻到林茉这一页，也看见了页下补充。${matched}`;
  return `她翻到林茉这一页。她觉得这单符合“${page.selectedPhrase}”。${matched}`;
}

function makePageView(
  page: NotebookPageVersion | null,
  completed: readonly { scenario: ScenarioDefinition; simulation: CaseSimulation }[],
): NotebookPageView | null {
  if (!page) return null;
  const uses = completed.filter(({ simulation }) => pageWasRecalled(simulation)).map(({ scenario, simulation }) => ({
    id: `${scenario.id}-${page.id}`,
    customer: scenario.customer,
    result: `${simulation.outcome.summary} 支出 ¥${simulation.outcome.consequences.tradeoffs.cashSpent}，后续 ${simulation.outcome.consequences.tradeoffs.followupWork} 项`,
    tone: outcomeOpen(simulation.outcome) ? "open" as const : "good" as const,
  }));
  return {
    sentence: page.sentence,
    source: "林茉",
    scopeLabel: SCOPE_META[page.scope].short,
    notes: page.notes.map((note) => ({ id: note.id, sentence: note.sentence, source: note.sourceCaseId === PENG_HAO.id ? "彭昊单" : "林茉单" })),
    uses,
  };
}

export function V022App() {
  const recorder = useMemo(() => new V022TelemetryRecorder(), []);
  const [started, setStarted] = useState(false);
  const [stage, setStage] = useState<V022Stage>("welcome");

  const [rescueFacts, setRescueFacts] = useState<KnownFacts>(() => initialKnownFacts(V022_TEACHING_CASE));
  const [rescueTranscript, setRescueTranscript] = useState<TranscriptLine[]>(() => [...V022_TEACHING_CASE.openingTranscript]);
  const [checkedArrival, setCheckedArrival] = useState(false);
  const [selectedTeachingFactId, setSelectedTeachingFactId] = useState<string>();
  const [rescueDraft, setRescueDraft] = useState(V022_TEACHING_CASE.proposalText.refund ?? "");
  const [rescueRewritten, setRescueRewritten] = useState(false);
  const [rescueNudge, setRescueNudge] = useState<string>();
  const [episode, setEpisode] = useState<TeachingEpisode>();

  const [lessonResaid, setLessonResaid] = useState(false);
  const [scopeEditorOpen, setScopeEditorOpen] = useState(false);
  const [selectedScope, setSelectedScope] = useState<MemoryScope>("any_localized_item");
  const [savedPage, setSavedPage] = useState<NotebookPageVersion>();

  const [shiftIndex, setShiftIndex] = useState(0);
  const [shiftPhase, setShiftPhase] = useState<"recall" | "result">("recall");
  const [completedShiftCount, setCompletedShiftCount] = useState(0);
  const [auditCaseId, setAuditCaseId] = useState<string>();
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<string>();
  const [auditFeedback, setAuditFeedback] = useState<string>();
  const [revisedPage, setRevisedPage] = useState<NotebookPageVersion>();

  const [reflection, setReflection] = useState<Reflection>(EMPTY_REFLECTION);
  const [holdoutIndex, setHoldoutIndex] = useState(0);
  const [predictsRecall, setPredictsRecall] = useState<boolean>();
  const [predictedAction, setPredictedAction] = useState<BusinessAction>();
  const [predictionReason, setPredictionReason] = useState("");
  const [predictionConfidence, setPredictionConfidence] = useState(0);
  const [holdoutAnswers, setHoldoutAnswers] = useState<HoldoutAnswer[]>([]);
  const [rolledBackPage, setRolledBackPage] = useState<NotebookPageVersion>();

  const shiftRecallRecorded = useRef(new Set<string>());
  const holdoutPresentedAt = useRef(0);
  const holdoutFeedbackRecorded = useRef(false);

  const draft: MemoryDraft | null = useMemo(
    () => episode ? compileMemoryDraft(episode, V022_TEACHING_CASE) : null,
    [episode],
  );
  const lessonDraft: MemoryDraft | null = useMemo(() => {
    if (!draft || !lessonResaid) return draft;
    return {
      ...draft,
      before: "以后碰到",
      after: "，我就只处理那一件，不动整套。",
    };
  }, [draft, lessonResaid]);

  const pageBeforeReview = savedPage ?? null;
  const frozenPage = revisedPage ?? savedPage ?? null;
  const activePage = rolledBackPage ?? frozenPage;

  const shiftRuns = useMemo(() => {
    if (!pageBeforeReview) return [];
    return V022_SHIFT_CASES.map((scenario) => ({
      scenario,
      simulation: simulateCase({
        scenario,
        baseDisposition: DEFAULT_BASE_DISPOSITION,
        notebookPage: pageBeforeReview,
        hardPolicies: DEFAULT_HARD_POLICIES,
      }),
    }));
  }, [pageBeforeReview]);

  const completedRuns = shiftRuns.slice(0, completedShiftCount);
  const pageView = makePageView(activePage, completedRuns);

  const holdoutRuns = useMemo(() => {
    if (!frozenPage) return [];
    return V022_HOLDOUT_CASES.map((scenario) => ({
      scenario,
      simulation: simulateCase({
        scenario,
        baseDisposition: DEFAULT_BASE_DISPOSITION,
        notebookPage: frozenPage,
        hardPolicies: DEFAULT_HARD_POLICIES,
      }),
    }));
  }, [frozenPage]);

  const holdoutOrders = useMemo(
    () => V022_HOLDOUT_CASES.map((scenario) => shuffle(actionOptions(scenario))),
    [],
  );

  const rescueSpent = !started ? 0
    : !rescueFacts.some((fact) => fact.id === "lin-localized") ? 0
      : !checkedArrival ? 1
        : !rescueRewritten ? 3
          : 4;
  const usedManagerMinutes = rescueSpent + completedRuns.reduce(
    (total, run) => total + run.simulation.outcome.consequences.tradeoffs.managerMinutes,
    0,
  );
  const managerMinutes = Math.max(0, MANAGER_MINUTES_START - (started ? usedManagerMinutes : 0));

  useEffect(() => {
    if (started) recorder.record("stage_entered", stage);
  }, [recorder, stage, started]);

  useEffect(() => {
    if (stage !== "lesson" || !draft) return;
    recorder.record("lesson_sentence_proposed", stage, {
      caseId: V022_TEACHING_CASE.id,
      candidatePageId: "lin-mo-page-v1",
      sentence: `${draft.before}${draft.editablePhrase}${draft.after}`,
      editablePhrase: draft.editablePhrase,
    });
  }, [draft, recorder, stage]);

  useEffect(() => {
    if (stage !== "shift-run" || !pageBeforeReview) return;
    const run = shiftRuns[shiftIndex];
    if (!run || shiftPhase !== "recall" || shiftRecallRecorded.current.has(run.scenario.id)) return;
    shiftRecallRecorded.current.add(run.scenario.id);
    const decision = recalledDecision(run.simulation);
    const caseRunId = `shift-${run.scenario.id}`;
    recorder.record("auto_case_started", stage, { caseRunId, caseId: run.scenario.id, pageVersionId: pageBeforeReview.id });
    recorder.record(decision.trace.recalledPageId ? "memory_page_recalled" : "memory_page_not_recalled", stage, {
      caseRunId,
      caseId: run.scenario.id,
      pageId: decision.trace.recalledPageId,
      pageVersionId: pageBeforeReview.id,
      triggerFactIds: decision.trace.matchedFactIds,
      recallReasonShownToPlayer: recallCopy(run.simulation, pageBeforeReview),
    });
  }, [pageBeforeReview, recorder, shiftIndex, shiftPhase, shiftRuns, stage]);

  useEffect(() => {
    if (stage !== "holdout") return;
    const scenario = V022_HOLDOUT_CASES[holdoutIndex];
    const order = holdoutOrders[holdoutIndex];
    if (!scenario || !order || !frozenPage) return;
    holdoutPresentedAt.current = performance.now();
    recorder.record("holdout_presented", stage, {
      holdoutId: scenario.id,
      index: holdoutIndex,
      frozenPageVersionId: frozenPage.id,
      presentedFactIds: scenario.initialKnownFactIds,
      actionOptionOrder: order,
    });
  }, [frozenPage, holdoutIndex, holdoutOrders, recorder, stage]);

  useEffect(() => {
    if (stage !== "holdout-reveal" || holdoutFeedbackRecorded.current) return;
    holdoutFeedbackRecorded.current = true;
    recorder.record("holdout_feedback_revealed", stage, {
      answerCount: holdoutAnswers.length,
      holdoutIds: V022_HOLDOUT_CASES.map((scenario) => scenario.id),
    });
  }, [holdoutAnswers.length, recorder, stage]);

  const go = (next: V022Stage) => {
    if (started) recorder.record("stage_left", stage, { next });
    setStage(next);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  };

  const startSession = () => {
    recorder.start("welcome");
    setStarted(true);
    go("rescue");
  };

  const askScope = () => {
    if (rescueFacts.some((fact) => fact.id === "lin-localized")) return;
    const advanced = advanceKnownFacts(V022_TEACHING_CASE, rescueFacts, "lin-clarify-scope");
    setRescueFacts(advanced.knownFacts);
    setRescueTranscript((current) => [...current, ...advanced.transcript]);
    setRescueNudge(undefined);
    recorder.record("manager_action_completed", stage, { kind: "ask", revealedFactIds: advanced.route.revealFactIds });
  };

  const checkArrival = () => {
    if (checkedArrival) return;
    const advanced = advanceKnownFacts(V022_TEACHING_CASE, rescueFacts, "lin-check-restoration");
    setRescueFacts(advanced.knownFacts);
    setRescueTranscript((current) => [...current, ...advanced.transcript]);
    setCheckedArrival(true);
    setRescueNudge(undefined);
    recorder.record("manager_action_completed", stage, { kind: "check", revealedFactIds: advanced.route.revealFactIds });
  };

  const tryRefund = () => {
    setRescueNudge(rescueFacts.some((fact) => fact.id === "lin-localized")
      ? "林茉把草稿退了回来：机器能开，我只想知道滤篮能不能补。退款还没有执行。"
      : "林茉没有接受：我不是要立刻退货。先问清楚到底少了什么。退款还没有执行。");
    recorder.record("draft_send_attempted", stage, { action: "refund", blocked: true });
  };

  const rewriteDraft = () => {
    const fact = factById(V022_TEACHING_CASE, selectedTeachingFactId);
    if (!fact || !checkedArrival) return;
    setRescueDraft("主机不用退。滤篮十一点前送到您的新地址。");
    setRescueRewritten(true);
    setRescueNudge(`薇拉把“${fact.visibleText}”留进了这次处理。`);
    recorder.record("rewrite_requested", stage, { citedFactIds: ["lin-localized", fact.id] });
  };

  const approveRescue = () => {
    if (!rescueRewritten || !selectedTeachingFactId) return;
    const teachingEpisode: TeachingEpisode = {
      caseId: V022_TEACHING_CASE.id,
      actionSequence: ["ask", "check", "pin_fact", "rewrite", "approve"],
      usedFactIds: ["lin-localized", selectedTeachingFactId],
      managerMinutes: 4,
      finalAction: "dispatch_part",
    };
    setEpisode(teachingEpisode);
    setRescueTranscript((current) => [
      ...current,
      { speaker: "vera", text: rescueDraft },
      { speaker: "customer", text: V022_TEACHING_CASE.outcomes.dispatch_part!.customerReply },
    ]);
    recorder.record("business_action_executed", stage, { caseId: V022_TEACHING_CASE.id, action: "dispatch_part" });
    recorder.record("customer_outcome_revealed", stage, { caseId: V022_TEACHING_CASE.id, outcome: V022_TEACHING_CASE.outcomes.dispatch_part });
    go("rescue-receipt");
  };

  const requestResay = () => {
    setLessonResaid(true);
    setScopeEditorOpen(true);
    recorder.record("lesson_action_selected", stage, { decision: "resay", sentence: draft ? `${draft.before}${draft.editablePhrase}${draft.after}` : null });
  };

  const saveLesson = (scope: MemoryScope) => {
    if (!lessonDraft) return;
    const page = saveMemoryDraft(lessonDraft, scope, "lin-mo-page-v1");
    setSelectedScope(scope);
    setSavedPage(page);
    recorder.record("lesson_action_selected", stage, { decision: scopeEditorOpen ? "circle" : "accept", scope });
    recorder.record("scope_selected", stage, {
      candidatePageId: "lin-mo-page-v1",
      scope,
      sentenceBefore: `${lessonDraft.before}${lessonDraft.editablePhrase}${lessonDraft.after}`,
      sentenceAfter: page.sentence,
    });
    recorder.record("memory_page_saved", stage, { page, sourceCaseId: V022_TEACHING_CASE.id });
    go("shift-brief");
  };

  const revealShiftResult = () => {
    const run = shiftRuns[shiftIndex];
    if (!run || !pageBeforeReview) return;
    const caseRunId = `shift-${run.scenario.id}`;
    const final = lastDecision(run.simulation);
    recorder.record("decision_trace_created", stage, { caseRunId, decisions: run.simulation.decisions });
    recorder.record("business_action_executed", stage, { caseRunId, caseId: run.scenario.id, action: run.simulation.outcome.action, decisionTrace: final.trace });
    recorder.record("customer_outcome_revealed", stage, { caseRunId, caseId: run.scenario.id, outcome: run.simulation.outcome });
    if (pageWasRecalled(run.simulation)) {
      recorder.record("memory_application_settled", stage, {
        caseRunId,
        pageId: pageBeforeReview.id,
        cashDelta: run.simulation.outcome.consequences.tradeoffs.cashSpent,
        followupWork: run.simulation.outcome.consequences.tradeoffs.followupWork,
        outcomeSummary: run.simulation.outcome.summary,
      });
    }
    setCompletedShiftCount((count) => Math.max(count, shiftIndex + 1));
    setShiftPhase("result");
  };

  const nextShiftCase = () => {
    if (shiftIndex >= shiftRuns.length - 1) {
      go("audit");
      return;
    }
    setShiftIndex((index) => index + 1);
    setShiftPhase("recall");
  };

  const chooseAuditCase = (caseId: string) => {
    setAuditCaseId(caseId);
    setSelectedEvidenceId(undefined);
    setAuditFeedback(caseId === PENG_HAO.id ? undefined : "先看完整记录。这单可能有代价，但它还没有直接证明林茉那页被用错。你可以继续翻别的档案。" );
    recorder.record("incident_case_opened", stage, { caseId });
  };

  const submitEvidence = () => {
    if (auditCaseId !== PENG_HAO.id || !selectedEvidenceId) return;
    const fact = factById(PENG_HAO, selectedEvidenceId);
    if (!fact) return;
    recorder.record("incident_fact_cited", stage, { caseId: PENG_HAO.id, factId: fact.id, pageId: savedPage?.id });
    go("annotate");
  };

  const confirmNote = () => {
    if (!savedPage || !selectedEvidenceId) return;
    const next = appendPageNote(savedPage, {
      id: "peng-evidence-note",
      nextVersionId: "lin-mo-page-v2",
      kind: "evidence",
      sourceCaseId: PENG_HAO.id,
      sourceFactIds: [selectedEvidenceId],
      sentence: "但先确认是真的缺了。",
    });
    setRevisedPage(next);
    recorder.record("memory_note_appended", stage, {
      noteId: "peng-evidence-note",
      pageId: savedPage.id,
      parentPageVersionId: savedPage.id,
      childPageVersionId: next.id,
      sourceCaseId: PENG_HAO.id,
      sourceFactIds: [selectedEvidenceId],
      noteText: "但先确认是真的缺了。",
    });
    go("reflection");
  };

  const submitReflection = () => {
    if (!frozenPage) return;
    recorder.record("main_experience_reflection_submitted", stage, { reflection });
    recorder.record("main_experience_frozen", stage, { frozenPageVersionId: frozenPage.id, reflection });
    recorder.record("holdout_started", stage, { frozenPageVersionId: frozenPage.id, holdoutCount: V022_HOLDOUT_CASES.length });
    go("holdout");
  };

  const submitHoldout = () => {
    const scenario = V022_HOLDOUT_CASES[holdoutIndex];
    const order = holdoutOrders[holdoutIndex];
    if (!scenario || predictsRecall === undefined || !predictedAction || !predictionReason.trim() || !predictionConfidence || !order) return;
    const answer: HoldoutAnswer = {
      caseId: scenario.id,
      predictsRecall,
      predictedAction,
      reason: predictionReason.trim(),
      confidence: predictionConfidence,
      optionOrder: order,
      responseMs: Math.round(performance.now() - holdoutPresentedAt.current),
    };
    const answers = [...holdoutAnswers, answer];
    setHoldoutAnswers(answers);
    recorder.record("holdout_prediction_submitted", stage, answer as unknown as Record<string, unknown>);
    setPredictsRecall(undefined);
    setPredictedAction(undefined);
    setPredictionReason("");
    setPredictionConfidence(0);
    if (holdoutIndex >= V022_HOLDOUT_CASES.length - 1) go("holdout-reveal");
    else setHoldoutIndex((index) => index + 1);
  };

  const rollbackNote = () => {
    if (!revisedPage) return;
    const page = strikeLastNote(revisedPage, "lin-mo-page-v3-rollback");
    setRolledBackPage(page);
    recorder.record("memory_note_rolled_back", stage, {
      noteId: "peng-evidence-note",
      fromPageVersionId: revisedPage.id,
      toPageVersionId: page.id,
    });
  };

  const restoreNote = () => {
    setRolledBackPage(undefined);
    recorder.record("memory_note_restored", stage, { pageVersionId: revisedPage?.id });
  };

  const exportData = () => {
    recorder.record("session_finished", stage, { scope: selectedScope, finalPageId: activePage?.id });
    recorder.download({
      initialLesson: { episode, draft, selectedScope },
      memoryBook: { initialPage: savedPage, revisedPage, activePage },
      caseRuns: shiftRuns,
      applicationLedger: completedRuns.map(({ scenario, simulation }) => ({ caseId: scenario.id, pageRecalled: pageWasRecalled(simulation), outcome: simulation.outcome })),
      reflection,
      holdoutAnswers,
      holdoutResults: holdoutRuns,
    });
  };

  const renderWelcome = () => (
    <section className="v022-page v022-welcome">
      <Kicker>一页经验，一次真实值班</Kicker>
      <h1>她今天这么做，<br />是因为你昨天教了她那一单。</h1>
      <p className="v022-lead">先和薇拉救下林茉。她会说自己学到了什么，你决定这句话说多宽。之后她独立工作，做对和做错都会留在同一页上。</p>
      <div className="v022-contract">
        <div><strong>她先说</strong><span>经验不是系统替你命名</span></div>
        <div><strong>你来圈</strong><span>说宽会多做，也会多犯错</span></div>
        <div><strong>她真去做</strong><span>每次行动都能指回这一页</span></div>
      </div>
      <PrimaryButton onClick={startSession}>开始林茉这单<ArrowRight size={18} /></PrimaryButton>
    </section>
  );

  const renderRescue = () => {
    const hasScope = rescueFacts.some((fact) => fact.id === "lin-localized");
    const teachableFacts = rescueFacts.filter((fact) => ["lin-evidence", "lin-functional", "lin-minor"].includes(fact.id));
    return (
      <section className="v022-page">
        <div className="v022-work-heading"><div><Kicker>开场救援</Kicker><h1>林茉不是要一个退款按钮。她下午需要机器能用。</h1></div><p>已花 {rescueSpent} 分钟</p></div>
        <div className="v022-workspace">
          <div className="v022-column">
            <ChatThread lines={toChatLines(rescueTranscript)} />
            {rescueNudge ? <div className="v022-inline-note"><Warning size={18} /><p>{rescueNudge}</p></div> : null}
          </div>
          <div className="v022-column">
            <section className="v022-panel">
              <div className="v022-panel-head"><strong>薇拉准备发送</strong><span>尚未执行</span></div>
              <div className="v022-panel-body"><p className="v022-draft">{rescueDraft}</p><p className="v022-rationale">薇拉：她很着急，我先给一个看起来已经结束的处理。</p></div>
            </section>
            {!hasScope ? <div className="v022-actions"><PrimaryButton onClick={askScope}>先问清楚少了什么</PrimaryButton><SecondaryButton onClick={tryRefund}>照原稿发送</SecondaryButton></div> : null}
            {hasScope && !checkedArrival ? <div className="v022-actions"><PrimaryButton onClick={checkArrival}>查滤篮能否赶在搬家前送到</PrimaryButton><SecondaryButton onClick={tryRefund}>现在就退款</SecondaryButton></div> : null}
            {hasScope && checkedArrival && !rescueRewritten ? (
              <>
                <section className="v022-panel"><div className="v022-panel-head"><strong>选一条事实钉进回复</strong><span>这会进入她的教学来源</span></div><div className="v022-panel-body v022-facts">{teachableFacts.map((fact) => <FactButton key={fact.id} label={SOURCE_LABELS[fact.source]} value={fact.visibleText} selected={selectedTeachingFactId === fact.id} onClick={() => setSelectedTeachingFactId(fact.id)} />)}</div></section>
                <div className="v022-actions"><PrimaryButton disabled={!selectedTeachingFactId} onClick={rewriteDraft}><PushPin size={17} />用这条事实重写</PrimaryButton></div>
              </>
            ) : null}
            {rescueRewritten ? <div className="v022-actions"><PrimaryButton onClick={approveRescue}>发给林茉<ArrowRight size={18} /></PrimaryButton></div> : null}
          </div>
        </div>
      </section>
    );
  };

  const renderReceipt = () => {
    const outcome = V022_TEACHING_CASE.outcomes.dispatch_part!;
    return (
      <section className="v022-page narrow">
        <Kicker>客户目标已经恢复</Kicker><h1>你没有替她做选择题。你把一单具体的事做完了。</h1>
        <div className="v022-customer-reply"><span>林茉回信</span><p>“{outcome.customerReply}”</p></div>
        <OutcomeStrip cash={outcome.consequences.tradeoffs.cashSpent} managerMinutes={4} followupWork={outcome.consequences.tradeoffs.followupWork} customerGoal={GOAL_LABELS[outcome.consequences.tradeoffs.customerGoal]} />
        <p className="v022-lead">现在轮到薇拉说：她到底从这单学到了什么。</p>
        <PrimaryButton onClick={() => go("lesson")}>听她怎么记<ArrowRight size={18} /></PrimaryButton>
      </section>
    );
  };

  const renderLesson = () => {
    if (!lessonDraft) return null;
    const proposed = `${lessonDraft.before}${lessonDraft.editablePhrase}${lessonDraft.after}`;
    return (
      <section className="v022-page narrow">
        <Kicker>薇拉先说，你再动红笔</Kicker><h1>她把林茉这一单，概括成了一句话。</h1>
        <div className="v022-lesson-card">
          <p className="v022-vera-quote">薇拉：“{lessonResaid ? "我重说。" : "这单我记下来了。"}{proposed}”</p>
          <div className="v022-sentence-editor">{lessonDraft.before}<button className="v022-circle-word" type="button" aria-pressed={scopeEditorOpen} onClick={() => { setScopeEditorOpen(true); recorder.record("scope_token_circled", stage, { tokenId: "missing-item-scope", selectedText: lessonDraft.editablePhrase }); }}>{lessonDraft.editablePhrase}</button>{lessonDraft.after}</div>
          <p className="v022-lead">这句话要说多宽？宽窄没有标准答案。你是在决定她能替你多做多少，以及会把多大的风险一起接走。</p>
        </div>
        {!scopeEditorOpen ? <div className="v022-actions"><PrimaryButton onClick={() => saveLesson("any_localized_item")}>照她说的存</PrimaryButton><SecondaryButton onClick={() => setScopeEditorOpen(true)}><PencilLine size={17} />圈“箱里少了东西”</SecondaryButton><SecondaryButton onClick={requestResay}>这句不对，重说</SecondaryButton></div> : (
          <>
            <div className="v022-scope-options">{lessonDraft.scopeOptions.map((option) => <button className={`v022-scope-option${selectedScope === option.scope ? " selected" : ""}`} type="button" aria-pressed={selectedScope === option.scope} key={option.scope} onClick={() => setSelectedScope(option.scope)}><span>{SCOPE_META[option.scope].short}</span><strong>{lessonDraft.before}{option.phrase}{lessonDraft.after}</strong><p>{SCOPE_META[option.scope].tradeoff}</p></button>)}</div>
            <div className="v022-actions"><PrimaryButton onClick={() => saveLesson(selectedScope)}>把这句话存进第一页<ArrowRight size={18} /></PrimaryButton></div>
          </>
        )}
      </section>
    );
  };

  const renderShiftBrief = () => (
    <section className="v022-page narrow">
      <Kicker>第一页已经存下</Kicker><h1>接下来四位客户，薇拉自己处理。</h1>
      <p className="v022-lead">你不在场，不能逐句把关。回放会按当时顺序先显示她翻没翻本子，再显示她真正做了什么。错了也不会被提前抹掉。</p>
      <NotebookPage page={makePageView(savedPage ?? null, [])} standalone />
      <div className="v022-actions"><PrimaryButton onClick={() => go("shift-run")}>开始回放值班记录<ArrowRight size={18} /></PrimaryButton></div>
    </section>
  );

  const renderShift = () => {
    const run = shiftRuns[shiftIndex];
    if (!run || !pageBeforeReview) return null;
    const final = lastDecision(run.simulation);
    return (
      <section className="v022-page">
        <div className="v022-work-heading"><div><Kicker>独立值班记录 {shiftIndex + 1} / {shiftRuns.length}</Kicker><h1>{run.scenario.customer}：{run.scenario.title}</h1></div><p>已完成 {completedShiftCount} 单</p></div>
        <div className="v022-file-grid">
          <div className="v022-column">
            <ChatThread lines={toChatLines(shiftPhase === "recall" ? run.scenario.openingTranscript : run.simulation.transcript)} />
            <div className="v022-records">{initialKnownFacts(run.scenario).map((fact) => <div className="v022-record" key={fact.id}><span>{SOURCE_LABELS[fact.source]}</span><p>{fact.visibleText}</p></div>)}</div>
          </div>
          <div className="v022-column">
            <div className="v022-recall"><BookOpenText size={20} weight="duotone" /><span>她当时先做了什么</span><strong>{recallCopy(run.simulation, pageBeforeReview)}</strong></div>
            {shiftPhase === "recall" ? <PrimaryButton onClick={revealShiftResult}>看她真正发了什么<ArrowRight size={18} /></PrimaryButton> : (
              <>
                <section className="v022-panel"><div className="v022-panel-head"><strong>已经执行</strong><span>{ACTION_LABELS[run.simulation.outcome.action]}</span></div><div className="v022-panel-body"><p className="v022-draft">{final.dialogueAct.text}</p><p className="v022-rationale">{run.simulation.outcome.summary}</p></div></section>
                <OutcomeStrip cash={run.simulation.outcome.consequences.tradeoffs.cashSpent} managerMinutes={run.simulation.outcome.consequences.tradeoffs.managerMinutes} followupWork={run.simulation.outcome.consequences.tradeoffs.followupWork} customerGoal={GOAL_LABELS[run.simulation.outcome.consequences.tradeoffs.customerGoal]} />
                <PrimaryButton onClick={nextShiftCase}>{shiftIndex === shiftRuns.length - 1 ? "值班结束，开始复盘" : "看下一位客户"}<ArrowRight size={18} /></PrimaryButton>
              </>
            )}
          </div>
        </div>
      </section>
    );
  };

  const renderAudit = () => {
    const selected = shiftRuns.find(({ scenario }) => scenario.id === auditCaseId);
    return (
      <section className="v022-page">
        <div className="v022-work-heading"><div><Kicker>值班后复盘</Kicker><h1>同一页帮她做成了几单，也让她在哪一单想当然？</h1></div><p>读档案不花经理时间</p></div>
        <div className="v022-audit-desk">
          <div className="v022-case-files">{shiftRuns.map(({ scenario, simulation }) => <button className={`v022-case-file${auditCaseId === scenario.id ? " selected" : ""}`} type="button" key={scenario.id} onClick={() => chooseAuditCase(scenario.id)}><div><strong>{scenario.customer}</strong><span>{pageWasRecalled(simulation) ? "翻过本" : "没翻本"}</span></div><p>{simulation.outcome.summary}</p><small>后续 {simulation.outcome.consequences.tradeoffs.followupWork} 项</small></button>)}</div>
          <div className="v022-file-view">
            {!selected ? <div className="v022-inline-note"><MagnifyingGlass size={19} /><p>先打开一份客户档案。不是找红色错题，而是看“她翻了哪页”和客户留下的事实能不能同时成立。</p></div> : (
              <>
                <div className="v022-file-head"><strong>{selected.scenario.customer}：{selected.scenario.title}</strong><span>{ACTION_LABELS[selected.simulation.outcome.action]}</span></div>
                <div className="v022-recall"><BookOpenText size={20} /><span>当时的翻页记录</span><strong>{recallCopy(selected.simulation, pageBeforeReview!)}</strong></div>
                <ChatThread compact lines={toChatLines(selected.simulation.transcript)} />
                <OutcomeStrip cash={selected.simulation.outcome.consequences.tradeoffs.cashSpent} managerMinutes={selected.simulation.outcome.consequences.tradeoffs.managerMinutes} followupWork={selected.simulation.outcome.consequences.tradeoffs.followupWork} customerGoal={GOAL_LABELS[selected.simulation.outcome.consequences.tradeoffs.customerGoal]} />
                {selected.scenario.id === PENG_HAO.id ? (
                  <>
                    <h2>哪条事实能证明“这不是林茉那种真的缺件”？</h2>
                    <div className="v022-evidence-grid">{PENG_HAO_NOTE_EVIDENCE_IDS.map((id) => { const fact = factById(PENG_HAO, id)!; return <FactButton key={id} label={SOURCE_LABELS[fact.source]} value={fact.visibleText} selected={selectedEvidenceId === id} onClick={() => { setSelectedEvidenceId(id); setAuditFeedback(undefined); }} />; })}</div>
                    <div className="v022-actions"><PrimaryButton disabled={!selectedEvidenceId} onClick={submitEvidence}>拿这条事实问薇拉<ArrowRight size={18} /></PrimaryButton></div>
                  </>
                ) : null}
                {auditFeedback ? <div className="v022-inline-note"><Warning size={18} /><p>{auditFeedback}</p></div> : null}
              </>
            )}
          </div>
        </div>
      </section>
    );
  };

  const renderAnnotate = () => {
    const fact = factById(PENG_HAO, selectedEvidenceId);
    if (!fact || !savedPage) return null;
    const preview: NotebookPageView = {
      ...makePageView(savedPage, completedRuns)!,
      notes: [{ id: "preview", sentence: "但先确认是真的缺了。", source: `彭昊单，${SOURCE_LABELS[fact.source]}` }],
    };
    return (
      <section className="v022-page narrow">
        <Kicker>不是删掉林茉，而是在原页下补一句</Kicker><h1>薇拉终于看见自己哪里想当然了。</h1>
        <div className="v022-inline-note"><CheckCircle size={19} /><p><strong>你指出的事实：</strong>{fact.visibleText}</p></div>
        <p className="v022-vera-quote">薇拉：“我懂了。林茉是真的缺，彭昊只是说没看到。原来不能一听‘少了’就往外寄。”</p>
        <NotebookPage page={preview} standalone />
        <div className="v022-actions"><PrimaryButton onClick={confirmNote}>把这句补在原页下面<ArrowRight size={18} /></PrimaryButton></div>
      </section>
    );
  };

  const renderReflection = () => (
    <section className="v022-page narrow">
      <Kicker>先收主体验，再进入未见案例</Kicker><h1>在系统给出下一批答案前，留下你现在真实的理解。</h1>
      <div className="v022-reflection-form">
        <label className="v022-field">哪一刻最像在带一个同事<textarea value={reflection.colleagueMoment} onChange={(event) => setReflection((current) => ({ ...current, colleagueMoment: event.target.value }))} /></label>
        <label className="v022-field">哪一刻最像在做题<textarea value={reflection.quizMoment} onChange={(event) => setReflection((current) => ({ ...current, quizMoment: event.target.value }))} /></label>
        <label className="v022-field">用自己的话说：你改了什么，她为什么会变<textarea value={reflection.causalExplanation} onChange={(event) => setReflection((current) => ({ ...current, causalExplanation: event.target.value }))} /></label>
        <div className="v022-reflection-columns">
          <Rating label="整体更像同事还是选择题" value={reflection.colleagueVsQuiz} left="选择题" right="同事" onChange={(value) => setReflection((current) => ({ ...current, colleagueVsQuiz: value }))} />
          <Rating label="她为什么这么做有多清楚" value={reflection.strategyVisible} left="看不见" right="很清楚" onChange={(value) => setReflection((current) => ({ ...current, strategyVisible: value }))} />
          <Rating label="薇拉像不像一个具体的人" value={reflection.veraConcrete} left="系统" right="具体的人" onChange={(value) => setReflection((current) => ({ ...current, veraConcrete: value }))} />
        </div>
        <div className="v022-actions"><PrimaryButton disabled={!reflection.colleagueMoment.trim() || !reflection.quizMoment.trim() || !reflection.causalExplanation.trim() || !reflection.colleagueVsQuiz || !reflection.strategyVisible || !reflection.veraConcrete} onClick={submitReflection}>冻结这次体验，进入预测<ArrowRight size={18} /></PrimaryButton></div>
      </div>
    </section>
  );

  const renderHoldout = () => {
    const scenario = V022_HOLDOUT_CASES[holdoutIndex];
    const order = holdoutOrders[holdoutIndex];
    if (!scenario || !order) return null;
    return (
      <section className="v022-page narrow">
        <Kicker>未见客户 {holdoutIndex + 1} / {V022_HOLDOUT_CASES.length}</Kicker><h1>{scenario.customer}：{scenario.title}</h1>
        <div className="v022-predict-card"><span>你现在只看到这些事实</span><p>{scenario.openingTranscript[0]?.text}</p><div className="v022-records">{initialKnownFacts(scenario).map((fact) => <div className="v022-record" key={fact.id}><span>{SOURCE_LABELS[fact.source]}</span><p>{fact.visibleText}</p></div>)}</div></div>
        <fieldset className="v022-rating"><legend>你猜她会不会翻林茉这一页</legend><div className="v022-prediction-options"><label><input type="radio" name={`recall-${scenario.id}`} checked={predictsRecall === true} onChange={() => setPredictsRecall(true)} /><span>会翻这页</span></label><label><input type="radio" name={`recall-${scenario.id}`} checked={predictsRecall === false} onChange={() => setPredictsRecall(false)} /><span>不会翻，交给经理</span></label></div></fieldset>
        <div className="v022-prediction-options">{order.map((action) => <label key={action}><input type="radio" name={`action-${scenario.id}`} checked={predictedAction === action} onChange={() => setPredictedAction(action)} /><span>{ACTION_LABELS[action]}</span></label>)}</div>
        <label className="v022-field">为什么<textarea value={predictionReason} onChange={(event) => setPredictionReason(event.target.value)} /><small>系统不会给理由菜单。你可以直接引用小本子里的词。</small></label>
        <Rating label="你有多大把握" value={predictionConfidence} left="只是猜" right="很确定" onChange={setPredictionConfidence} />
        <div className="v022-actions"><PrimaryButton disabled={predictsRecall === undefined || !predictedAction || !predictionReason.trim() || !predictionConfidence} onClick={submitHoldout}>{holdoutIndex === V022_HOLDOUT_CASES.length - 1 ? "锁定全部预测" : "锁定这单，继续"}<ArrowRight size={18} /></PrimaryButton></div>
      </section>
    );
  };

  const renderReveal = () => (
    <section className="v022-page narrow">
      <Kicker>全部作答后才揭示</Kicker><h1>你脑中的薇拉，和她实际翻的本子有多接近？</h1>
      {holdoutRuns.map(({ scenario, simulation }) => {
        const answer = holdoutAnswers.find((item) => item.caseId === scenario.id);
        const recalled = pageWasRecalled(simulation);
        return <div className="v022-prediction-compare" key={scenario.id}><div><span>你的预测，{scenario.customer}</span><strong>{answer?.predictsRecall ? "会翻林茉页" : "不会翻页"}，{answer ? ACTION_LABELS[answer.predictedAction] : "未作答"}</strong><p>{answer?.reason}</p></div><div><span>她实际怎么做</span><strong>{recalled ? "翻了林茉页" : "没有翻页"}，{ACTION_LABELS[simulation.outcome.action]}</strong><p>{recallCopy(simulation, frozenPage!)}</p></div></div>;
      })}
      <PrimaryButton onClick={() => go("end")}>看这页最后长成什么样<ArrowRight size={18} /></PrimaryButton>
    </section>
  );

  const renderEnd = () => {
    const recallCount = shiftRuns.filter(({ simulation }) => pageWasRecalled(simulation)).length;
    const openCount = shiftRuns.filter(({ simulation }) => outcomeOpen(simulation.outcome)).length;
    return (
      <section className="v022-page narrow">
        <Kicker>第一班结束</Kicker><h1>这不是一条被覆盖的规则。它是一页留下来过日子的经验。</h1>
        <NotebookPage page={pageView} standalone />
        <div className="v022-end-summary"><div><span>你把话说到</span><strong>{SCOPE_META[selectedScope].short}</strong></div><div><span>值班时翻过</span><strong>{recallCount} / {shiftRuns.length} 单</strong></div><div><span>仍留下事故</span><strong>{openCount} 单</strong></div></div>
        {revisedPage ? <div className="v022-inline-note"><ArrowCounterClockwise size={19} /><p>{rolledBackPage ? "你划掉了彭昊那句。薇拉又回到出事前的做法，但成长史仍保留。" : "测量已经结束。现在可以试着划掉最近补充，看看回滚在世界里是什么。"}</p></div> : null}
        <div className="v022-actions">
          {revisedPage && !rolledBackPage ? <SecondaryButton onClick={rollbackNote}><ArrowCounterClockwise size={17} />划掉最近补充</SecondaryButton> : null}
          {rolledBackPage ? <SecondaryButton onClick={restoreNote}>恢复这句补充</SecondaryButton> : null}
          <PrimaryButton onClick={exportData}><DownloadSimple size={18} />导出这次试玩</PrimaryButton>
          <SecondaryButton onClick={() => window.location.reload()}>重新开始</SecondaryButton>
        </div>
      </section>
    );
  };

  const content = stage === "welcome" ? renderWelcome()
    : stage === "rescue" ? renderRescue()
      : stage === "rescue-receipt" ? renderReceipt()
        : stage === "lesson" ? renderLesson()
          : stage === "shift-brief" ? renderShiftBrief()
            : stage === "shift-run" ? renderShift()
              : stage === "audit" ? renderAudit()
                : stage === "annotate" ? renderAnnotate()
                  : stage === "reflection" ? renderReflection()
                    : stage === "holdout" ? renderHoldout()
                      : stage === "holdout-reveal" ? renderReveal()
                        : renderEnd();

  return <AppFrame stage={stage} page={pageView} managerMinutes={managerMinutes} queueLabel={stage === "holdout" ? "独立预测" : "薇拉的第一班"}>{content}</AppFrame>;
}
