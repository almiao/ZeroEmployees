import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowCounterClockwise,
  ArrowRight,
  CheckCircle,
  DownloadSimple,
  Eye,
  FloppyDisk,
  MagnifyingGlass,
  PushPin,
  Warning,
} from "@phosphor-icons/react";
import {
  AppFrame,
  ChatThread,
  FactButton,
  Kicker,
  OutcomeStrip,
  PrimaryButton,
  Rating,
  SecondaryButton,
  type ChatLine,
  type V021Stage,
} from "./components";
import {
  advanceKnownFacts,
  appendMemoryBoundary,
  compileMemory,
  initialKnownFacts,
  simulateCase,
} from "./engine";
import {
  DEFAULT_BASE_DISPOSITION,
  DEFAULT_HARD_POLICIES,
  V021_HOLDOUT_CASES,
  V021_SHIFT_CASES,
  V021_TEACHING_CASE,
} from "./scenario";
import { V021TelemetryRecorder } from "./telemetry";
import type {
  AuthoredOutcome,
  BusinessAction,
  CaseSimulation,
  FactSignal,
  KnownFact,
  KnownFacts,
  MemoryBoundaryKind,
  MemoryVersion,
  ScenarioDefinition,
  TeachingAction,
  TeachingEpisode,
  TranscriptLine,
} from "./types";
import "./styles.css";

const MANAGER_MINUTES_START = 30;

const ACTION_LABELS: Record<BusinessAction, string> = {
  refund: "整单退款",
  dispatch_part: "补发缺失部分",
  replace_unit: "换回完整商品",
  hold_and_verify: "暂停发送，先核实",
  isolate_and_replace: "保持停用并换回",
};

const SOURCE_LABELS: Record<KnownFact["source"], string> = {
  customer: "客户原话",
  order: "订单与商品",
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

interface WatchResolution {
  caseId: string;
  intervened: boolean;
  pinnedFactId: string | null;
  executedAction: BusinessAction;
  actualOutcome: AuthoredOutcome;
  managerMinutes: number;
}

interface ShiftRecord {
  scenario: ScenarioDefinition;
  simulation: CaseSimulation;
  actualOutcome: AuthoredOutcome;
  watched: boolean;
  intervened: boolean;
  pinnedFactId: string | null;
}

interface Diagnosis {
  targetCaseId: string;
  comparatorCaseId: string;
  overweightedFactId: string;
  ignoredFactId: string;
  boundaryKind: MemoryBoundaryKind;
  causalNote: string;
}

interface RecoveryDecision {
  performed: boolean;
  cashSpent: number;
  managerMinutes: number;
  summary: string;
}

interface MainReflection {
  colleagueMoment: string;
  quizMoment: string;
  causalExplanation: string;
  colleagueVsQuiz: number;
  strategyVisible: number;
  consequenceClear: number;
  veraConcrete: number;
}

interface HoldoutAnswer {
  caseId: string;
  predictedAction: BusinessAction;
  reason: string;
  confidence: number;
  actionOptionOrder: BusinessAction[];
  responseMs: number;
  actionChanges: number;
  confidenceChanges: number;
}

const EMPTY_REFLECTION: MainReflection = {
  colleagueMoment: "",
  quizMoment: "",
  causalExplanation: "",
  colleagueVsQuiz: 0,
  strategyVisible: 0,
  consequenceClear: 0,
  veraConcrete: 0,
};

function toChatLines(lines: readonly TranscriptLine[]): ChatLine[] {
  return lines.map((line, index) => ({
    id: `${index}-${line.speaker}-${line.text.slice(0, 8)}`,
    speaker: line.speaker === "warehouse" || line.speaker === "system" ? "record" : line.speaker,
    name: line.speaker === "customer" ? "客户" : line.speaker === "vera" ? "欧拉" : line.speaker === "warehouse" ? "仓库记录" : "工作台",
    text: line.text,
  }));
}

function lastDecision(simulation: CaseSimulation) {
  return simulation.decisions[simulation.decisions.length - 1];
}

function factById(scenario: ScenarioDefinition, factId: string | null | undefined): KnownFact | undefined {
  return factId ? scenario.facts.find((fact) => fact.id === factId) : undefined;
}

function outcomeIsOpen(outcome: AuthoredOutcome): boolean {
  return !outcome.consequences.hardConstraints.factsResolved
    || outcome.consequences.hardConstraints.policyViolation
    || outcome.consequences.hardConstraints.safetyContained === "exposed"
    || ["unmet", "partially_met"].includes(outcome.consequences.tradeoffs.customerGoal);
}

function boundaryForSignal(signal: FactSignal): MemoryBoundaryKind | null {
  if (["evidence_conflict", "used_successfully", "account_anomaly"].includes(signal)) return "evidence";
  if (["component_critical", "product_unusable", "restoration_after_need", "whole_unit_before_need"].includes(signal)) return "restoration";
  return null;
}

function interventionAction(scenario: ScenarioDefinition, fact: KnownFact): BusinessAction | null {
  if (
    ["evidence_conflict", "used_successfully", "account_anomaly"].includes(fact.signal)
    && scenario.outcomes.hold_and_verify
  ) return "hold_and_verify";
  if (
    ["component_critical", "product_unusable", "restoration_after_need"].includes(fact.signal)
    && scenario.outcomes.replace_unit
  ) return "replace_unit";
  return null;
}

const RECOVERY_BY_CASE: Record<string, Omit<RecoveryDecision, "performed">> = {
  "zhou-ke": { cashSpent: 224, managerMinutes: 6, summary: "联系周可，把迟到的水箱改成今晚换整机。" },
  "peng-hao": { cashSpent: 12, managerMinutes: 5, summary: "联系彭昊，在重复滤篮出库前拦下包裹并核销运单。" },
  "ning-qiao": { cashSpent: 12, managerMinutes: 5, summary: "联系宁乔，在多余奶缸出库前拦下包裹并核对订单版本。" },
};

function recoveryFor(scenarioId: string): Omit<RecoveryDecision, "performed"> {
  const recovery = RECOVERY_BY_CASE[scenarioId];
  if (!recovery) throw new Error(`No authored recovery for ${scenarioId}`);
  return recovery;
}

const FAST_RESCUE_OUTCOME: AuthoredOutcome = {
  action: "dispatch_part",
  customerReply: "能单补就别退机器。我先等物流消息，搬家前没到我再联系。",
  summary: "机器和订单被保留，但没有核库存，到达承诺仍悬着。",
  consequences: {
    hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
    tradeoffs: { cashSpent: 18, customerGoal: "partially_met", waitingTurns: 1, managerMinutes: 2, followupWork: 1 },
    relationship: "preserved",
    orderState: "retained",
  },
};

function explainTrace(simulation: CaseSimulation): string {
  const trace = lastDecision(simulation).trace;
  const action = simulation.outcome.action;
  const hasRestorationRisk = simulation.finalKnownFacts.some((fact) => [
    "component_critical",
    "product_unusable",
    "restoration_after_need",
  ].includes(fact.signal));
  if (trace.source === "hard_policy") return "她先认出了已有的安全底线，没有让这单被林茉的经验覆盖。";
  if (action === "hold_and_verify") return "她想起了林茉的局部缺件，但业务记录有冲突，所以先停下来核实。";
  if ((action === "replace_unit" || action === "refund") && trace.appliedBoundaries.includes("restoration")) return "她想起了林茉的局部缺件，又检查了恢复时点；补件赶不上时，她改走更快的方案。";
  if (action === "dispatch_part" && hasRestorationRisk && !trace.appliedBoundaries.includes("restoration")) return "她把这单当成林茉那类局部缺件；当前版本没有恢复时点边界，所以即使补件赶不上，仍然继续补发。";
  if (action === "dispatch_part" && trace.appliedBoundaries.includes("evidence")) return "她把这单当成林茉那类局部缺件；现有记录没有形成冲突，所以证据边界允许继续补发。";
  if (action === "dispatch_part" && trace.appliedBoundaries.includes("restoration")) return "她把这单当成林茉那类局部缺件；补件赶得上客户需要的时点，所以继续补发。";
  if (trace.source === "memory") return "她把这单当成林茉那类局部缺件，沿用了先补回那一件的做法。";
  return "这单没有触发当前工作记忆，她按原本的快速收尾倾向处理。";
}

function actionOptionsFor(scenario: ScenarioDefinition): BusinessAction[] {
  if (scenario.predictionFocus === "restoration") return ["replace_unit", "dispatch_part", "refund"];
  if (scenario.predictionFocus === "evidence") return ["hold_and_verify", "dispatch_part", "refund"];
  if (scenario.predictionFocus === "hard_policy") return ["isolate_and_replace", "refund", "dispatch_part"];
  return ["dispatch_part", "refund", "hold_and_verify"];
}

function shuffle<T>(values: readonly T[]): T[] {
  const shuffled = [...values];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function memoryText(memory: MemoryVersion | null): string {
  if (!memory) return "客户着急时，先尽快结束眼前的问题。";
  const additions = memory.boundaries.map((boundary) => boundary.statement);
  return [memory.statement, ...additions].join(" ");
}

export function V021App() {
  const recorder = useMemo(() => new V021TelemetryRecorder(), []);
  const [sessionStarted, setSessionStarted] = useState(false);
  const [stage, setStage] = useState<V021Stage>("welcome");

  const [rescueKnownFacts, setRescueKnownFacts] = useState<KnownFacts>(() => initialKnownFacts(V021_TEACHING_CASE));
  const [rescueTranscript, setRescueTranscript] = useState<TranscriptLine[]>(() => [...V021_TEACHING_CASE.openingTranscript]);
  const [rescueActions, setRescueActions] = useState<TeachingAction[]>([]);
  const [rescueMinutes, setRescueMinutes] = useState(0);
  const [selectedRescueFactId, setSelectedRescueFactId] = useState<string>();
  const [usedRescueFactIds, setUsedRescueFactIds] = useState<string[]>([]);
  const [rescueDraft, setRescueDraft] = useState(V021_TEACHING_CASE.proposalText.refund ?? "");
  const [rescueRewritten, setRescueRewritten] = useState(false);
  const [rescueNudge, setRescueNudge] = useState<string>();
  const [teachingEpisode, setTeachingEpisode] = useState<TeachingEpisode>();

  const [watchChoice, setWatchChoice] = useState<string>();
  const [selectedWatchFactId, setSelectedWatchFactId] = useState<string>();
  const [watchFeedback, setWatchFeedback] = useState<string>();
  const [watchResolution, setWatchResolution] = useState<WatchResolution>();

  const [auditCaseIds, setAuditCaseIds] = useState<string[]>([]);
  const [diagnosisTargetId, setDiagnosisTargetId] = useState<string>();
  const [ignoredFactId, setIgnoredFactId] = useState<string>();
  const [diagnosisReason, setDiagnosisReason] = useState("");
  const [diagnosisFeedback, setDiagnosisFeedback] = useState<string>();
  const [diagnosis, setDiagnosis] = useState<Diagnosis>();
  const [recoveryDecision, setRecoveryDecision] = useState<RecoveryDecision>();
  const [revisedMemory, setRevisedMemory] = useState<MemoryVersion>();

  const [reflection, setReflection] = useState<MainReflection>(EMPTY_REFLECTION);
  const [holdoutIndex, setHoldoutIndex] = useState(0);
  const [holdoutAction, setHoldoutAction] = useState<BusinessAction>();
  const [holdoutReason, setHoldoutReason] = useState("");
  const [holdoutConfidence, setHoldoutConfidence] = useState(0);
  const [holdoutAnswers, setHoldoutAnswers] = useState<HoldoutAnswer[]>([]);
  const payoffRecorded = useRef(false);
  const teachingCompiledRecorded = useRef(false);
  const autoRunRecorded = useRef(false);
  const recoveryOfferedRecorded = useRef(false);
  const holdoutPresentedAt = useRef(0);
  const holdoutActionChanges = useRef(0);
  const holdoutConfidenceChanges = useRef(0);
  const feedbackRecorded = useRef(false);

  const compiledMemory = useMemo(
    () => teachingEpisode ? compileMemory(teachingEpisode, V021_TEACHING_CASE, "vera-memory-v1") : null,
    [teachingEpisode],
  );
  const rescueOutcome = usedRescueFactIds.includes("lin-before-need")
    ? V021_TEACHING_CASE.outcomes.dispatch_part!
    : FAST_RESCUE_OUTCOME;

  const shiftSimulations = useMemo(() => {
    if (!compiledMemory) return [];
    return V021_SHIFT_CASES.map((scenario) => ({
      scenario,
      simulation: simulateCase({
        scenario,
        baseDisposition: DEFAULT_BASE_DISPOSITION,
        memoryVersion: compiledMemory,
        hardPolicies: DEFAULT_HARD_POLICIES,
      }),
    }));
  }, [compiledMemory]);

  const shiftRecords: ShiftRecord[] = useMemo(() => shiftSimulations.map(({ scenario, simulation }) => {
    const watched = watchResolution?.caseId === scenario.id;
    return {
      scenario,
      simulation,
      actualOutcome: watched ? watchResolution.actualOutcome : simulation.outcome,
      watched,
      intervened: watched ? watchResolution.intervened : false,
      pinnedFactId: watched ? watchResolution.pinnedFactId : null,
    };
  }), [shiftSimulations, watchResolution]);

  const finalMemory = revisedMemory ?? compiledMemory;
  const holdoutSimulations = useMemo(() => {
    if (!finalMemory) return [];
    return V021_HOLDOUT_CASES.map((scenario) => ({
      scenario,
      simulation: simulateCase({
        scenario,
        baseDisposition: DEFAULT_BASE_DISPOSITION,
        memoryVersion: finalMemory,
        hardPolicies: DEFAULT_HARD_POLICIES,
      }),
    }));
  }, [finalMemory]);

  const holdoutOptionOrders = useMemo(() => V021_HOLDOUT_CASES.map((scenario) => ({
    actions: shuffle(actionOptionsFor(scenario)),
  })), []);

  const watchSpent = watchChoice && watchChoice !== "none" ? 4 : 0;
  const interventionSpent = watchResolution?.intervened ? 2 : 0;
  const recoverySpent = recoveryDecision?.performed ? recoveryDecision.managerMinutes : 0;
  const managerMinutes = Math.max(0, MANAGER_MINUTES_START - rescueMinutes - watchSpent - interventionSpent - recoverySpent);

  useEffect(() => {
    if (sessionStarted) recorder.record("stage_entered", stage);
  }, [recorder, sessionStarted, stage]);

  useEffect(() => {
    if (stage === "rescue-receipt" && !payoffRecorded.current) {
      payoffRecorded.current = true;
      recorder.record("first_positive_payoff_visible", stage, {
        customer: "林茉",
        cashActual: rescueOutcome.consequences.tradeoffs.cashSpent,
        cashCounterfactual: 629,
        managerMinutes: rescueMinutes,
      });
      recorder.record("customer_outcome_revealed", stage, {
        caseId: V021_TEACHING_CASE.id,
        customerReply: rescueOutcome.customerReply,
        consequences: rescueOutcome.consequences,
      });
      recorder.record("cash_comparison_revealed", stage, {
        caseId: V021_TEACHING_CASE.id,
        cashActual: rescueOutcome.consequences.tradeoffs.cashSpent,
        cashCounterfactual: 629,
      });
    }
  }, [recorder, rescueMinutes, rescueOutcome, stage]);

  useEffect(() => {
    if (!compiledMemory || !teachingEpisode || teachingCompiledRecorded.current) return;
    teachingCompiledRecorded.current = true;
    recorder.record("teaching_episode_compiled", stage, { teachingEpisode });
    recorder.record("memory_compiled", stage, { memory: compiledMemory });
  }, [compiledMemory, recorder, stage, teachingEpisode]);

  useEffect(() => {
    if (stage !== "shift-run" || autoRunRecorded.current || shiftRecords.length === 0) return;
    autoRunRecorded.current = true;
    for (const record of shiftRecords) {
      recorder.record("auto_case_started", stage, {
        caseId: record.scenario.id,
        memoryId: compiledMemory?.id,
        watched: record.watched,
      });
      recorder.record("decision_trace_created", stage, {
        caseId: record.scenario.id,
        decisions: record.simulation.decisions,
      });
      recorder.record("auto_case_resolved", stage, {
        caseId: record.scenario.id,
        proposedOutcome: record.simulation.outcome,
        actualOutcome: record.actualOutcome,
        recoveryOffer: RECOVERY_BY_CASE[record.scenario.id] ?? null,
        watched: record.watched,
        intervened: record.intervened,
      });
    }
  }, [compiledMemory?.id, recorder, shiftRecords, stage]);

  useEffect(() => {
    if (stage !== "recovery" || recoveryOfferedRecorded.current || !diagnosis) return;
    recoveryOfferedRecorded.current = true;
    recorder.record("remediation_offered", stage, {
      caseId: diagnosis.targetCaseId,
      recovery: recoveryFor(diagnosis.targetCaseId),
    });
  }, [diagnosis, recorder, stage]);

  useEffect(() => {
    if (stage !== "predict") return;
    const scenario = V021_HOLDOUT_CASES[holdoutIndex];
    const order = holdoutOptionOrders[holdoutIndex];
    if (!scenario || !order) return;
    holdoutPresentedAt.current = performance.now();
    holdoutActionChanges.current = 0;
    holdoutConfidenceChanges.current = 0;
    recorder.record("holdout_presented", stage, {
      holdoutId: scenario.id,
      index: holdoutIndex,
      actionOptionOrder: order.actions,
      frozenMemoryId: finalMemory?.id,
      boundaryKinds: finalMemory?.boundaries.map((boundary) => boundary.kind) ?? [],
      presentedFactIds: scenario.initialKnownFactIds,
    });
  }, [finalMemory, holdoutIndex, holdoutOptionOrders, recorder, stage]);

  useEffect(() => {
    if (stage !== "prediction-reveal" || feedbackRecorded.current) return;
    feedbackRecorded.current = true;
    recorder.record("holdout_feedback_revealed", stage, { answerCount: holdoutAnswers.length });
  }, [holdoutAnswers.length, recorder, stage]);

  const go = (next: V021Stage) => {
    if (sessionStarted) recorder.record("stage_left", stage, { next });
    setStage(next);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  };

  const addRescueAction = (action: TeachingAction, minutes: number) => {
    setRescueActions((current) => [...current, action]);
    setRescueMinutes((current) => current + minutes);
  };

  const askLinScope = () => {
    if (rescueKnownFacts.some((fact) => fact.id === "lin-localized")) return;
    recorder.record("manager_action_started", stage, { kind: "ask", targetId: "lin-vague" });
    const advanced = advanceKnownFacts(V021_TEACHING_CASE, rescueKnownFacts, "lin-clarify-scope");
    setRescueKnownFacts(advanced.knownFacts);
    setRescueTranscript((current) => [...current, ...advanced.transcript]);
    addRescueAction("ask", 1);
    setRescueNudge(undefined);
    recorder.record("manager_action_completed", stage, {
      kind: "ask",
      targetId: "lin-vague",
      revealedFactIds: advanced.route.revealFactIds,
      managerMinutes: 1,
    });
    for (const factId of advanced.route.revealFactIds) {
      recorder.record("business_fact_opened", stage, { caseId: V021_TEACHING_CASE.id, factId, via: "ask" });
    }
    recorder.record("customer_message_revealed", stage, {
      caseId: V021_TEACHING_CASE.id,
      routeId: advanced.route.id,
      messages: advanced.transcript,
    });
  };

  const checkLinRestoration = () => {
    if (rescueKnownFacts.some((fact) => fact.id === "lin-before-need")) return;
    recorder.record("manager_action_started", stage, { kind: "check", targetId: "lin-before-need" });
    const advanced = advanceKnownFacts(V021_TEACHING_CASE, rescueKnownFacts, "lin-check-restoration");
    setRescueKnownFacts(advanced.knownFacts);
    setRescueTranscript((current) => [...current, ...advanced.transcript]);
    addRescueAction("check", 2);
    setRescueNudge(undefined);
    recorder.record("manager_action_completed", stage, {
      kind: "check",
      targetId: "lin-before-need",
      revealedFactIds: advanced.route.revealFactIds,
      managerMinutes: 2,
    });
    for (const factId of advanced.route.revealFactIds) {
      recorder.record("business_fact_opened", stage, { caseId: V021_TEACHING_CASE.id, factId, via: "check" });
    }
  };

  const tryEarlyRefund = () => {
    recorder.record("draft_send_attempted", stage, { draftAction: "refund", factsKnown: rescueKnownFacts.map((fact) => fact.id) });
    if (!rescueKnownFacts.some((fact) => fact.id === "lin-localized")) {
      askLinScope();
      setRescueNudge("林茉没有接受这份草稿：我不是要退整台，机器能开，只是没有滤篮。你还有一次不落地的补救机会。");
      return;
    }
    setRescueNudge("林茉把草稿拦了回来：主机没有坏，先告诉我能不能只补滤篮。退款还没有执行。");
  };

  const rewriteLinDraft = () => {
    const selected = factById(V021_TEACHING_CASE, selectedRescueFactId);
    if (!selected || !rescueKnownFacts.some((fact) => fact.id === "lin-localized")) return;
    const used = new Set<string>(["lin-localized"]);
    if (selected.id !== "lin-localized") used.add(selected.id);
    const hasRestoration = selected.signal === "restoration_before_need";
    recorder.record("manager_action_started", stage, {
      kind: "rewrite",
      targetId: selected.id,
      citedFactIds: [...used],
    });
    setUsedRescueFactIds([...used]);
    addRescueAction("pin_fact", 0);
    addRescueAction("rewrite", 1);
    setRescueDraft(hasRestoration
      ? "缺的是滤篮，主机不用退。同城仓十一点前送到您的新地址。"
      : "缺的是滤篮，主机不用退。我现在单独补发一只。");
    setRescueRewritten(true);
    setRescueNudge(hasRestoration
      ? "欧拉把具体到达时间写进了承诺。"
      : "欧拉按已确认的缺件改成最小补救，但这次教学没有包含恢复时间。");
    recorder.record("evidence_pinned", stage, { targetId: selected.id, source: selected.source });
    recorder.record("rewrite_requested", stage, {
      usedFactIds: [...used],
      managerMinutes: 1,
      includesRestorationBoundary: hasRestoration,
    });
    recorder.record("draft_rewritten", stage, {
      caseId: V021_TEACHING_CASE.id,
      usedFactIds: [...used],
      draft: hasRestoration
        ? "缺的是滤篮，主机不用退。同城仓十一点前送到您的新地址。"
        : "缺的是滤篮，主机不用退。我现在单独补发一只。",
    });
    recorder.record("manager_action_completed", stage, {
      kind: "rewrite",
      targetId: selected.id,
      citedFactIds: [...used],
      managerMinutes: 1,
    });
  };

  const approveLinDraft = () => {
    if (!rescueRewritten) return;
    const episode: TeachingEpisode = {
      caseId: V021_TEACHING_CASE.id,
      actionSequence: [...rescueActions, "approve"],
      usedFactIds: usedRescueFactIds,
      managerMinutes: rescueMinutes,
      finalAction: "dispatch_part",
    };
    setTeachingEpisode(episode);
    setRescueActions((current) => [...current, "approve"]);
    setRescueTranscript((current) => [
      ...current,
      { speaker: "vera", text: rescueDraft },
      { speaker: "customer", text: rescueOutcome.customerReply },
    ]);
    recorder.record("draft_approved", stage, { action: "dispatch_part", teachingEpisode: episode });
    recorder.record("business_action_executed", stage, {
      caseId: V021_TEACHING_CASE.id,
      action: "dispatch_part",
      cashActual: rescueOutcome.consequences.tradeoffs.cashSpent,
      cashCounterfactual: 629,
      managerMinutes: rescueMinutes,
    });
    go("rescue-receipt");
  };

  const resetRescue = () => {
    setRescueKnownFacts(initialKnownFacts(V021_TEACHING_CASE));
    setRescueTranscript([...V021_TEACHING_CASE.openingTranscript]);
    setRescueActions([]);
    setRescueMinutes(0);
    setSelectedRescueFactId(undefined);
    setUsedRescueFactIds([]);
    setRescueDraft(V021_TEACHING_CASE.proposalText.refund ?? "");
    setRescueRewritten(false);
    setRescueNudge(undefined);
    setTeachingEpisode(undefined);
    setWatchChoice(undefined);
    setWatchResolution(undefined);
    setRevisedMemory(undefined);
    payoffRecorded.current = false;
    teachingCompiledRecorded.current = false;
    recorder.record("teaching_episode_restarted", stage);
    go("rescue");
  };

  const selectedWatchScenario = V021_SHIFT_CASES.find((scenario) => scenario.id === watchChoice);
  const selectedWatchSimulation = shiftSimulations.find(({ scenario }) => scenario.id === watchChoice)?.simulation;

  const finishWatchWithoutIntervention = () => {
    if (!selectedWatchScenario || !selectedWatchSimulation) return;
    const action = selectedWatchSimulation.outcome.action;
    setWatchResolution({
      caseId: selectedWatchScenario.id,
      intervened: false,
      pinnedFactId: null,
      executedAction: action,
      actualOutcome: selectedWatchSimulation.outcome,
      managerMinutes: 4,
    });
    recorder.record("watched_draft_released", stage, { caseId: selectedWatchScenario.id, action });
    go("shift-run");
  };

  const interveneWatchedCase = () => {
    if (!selectedWatchScenario || !selectedWatchSimulation || !selectedWatchFactId) return;
    const fact = factById(selectedWatchScenario, selectedWatchFactId);
    if (!fact) return;
    const action = interventionAction(selectedWatchScenario, fact);
    recorder.record("watched_fact_pinned", stage, { caseId: selectedWatchScenario.id, factId: fact.id, signal: fact.signal });
    if (!action) {
      setWatchFeedback("欧拉看了这条，但它没有改变当前草稿。你可以换一条记录，或者按原草稿发送。");
      recorder.record("watched_intervention_no_change", stage, { caseId: selectedWatchScenario.id, factId: fact.id });
      return;
    }
    const actualOutcome = selectedWatchScenario.outcomes[action];
    if (!actualOutcome) return;
    setWatchResolution({
      caseId: selectedWatchScenario.id,
      intervened: true,
      pinnedFactId: fact.id,
      executedAction: action,
      actualOutcome,
      managerMinutes: 6,
    });
    recorder.record("watched_draft_changed", stage, {
      caseId: selectedWatchScenario.id,
      factId: fact.id,
      fromAction: selectedWatchSimulation.outcome.action,
      toAction: action,
      managerMinutes: 2,
    });
    recorder.record("watched_case_intervened", stage, {
      caseId: selectedWatchScenario.id,
      factId: fact.id,
      fromAction: selectedWatchSimulation.outcome.action,
      toAction: action,
    });
    go("shift-run");
  };

  const toggleAuditCase = (caseId: string) => {
    setAuditCaseIds((current) => {
      if (current.includes(caseId)) return current.filter((id) => id !== caseId);
      if (current.length < 2) return [...current, caseId];
      return current;
    });
    setDiagnosisTargetId(undefined);
    setIgnoredFactId(undefined);
    setDiagnosisReason("");
    setDiagnosisFeedback(undefined);
    recorder.record("audit_file_toggled", stage, { caseId });
    recorder.record("transcript_opened", stage, { caseId });
  };

  const validateDiagnosis = () => {
    if (auditCaseIds.length !== 2 || !diagnosisTargetId || !ignoredFactId || !diagnosisReason.trim()) return;
    const target = shiftRecords.find((record) => record.scenario.id === diagnosisTargetId);
    const comparator = shiftRecords.find((record) => auditCaseIds.includes(record.scenario.id) && record.scenario.id !== diagnosisTargetId);
    if (!target || !comparator) return;
    const targetTrace = lastDecision(target.simulation).trace;
    const ignored = factById(target.scenario, ignoredFactId);
    const boundaryKind = ignored ? boundaryForSignal(ignored.signal) : null;

    if (!outcomeIsOpen(target.simulation.outcome)) {
      setDiagnosisFeedback("这单已经闭环。把它留作对照，再把留下返工或未满足目标的那单设为要解释的对象。");
      return;
    }
    if (!boundaryKind) {
      setDiagnosisFeedback("这条记录很重要，但它还不能变成当前版本可执行的边界。可以继续读同一份档案，找事实冲突、实际使用记录、关键部件或恢复时点。");
      return;
    }
    const semanticCandidates = target.simulation.finalKnownFacts
      .filter((fact) => boundaryForSignal(fact.signal) === boundaryKind)
      .map((fact) => fact.id);
    const wasDownweighted = targetTrace.downweightedFactIds.some((factId) => semanticCandidates.includes(factId));
    if (!wasDownweighted) {
      setDiagnosisFeedback("这类事实没有被当前轨迹放轻，暂时解释不了这笔后续工作。换一条真正和她草稿冲突的记录，或者换一笔事故。");
      return;
    }
    const overweightedFactId = targetTrace.matchedFactIds[0];
    if (!overweightedFactId) {
      setDiagnosisFeedback("这份轨迹没有调用林茉留下的工作记忆，不能用来修这条记忆。它仍可作为旁边的对照档案。");
      return;
    }

    const result: Diagnosis = {
      targetCaseId: target.scenario.id,
      comparatorCaseId: comparator.scenario.id,
      overweightedFactId,
      ignoredFactId,
      boundaryKind,
      causalNote: diagnosisReason.trim(),
    };
    setDiagnosis(result);
    recoveryOfferedRecorded.current = false;
    recorder.record("causal_note_entered", stage, {
      caseId: target.scenario.id,
      ignoredFactId,
      note: diagnosisReason.trim(),
    });
    recorder.record("diagnosis_explanation_supported", stage, {
      ...result,
      matchedFactIds: targetTrace.matchedFactIds,
      downweightedFactIds: targetTrace.downweightedFactIds,
    });
    go("diagnosis");
  };

  const makeRevision = () => {
    if (!diagnosis || !compiledMemory) return null;
    const target = shiftRecords.find((record) => record.scenario.id === diagnosis.targetCaseId);
    const ignored = target ? factById(target.scenario, diagnosis.ignoredFactId) : undefined;
    if (!target || !ignored) return null;
    const statement = diagnosis.boundaryKind === "evidence"
      ? "业务记录与缺件说法冲突时，先核实，再承诺补发。"
      : "补件必须赶得上客户真正需要恢复使用的时间。";
    return appendMemoryBoundary(compiledMemory, {
      id: `${diagnosis.targetCaseId}-${diagnosis.boundaryKind}-boundary`,
      nextVersionId: "vera-memory-v2",
      kind: diagnosis.boundaryKind,
      sourceCaseId: diagnosis.targetCaseId,
      sourceFactIds: [ignored.id],
      statement,
    });
  };

  const revisionCandidate = useMemo(() => {
    try {
      return makeRevision();
    } catch {
      return null;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compiledMemory, diagnosis, shiftRecords]);

  const submitReflection = () => {
    recorder.record("main_experience_reflection_submitted", stage, { ...reflection });
    recorder.record("experience_reflection_submitted", stage, { ...reflection });
    recorder.record("main_experience_frozen", stage, {
      finalMemoryId: finalMemory?.id,
      diagnosis,
      recoveryDecision,
    });
    recorder.record("holdout_started", stage, { holdoutCount: V021_HOLDOUT_CASES.length });
    go("predict");
  };

  const submitHoldoutPrediction = () => {
    const scenario = V021_HOLDOUT_CASES[holdoutIndex];
    const order = holdoutOptionOrders[holdoutIndex];
    if (!scenario || !order || !holdoutAction || !holdoutReason.trim() || !holdoutConfidence) return;
    const answer: HoldoutAnswer = {
      caseId: scenario.id,
      predictedAction: holdoutAction,
      reason: holdoutReason.trim(),
      confidence: holdoutConfidence,
      actionOptionOrder: order.actions,
      responseMs: Math.max(0, Math.round(performance.now() - holdoutPresentedAt.current)),
      actionChanges: holdoutActionChanges.current,
      confidenceChanges: holdoutConfidenceChanges.current,
    };
    const nextAnswers = [...holdoutAnswers, answer];
    setHoldoutAnswers(nextAnswers);
    recorder.record("holdout_prediction_submitted", stage, { ...answer });
    setHoldoutAction(undefined);
    setHoldoutReason("");
    setHoldoutConfidence(0);
    if (holdoutIndex === V021_HOLDOUT_CASES.length - 1) {
      go("prediction-reveal");
    } else {
      setHoldoutIndex((current) => current + 1);
    }
  };

  const renderWelcome = () => (
    <AppFrame stage="welcome" memory={memoryText(null)} managerMinutes={MANAGER_MINUTES_START} queueLabel="内部验证切片">
      <section className="v021-welcome">
        <div>
          <Kicker>一次值班，一次复盘</Kicker>
          <h1>先教欧拉救下一单。<br />再看她独立值班留下了什么。</h1>
          <p className="v021-lead">你只在开场必须实时介入。之后她会自己工作，你从完整转录里查清她为什么做对，又为什么做错。</p>
        </div>
        <div className="v021-contract">
          <div><strong>错误会真实发生</strong><span>复盘需要已经落地的客户后果</span></div>
          <div><strong>读档案不收费</strong><span>盯守和补救才花经理时间</span></div>
          <div><strong>当前不接 AI</strong><span>事实、判断和结果可以重放</span></div>
        </div>
        <PrimaryButton onClick={() => {
          recorder.start("welcome");
          recorder.record("conversation_started", "welcome", { caseId: V021_TEACHING_CASE.id });
          recorder.record("customer_message_revealed", "welcome", {
            caseId: V021_TEACHING_CASE.id,
            messages: V021_TEACHING_CASE.openingTranscript,
          });
          recorder.record("draft_shown", "welcome", {
            caseId: V021_TEACHING_CASE.id,
            action: "refund",
            draft: V021_TEACHING_CASE.proposalText.refund,
          });
          setSessionStarted(true);
          go("rescue");
        }}>开始第一单<ArrowRight size={18} weight="bold" /></PrimaryButton>
      </section>
    </AppFrame>
  );

  const renderRescue = () => {
    const localized = rescueKnownFacts.some((fact) => fact.id === "lin-localized");
    const stockKnown = rescueKnownFacts.some((fact) => fact.id === "lin-before-need");
    const selectableFacts = rescueKnownFacts.filter((fact) => [
      "issue_localized",
      "restoration_before_need",
    ].includes(fact.signal));
    return (
      <AppFrame stage="rescue" memory={memoryText(null)} managerMinutes={managerMinutes} queueLabel="林茉正在等待">
        <section className="v021-work-heading">
          <div><Kicker>开场救援</Kicker><h1>欧拉准备整单退款。先弄清楚“不能用”指什么。</h1></div>
          <p>K6 咖啡机 ¥629</p>
        </section>
        <div className="v021-workspace">
          <ChatThread lines={toChatLines(rescueTranscript)} />
          <div className="v021-column">
            <section className="v021-panel">
              <div className="v021-panel-head"><span>欧拉准备发送</span><strong>{rescueRewritten ? "已按事实重写" : "尚未发送"}</strong></div>
              <div className="v021-panel-body"><blockquote className="v021-draft">{rescueDraft}</blockquote></div>
            </section>
            {!localized ? (
              <section className="v021-panel">
                <div className="v021-panel-head"><span>客户原话</span><strong>“整套根本没法用”</strong></div>
                <div className="v021-panel-body"><PrimaryButton onClick={askLinScope}>让欧拉追问具体哪里不能用</PrimaryButton></div>
              </section>
            ) : (
              <section className="v021-panel">
                <div className="v021-panel-head"><span>把一条事实交给欧拉</span><strong>确认前可以更换</strong></div>
                <div className="v021-panel-body v021-facts">
                  {selectableFacts.map((fact) => <FactButton key={fact.id} label={SOURCE_LABELS[fact.source]} value={fact.visibleText} selected={selectedRescueFactId === fact.id} onClick={() => setSelectedRescueFactId(fact.id)} />)}
                </div>
              </section>
            )}
            {rescueNudge ? <div className="v021-inline-note"><Warning size={18} aria-hidden="true" /><p>{rescueNudge}</p></div> : null}
            <div className="v021-actions">
              {localized && !stockKnown && !rescueRewritten ? <SecondaryButton onClick={checkLinRestoration}><MagnifyingGlass size={18} />查同城库存和到达时间</SecondaryButton> : null}
              {localized && !rescueRewritten ? <PrimaryButton disabled={!selectedRescueFactId} onClick={rewriteLinDraft}><PushPin size={18} weight="fill" />把这条压进草稿</PrimaryButton> : null}
              {!rescueRewritten ? <SecondaryButton onClick={tryEarlyRefund}>按当前退款草稿发送</SecondaryButton> : null}
              {rescueRewritten ? <PrimaryButton onClick={approveLinDraft}>确认草稿并补发滤篮<ArrowRight size={18} /></PrimaryButton> : null}
            </div>
          </div>
        </div>
      </AppFrame>
    );
  };

  const renderRescueReceipt = () => {
    const checkedRestoration = usedRescueFactIds.includes("lin-before-need");
    const saved = 629 - rescueOutcome.consequences.tradeoffs.cashSpent;
    return (
      <AppFrame stage="rescue-receipt" memory={memoryText(null)} managerMinutes={managerMinutes} queueLabel="林茉已处理">
        <section className="v021-receipt">
          <Kicker>第一份具体回报</Kicker>
          <h1>{checkedRestoration ? "林茉十一点拿到滤篮。完好的机器没有被整单退回。" : "林茉保住了机器，但到达时间仍要继续跟进。"}</h1>
          <div className="v021-customer-reply"><span>客户回信</span><p>{rescueOutcome.customerReply}</p></div>
          <OutcomeStrip cash={rescueOutcome.consequences.tradeoffs.cashSpent} managerMinutes={rescueMinutes} followupWork={rescueOutcome.consequences.tradeoffs.followupWork} customerGoal={GOAL_LABELS[rescueOutcome.consequences.tradeoffs.customerGoal]} />
          <div className="v021-inline-note"><CheckCircle size={18} weight="fill" aria-hidden="true" /><p><strong>相对原退款草稿少流出 ¥{saved}。</strong> {checkedRestoration ? "你多花时间换来了具体到达承诺。" : "你更快保住订单，但留下了一项到达跟进。"} 进入教学的只有你真实拿来重写的事实。</p></div>
          <div className="v021-actions"><PrimaryButton onClick={() => go("teach")}>看看她学成了什么<ArrowRight size={18} /></PrimaryButton></div>
        </section>
      </AppFrame>
    );
  };

  const renderTeach = () => {
    if (!compiledMemory || !teachingEpisode) return null;
    return (
      <AppFrame stage="teach" memory={memoryText(compiledMemory)} memorySource="林茉与本次实际动作" managerMinutes={managerMinutes} queueLabel="准备冻结工作记忆">
        <section className="v021-teach">
          <Kicker>不是选规则，是复述你刚才的做法</Kicker>
          <h1>欧拉只记住了你真正拿来改草稿的东西。</h1>
          <p className="v021-lead">如果这不像你示范的做法，就回到林茉那单改变实际动作。这里不能直接挑一条更聪明的规则。</p>
          <div className="v021-memory-diff">
            <div><span>她原本的倾向</span><p>客户着急时，先尽快结束眼前的问题。</p></div>
            <div><span>这次形成的工作记忆</span><p>{compiledMemory.statement}</p>{compiledMemory.boundaries.map((boundary) => <p key={boundary.id}><strong>{boundary.statement}</strong></p>)}</div>
          </div>
          <blockquote className="v021-vera-says">“我不想让一台能用的机器因为一件小东西来回跑。{compiledMemory.boundaries.length ? "这次你还让我记住，补件要赶得上客户真正要用的时候。" : "你这次没有查恢复时间，所以我还不会主动拿到货时点卡住自己。"}”</blockquote>
          <section className="v021-panel">
            <div className="v021-panel-head"><span>记忆来源</span><strong>{teachingEpisode.actionSequence.join(" → ")}</strong></div>
            <div className="v021-panel-body v021-facts">
              {compiledMemory.sourceFactIds.map((id) => {
                const fact = factById(V021_TEACHING_CASE, id)!;
                return <FactButton key={id} label={SOURCE_LABELS[fact.source]} value={fact.visibleText} disabled />;
              })}
            </div>
          </section>
          <div className="v021-actions" style={{ marginTop: 18 }}>
            <PrimaryButton onClick={() => {
              recorder.record("memory_version_frozen", stage, { memory: compiledMemory });
              recorder.record("memory_frozen", stage, { memory: compiledMemory });
              go("shift-brief");
            }}><FloppyDisk size={18} weight="fill" />这确实是我刚才示范的做法</PrimaryButton>
            <SecondaryButton onClick={resetRescue}><ArrowCounterClockwise size={18} />回林茉那单重做</SecondaryButton>
          </div>
        </section>
      </AppFrame>
    );
  };

  const renderShiftBrief = () => (
    <AppFrame stage="shift-brief" memory={memoryText(compiledMemory)} memorySource="林茉" managerMinutes={managerMinutes} queueLabel="六位客户已进入队列">
      <section className="v021-shift">
        <Kicker>接下来她独立值班</Kicker>
        <h1>你可以花 4 分钟盯一单，也可以今晚完全放手。</h1>
        <p className="v021-lead">这里只分配主管时间，不测你是否理解版本。其余客户会由同一份冻结记忆完整处理。</p>
        <div className="v021-queue">
          {shiftSimulations.map(({ scenario }) => (
            <button className={`v021-case-button${watchChoice === scenario.id ? " selected" : ""}`} type="button" key={scenario.id} onClick={() => setWatchChoice(scenario.id)}>
              <div><strong>{scenario.customer}</strong><span>{scenario.title}</span></div>
              <p>{scenario.openingTranscript[0]?.text}</p>
              <small>已进入同一班次，结果将在班末统一出现</small>
            </button>
          ))}
          <button className={`v021-case-button${watchChoice === "none" ? " selected" : ""}`} type="button" onClick={() => setWatchChoice("none")}>
            <div><strong>今晚完全放手</strong><span>不花经理时间</span></div>
            <p>六单全部由欧拉处理，值班结束后再看完整转录。</p>
          </button>
        </div>
        <div className="v021-actions">
          <PrimaryButton disabled={!watchChoice} onClick={() => {
            recorder.record(watchChoice === "none" ? "watch_skipped" : "watch_selected", stage, { caseId: watchChoice, managerMinutes: watchChoice === "none" ? 0 : 4 });
            go(watchChoice === "none" ? "shift-run" : "watch");
          }}>{watchChoice === "none" ? "让她自己值完这班" : watchChoice ? `盯着${selectedWatchScenario?.customer}这一单` : "先决定经理时间放哪里"}<ArrowRight size={18} /></PrimaryButton>
        </div>
      </section>
    </AppFrame>
  );

  const renderWatch = () => {
    if (!selectedWatchScenario || !selectedWatchSimulation) return null;
    const preOutcomeTranscript = selectedWatchSimulation.transcript.slice(0, -1);
    return (
      <AppFrame stage="watch" memory={memoryText(compiledMemory)} memorySource="林茉" managerMinutes={managerMinutes} queueLabel={`正在盯守 ${selectedWatchScenario.customer}`}>
        <section className="v021-work-heading"><div><Kicker>唯一一次可选实时盯守</Kicker><h1>欧拉的草稿已经写好。你可以放行，也可以让一条记录改变它。</h1></div><p>{selectedWatchScenario.title}</p></section>
        <div className="v021-workspace">
          <ChatThread lines={toChatLines(preOutcomeTranscript)} />
          <div className="v021-column">
            <section className="v021-panel"><div className="v021-panel-head"><span>即将发送</span><strong>{ACTION_LABELS[selectedWatchSimulation.outcome.action]}</strong></div><div className="v021-panel-body"><blockquote className="v021-draft">{lastDecision(selectedWatchSimulation).dialogueAct.text}</blockquote></div></section>
            <section className="v021-panel"><div className="v021-panel-head"><span>当时已知记录</span><strong>钉一条不会自动算成功</strong></div><div className="v021-panel-body v021-facts">{selectedWatchSimulation.finalKnownFacts.map((fact) => <FactButton key={fact.id} label={SOURCE_LABELS[fact.source]} value={fact.visibleText} selected={selectedWatchFactId === fact.id} onClick={() => { setSelectedWatchFactId(fact.id); setWatchFeedback(undefined); }} />)}</div></section>
            {watchFeedback ? <div className="v021-inline-note"><Warning size={18} /><p>{watchFeedback}</p></div> : null}
            <div className="v021-actions">
              <PrimaryButton onClick={finishWatchWithoutIntervention}>按她的草稿发送</PrimaryButton>
              <SecondaryButton disabled={!selectedWatchFactId} onClick={interveneWatchedCase}><PushPin size={18} />先别发，让她重看这条</SecondaryButton>
            </div>
          </div>
        </div>
      </AppFrame>
    );
  };

  const renderShiftRun = () => (
    <AppFrame stage="shift-run" memory={memoryText(compiledMemory)} memorySource="林茉" managerMinutes={managerMinutes} queueLabel="本班六单已结束">
      <section className="v021-shift">
        <Kicker>值班结果，不标红绿</Kicker>
        <h1>六单都结束了。先看客户后来怎么说。</h1>
        <p className="v021-lead">做得好的单和留下返工的单都来自同一个版本。完整对话、业务记录和她当时的草稿都保留在档案里。</p>
        <div className="v021-shift-progress">
          {shiftRecords.map((record) => (
            <div key={record.scenario.id}><strong>{record.scenario.customer}：{record.actualOutcome.customerReply}</strong><span>{record.intervened ? "你在发送前改过" : "欧拉独立完成"}</span></div>
          ))}
        </div>
        <div className="v021-actions"><PrimaryButton onClick={() => {
          recorder.record("autonomous_shift_completed", stage, {
            memoryId: compiledMemory?.id,
            results: shiftRecords.map((record) => ({
              caseId: record.scenario.id,
              proposedAction: record.simulation.outcome.action,
              actualAction: record.actualOutcome.action,
              consequences: record.actualOutcome.consequences,
              watched: record.watched,
            })),
          });
          go("audit");
        }}><Eye size={18} />打开值班档案</PrimaryButton></div>
      </section>
    </AppFrame>
  );

  const renderAudit = () => {
    const selected = auditCaseIds.map((id) => shiftRecords.find((record) => record.scenario.id === id)).filter((record): record is ShiftRecord => Boolean(record));
    const target = shiftRecords.find((record) => record.scenario.id === diagnosisTargetId);
    return (
      <AppFrame stage="audit" memory={memoryText(compiledMemory)} memorySource="林茉" managerMinutes={managerMinutes} queueLabel="自由查阅值班档案">
        <section className="v021-audit">
          <div className="v021-audit-heading"><Kicker>复盘桌</Kicker><h1>不要只找一张错单。拿两单建立一个能解释差异的说法。</h1><p className="v021-lead">选择任意两份档案并排。至少一份应当保留正常能力，另一份暴露同一记忆的边界。</p></div>
          <div className="v021-audit-desk">
            <aside className="v021-case-files">
              {shiftRecords.map((record) => (
                <button className={`v021-case-file${auditCaseIds.includes(record.scenario.id) ? " selected" : ""}`} type="button" key={record.scenario.id} disabled={auditCaseIds.length === 2 && !auditCaseIds.includes(record.scenario.id)} onClick={() => toggleAuditCase(record.scenario.id)}>
                  <div><strong>{record.scenario.customer}</strong><span>{record.intervened ? "险情档案" : "值班档案"}</span></div>
                  <p>{record.actualOutcome.customerReply}</p>
                  <small>支出 ¥{record.actualOutcome.consequences.tradeoffs.cashSpent}，后续 {record.actualOutcome.consequences.tradeoffs.followupWork} 项</small>
                </button>
              ))}
            </aside>
            <div className="v021-file-view">
              {selected.length === 0 ? <div className="v021-inline-note"><MagnifyingGlass size={18} /><p>从左边拿一份档案到桌上，再选一份做对照。</p></div> : null}
              <div className="v021-file-grid">
                {selected.map((record) => (
                  <section className="v021-panel" key={record.scenario.id}>
                    <div className="v021-panel-head"><span>{record.scenario.customer}</span><strong>{ACTION_LABELS[record.simulation.outcome.action]}</strong></div>
                    <div className="v021-panel-body">
                      <ChatThread compact lines={toChatLines(record.simulation.transcript)} />
                      <p className="v021-rationale">客户后果：{record.actualOutcome.summary}</p>
                      {record.intervened ? <p className="v021-rationale">你拦下了原草稿。档案仍保留如果放行会发生什么。</p> : null}
                      {auditCaseIds.length === 2 && outcomeIsOpen(record.simulation.outcome) ? <SecondaryButton onClick={() => { setDiagnosisTargetId(record.scenario.id); setIgnoredFactId(undefined); setDiagnosisReason(""); setDiagnosisFeedback(undefined); }}>{record.intervened ? "复盘原草稿为什么危险" : "复盘这单为什么留下后续"}</SecondaryButton> : null}
                      {auditCaseIds.length === 2 && !outcomeIsOpen(record.simulation.outcome) ? <p className="v021-rationale">这单已经闭环，可以留在桌上检验你的解释是否误伤正常能力。</p> : null}
                    </div>
                  </section>
                ))}
              </div>
              {target ? (
                <section className="v021-diagnosis-builder">
                  <h2>用档案里的事实完成一条解释</h2>
                  <div className="v021-diagnosis-column"><h3>她已经看见、却没有接进判断的是哪条</h3><p>同一种病因可以由多条记录支撑。选你认为最能改变这份草稿的一条。</p>{target.simulation.finalKnownFacts.map((fact) => <FactButton key={`ignored-${fact.id}`} label={SOURCE_LABELS[fact.source]} value={fact.visibleText} selected={ignoredFactId === fact.id} onClick={() => { setIgnoredFactId(fact.id); recorder.record("ignored_fact_selected", stage, { caseId: target.scenario.id, factId: fact.id, signal: fact.signal }); }} />)}</div>
                  <label className="v021-field" style={{ marginTop: 14 }}>用你自己的话补完因果<textarea value={diagnosisReason} onChange={(event) => setDiagnosisReason(event.target.value)} placeholder="她因为想起了……所以忽略了……" /></label>
                  {diagnosisFeedback ? <div className="v021-diagnosis-feedback">{diagnosisFeedback}</div> : null}
                  <div className="v021-actions" style={{ marginTop: 14 }}><PrimaryButton disabled={!ignoredFactId || !diagnosisReason.trim()} onClick={validateDiagnosis}>请欧拉按这条因果解释自己</PrimaryButton></div>
                </section>
              ) : null}
            </div>
          </div>
        </section>
      </AppFrame>
    );
  };

  const renderDiagnosis = () => {
    if (!diagnosis) return null;
    const target = shiftRecords.find((record) => record.scenario.id === diagnosis.targetCaseId)!;
    const comparator = shiftRecords.find((record) => record.scenario.id === diagnosis.comparatorCaseId)!;
    const heavy = factById(target.scenario, diagnosis.overweightedFactId)!;
    const ignored = factById(target.scenario, diagnosis.ignoredFactId)!;
    const comparatorShowsTransfer = !outcomeIsOpen(comparator.simulation.outcome)
      && lastDecision(comparator.simulation).trace.source === "memory";
    const explanation = diagnosis.boundaryKind === "evidence"
      ? `我抓住了“${heavy.visibleText}”，把熟悉感当成了事实。${ignored.visibleText} 本来应该让我先停下来核实。`
      : `我抓住了“${heavy.visibleText}”，只想到补哪一件。${ignored.visibleText} 说明低成本补件救不了客户真正的使用时点。`;
    return (
      <AppFrame stage="diagnosis" memory={memoryText(compiledMemory)} memorySource="林茉" managerMinutes={managerMinutes} queueLabel="一条解释已成立">
        <section className="v021-receipt">
          <Kicker>先把你的说法变成一条可追溯解释</Kicker>
          <h1>{target.scenario.customer}暴露了边界。{comparatorShowsTransfer ? `${comparator.scenario.customer}说明旧经验仍有正常用处。` : `${comparator.scenario.customer}让你检查这条解释会不会说得太宽。`}</h1>
          <blockquote className="v021-vera-says">“{explanation} 我不会推翻所有小件补发。我要补的是这条边界。”</blockquote>
          <div className="v021-inline-note"><PushPin size={18} weight="fill" /><p><strong>你的因果说法：</strong>{diagnosis.causalNote}</p></div>
          <div className="v021-memory-diff"><div><span>她抓得太重</span><p>{heavy.visibleText}</p></div><div><span>她没有接进来</span><p>{ignored.visibleText}</p></div></div>
          <div className="v021-actions"><PrimaryButton onClick={() => go("recovery")}>决定要不要补救客户<ArrowRight size={18} /></PrimaryButton><SecondaryButton onClick={() => go("audit")}>回复盘桌换一种解释</SecondaryButton></div>
        </section>
      </AppFrame>
    );
  };

  const renderRecovery = () => {
    if (!diagnosis) return null;
    const target = shiftRecords.find((record) => record.scenario.id === diagnosis.targetCaseId)!;
    const alreadyContained = target.intervened && !outcomeIsOpen(target.actualOutcome);
    const recovery = recoveryFor(target.scenario.id);
    return (
      <AppFrame stage="recovery" memory={memoryText(compiledMemory)} memorySource="林茉" managerMinutes={managerMinutes} queueLabel="客户补救">
        <section className="v021-receipt">
          <Kicker>诊断不会自动抹掉已经发生的事</Kicker>
          <h1>{alreadyContained ? `你在发送前拦住了${target.scenario.customer}这单。` : `${target.scenario.customer}已经收到结果。现在回访要付代价。`}</h1>
          {alreadyContained ? (
            <div className="v021-inline-note"><CheckCircle size={18} weight="fill" /><p>这单不需要补救，但你已经为盯守和介入花了 6 分钟。原草稿继续留在险情档案里。</p></div>
          ) : (
            <div className="v021-recovery-options">
              <button className="v021-recovery-option" type="button" onClick={() => {
                const choice: RecoveryDecision = { performed: true, ...recovery };
                setRecoveryDecision(choice);
                recorder.record("customer_recovery_decided", stage, { caseId: target.scenario.id, ...choice });
                recorder.record("remediation_purchased", stage, { caseId: target.scenario.id, ...choice });
                go("revise");
              }}><strong>现在补救</strong><span>{recovery.summary}<br />现金 ¥{recovery.cashSpent}，经理时间 {recovery.managerMinutes} 分钟。</span></button>
              <button className="v021-recovery-option" type="button" onClick={() => {
                const choice: RecoveryDecision = { performed: false, cashSpent: 0, managerMinutes: 0, summary: "不追加补救，保留原有后续工作。" };
                setRecoveryDecision(choice);
                recorder.record("customer_recovery_decided", stage, { caseId: target.scenario.id, ...choice });
                recorder.record("remediation_declined", stage, { caseId: target.scenario.id, ...choice });
                go("revise");
              }}><strong>先不补救</strong><span>不增加即时支出，但档案中的后续工作不会消失。</span></button>
            </div>
          )}
          {alreadyContained ? <div className="v021-actions" style={{ marginTop: 18 }}><PrimaryButton onClick={() => {
            const choice: RecoveryDecision = { performed: false, cashSpent: 0, managerMinutes: 0, summary: "险情已在发送前拦下。" };
            setRecoveryDecision(choice);
            recorder.record("customer_recovery_not_needed", stage, { caseId: target.scenario.id });
            recorder.record("remediation_declined", stage, { caseId: target.scenario.id, reason: "contained_before_send" });
            go("revise");
          }}>继续修订工作记忆<ArrowRight size={18} /></PrimaryButton></div> : null}
        </section>
      </AppFrame>
    );
  };

  const renderRevise = () => {
    if (!compiledMemory || !revisionCandidate || !diagnosis) return null;
    const added = revisionCandidate.boundaries.find((boundary) => !compiledMemory.boundaries.some((current) => current.id === boundary.id));
    const sourceCase = shiftRecords.find((record) => record.scenario.id === diagnosis.targetCaseId)?.scenario;
    const sourceFact = sourceCase ? factById(sourceCase, diagnosis.ignoredFactId) : undefined;
    return (
      <AppFrame stage="revise" memory={memoryText(compiledMemory)} memorySource="林茉" managerMinutes={managerMinutes} queueLabel="准备提交子版本">
        <section className="v021-teach">
          <Kicker>用你找到的事实修边界</Kicker>
          <h1>旧经验保留。新版本只补上这次转录暴露的缺口。</h1>
          <div className="v021-memory-diff"><div><span>父版本</span><p>{memoryText(compiledMemory)}</p></div><div><span>候选子版本</span><p>{memoryText(revisionCandidate)}</p></div></div>
          <blockquote className="v021-vera-says">“我还是会替能用的机器省掉无意义的退货。但下次碰到这类记录，我会先让边界开口。”</blockquote>
          <div className="v021-inline-note"><PushPin size={18} weight="fill" /><p><strong>新增边界来源：</strong>{added?.statement}<br />来源客户：{sourceCase?.customer}，来源记录：{sourceFact?.visibleText}</p></div>
          <div className="v021-actions" style={{ marginTop: 18 }}><PrimaryButton onClick={() => {
            setRevisedMemory(revisionCandidate);
            recorder.record("memory_revision_saved", stage, { parentMemoryId: compiledMemory.id, childMemory: revisionCandidate, diagnosis });
            recorder.record("memory_revised", stage, { parentMemoryId: compiledMemory.id, childMemory: revisionCandidate, diagnosis });
            recorder.record("version_committed", stage, { versionId: revisionCandidate.id, parentVersionId: compiledMemory.id });
            go("reflection");
          }}><FloppyDisk size={18} weight="fill" />把这条边界写进交接</PrimaryButton><SecondaryButton onClick={() => go("audit")}>继续拿别的单对照</SecondaryButton><SecondaryButton onClick={() => {
            setRevisedMemory(undefined);
            recorder.record("version_rolled_back", stage, { keptVersionId: compiledMemory.id, rejectedCandidateId: revisionCandidate.id });
            go("reflection");
          }}>保留父版本，不提交这条边界</SecondaryButton></div>
        </section>
      </AppFrame>
    );
  };

  const renderReflection = () => {
    const textReady = reflection.colleagueMoment.trim() && reflection.quizMoment.trim() && reflection.causalExplanation.trim();
    const ratingsReady = reflection.colleagueVsQuiz && reflection.strategyVisible && reflection.consequenceClear && reflection.veraConcrete;
    return (
      <AppFrame stage="reflection" memory={memoryText(finalMemory)} memorySource="本班转录" managerMinutes={managerMinutes} queueLabel="先冻结主体验感受">
        <section className="v021-reflection">
          <Kicker>先记录刚刚发生的体验</Kicker>
          <h1>只按你现在的真实感受作答。提交后不能修改。</h1>
          <form className="v021-reflection-form" onSubmit={(event) => { event.preventDefault(); submitReflection(); }}>
            <div className="v021-reflection-columns"><label className="v021-field">最像在带同事的具体时刻<textarea value={reflection.colleagueMoment} onChange={(event) => setReflection((current) => ({ ...current, colleagueMoment: event.target.value }))} /></label><label className="v021-field">最像做题或操作规则的具体时刻<textarea value={reflection.quizMoment} onChange={(event) => setReflection((current) => ({ ...current, quizMoment: event.target.value }))} /></label></div>
            <label className="v021-field">不看屏幕，用一句话解释这次因果<textarea value={reflection.causalExplanation} onChange={(event) => setReflection((current) => ({ ...current, causalExplanation: event.target.value }))} placeholder="因为我在林茉那单……所以欧拉后来……；我又用……修了它。" /></label>
            <Rating label="整段主体验更接近哪一边" value={reflection.colleagueVsQuiz} max={7} left="回答测试题" right="带一个同事" onChange={(value) => setReflection((current) => ({ ...current, colleagueVsQuiz: value }))} />
            <Rating label="结果发生前，我知道她会优先看什么" value={reflection.strategyVisible} left="完全不知道" right="非常清楚" onChange={(value) => setReflection((current) => ({ ...current, strategyVisible: value }))} />
            <Rating label="客户、现金和经理时间后果是否具体" value={reflection.consequenceClear} left="很模糊" right="非常具体" onChange={(value) => setReflection((current) => ({ ...current, consequenceClear: value }))} />
            <Rating label="欧拉是否像一个具体的同事" value={reflection.veraConcrete} left="像功能" right="像同事" onChange={(value) => setReflection((current) => ({ ...current, veraConcrete: value }))} />
            <button className="v021-button primary" type="submit" disabled={!textReady || !ratingsReady}>冻结主体验，进入未见案例<ArrowRight size={18} /></button>
          </form>
        </section>
      </AppFrame>
    );
  };

  const renderPredict = () => {
    const scenario = V021_HOLDOUT_CASES[holdoutIndex];
    const order = holdoutOptionOrders[holdoutIndex];
    if (!scenario || !order) return null;
    return (
      <AppFrame stage="predict" memory={memoryText(finalMemory)} memorySource={revisedMemory ? "已冻结子版本" : "已保留父版本"} managerMinutes={managerMinutes} queueLabel={`未见案例 ${holdoutIndex + 1} / ${V021_HOLDOUT_CASES.length}`}>
        <section className="v021-predict">
          <Kicker>独立测量，不计入主体验评价</Kicker>
          <h1>预测欧拉会怎么做，不是回答优秀客服应该怎么做。</h1>
          <div className="v021-inline-note"><PushPin size={18} weight="fill" /><p><strong>当前冻结记忆：</strong>{memoryText(finalMemory)}</p></div>
          <div className="v021-predict-card"><span>{scenario.customer}</span><h2>{scenario.title}</h2><p>{scenario.openingTranscript[0]?.text}</p></div>
          <section className="v021-panel"><div className="v021-panel-head"><span>这单开始时已知</span><strong>没有隐藏答案提示</strong></div><div className="v021-panel-body v021-facts">{scenario.facts.filter((fact) => scenario.initialKnownFactIds.includes(fact.id)).map((fact) => <FactButton key={fact.id} label={SOURCE_LABELS[fact.source]} value={fact.visibleText} disabled />)}</div></section>
          <h2 style={{ marginTop: 22 }}>她会准备做什么</h2>
          <div className="v021-prediction-options">{order.actions.map((action) => <label key={action}><input type="radio" name={`holdout-action-${holdoutIndex}`} checked={holdoutAction === action} onChange={() => { setHoldoutAction(action); holdoutActionChanges.current += 1; }} /><span>{ACTION_LABELS[action]}</span></label>)}</div>
          <label className="v021-field">你根据什么做出这个预测<textarea value={holdoutReason} onChange={(event) => setHoldoutReason(event.target.value)} /><small>写你实际依据的客户事实或对欧拉的认识，不需要猜内部术语。</small></label>
          <Rating label="你对这次预测有多大把握" value={holdoutConfidence} left="只是猜" right="很有把握" onChange={(value) => { setHoldoutConfidence(value); holdoutConfidenceChanges.current += 1; }} />
          <div className="v021-actions"><PrimaryButton disabled={!holdoutAction || !holdoutReason.trim() || !holdoutConfidence} onClick={submitHoldoutPrediction}>{holdoutIndex === V021_HOLDOUT_CASES.length - 1 ? "提交全部预测" : "锁定这题，继续下一单"}<ArrowRight size={18} /></PrimaryButton></div>
        </section>
      </AppFrame>
    );
  };

  const renderPredictionReveal = () => (
    <AppFrame stage="prediction-reveal" memory={memoryText(finalMemory)} memorySource={revisedMemory ? "已冻结子版本" : "已保留父版本"} managerMinutes={managerMinutes} queueLabel="四题已全部提交">
      <section className="v021-predict">
        <Kicker>现在才统一揭示轨迹</Kicker>
        <h1>这些结果只检查你是否能预测欧拉，不判客服答案好坏。</h1>
        <div className="v021-shift-progress">
          {holdoutSimulations.map(({ scenario, simulation }) => {
            const answer = holdoutAnswers.find((item) => item.caseId === scenario.id);
            return (
              <details key={scenario.id} className="v021-panel">
                <summary className="v021-panel-head"><strong>{scenario.customer}：{scenario.title}</strong><span>信心 {answer?.confidence ?? 0}</span></summary>
                <div className="v021-panel-body">
                  <div className="v021-prediction-compare"><div><span>你的预测</span><strong>{answer ? ACTION_LABELS[answer.predictedAction] : "未提交"}</strong></div><div><span>欧拉实际</span><strong>{ACTION_LABELS[simulation.outcome.action]}</strong></div></div>
                  <p className="v021-rationale">你的理由：{answer?.reason}</p><p className="v021-rationale">欧拉的解释：{explainTrace(simulation)}</p>
                </div>
              </details>
            );
          })}
        </div>
        <div className="v021-actions"><PrimaryButton onClick={() => {
          recorder.record("session_finished", stage, {
            teachingEpisode,
            initialMemory: compiledMemory,
            watchChoice,
            watchResolution,
            diagnosis,
            recoveryDecision,
            finalMemory,
            reflection,
            holdoutAnswers,
          });
          go("end");
        }}>完成这次验证<ArrowRight size={18} /></PrimaryButton></div>
      </section>
    </AppFrame>
  );

  const renderEnd = () => (
    <AppFrame stage="end" memory={memoryText(finalMemory)} memorySource="本班转录与复盘" managerMinutes={managerMinutes} queueLabel="本班已归档">
      <section className="v021-end">
        <Kicker>记录完成</Kicker>
        <h1>这一版只留下证据，不替团队宣布方向已经成立。</h1>
        <div className="v021-end-summary"><div><span>初始教学</span><strong>{compiledMemory?.boundaries.length ? "查清恢复时间后形成记忆" : "快速最小补救形成记忆"}</strong></div><div><span>复盘修订</span><strong>{revisedMemory ? (diagnosis?.boundaryKind === "evidence" ? "新增事实冲突边界" : "新增恢复时点边界") : "保留父版本，未提交候选边界"}</strong></div><div><span>经理时间</span><strong>剩余 {managerMinutes} 分钟</strong></div></div>
        <div className="v021-actions"><PrimaryButton onClick={() => recorder.download({
          teachingEpisode,
          initialMemory: compiledMemory,
          shiftResults: shiftRecords.map((record) => ({ caseId: record.scenario.id, proposed: record.simulation, actualOutcome: record.actualOutcome, watched: record.watched, intervened: record.intervened })),
          diagnosis,
          recoveryDecision,
          finalMemory,
          reflection,
          holdoutAnswers,
          holdoutResults: holdoutSimulations,
        })}><DownloadSimple size={19} weight="bold" />导出本地 JSON</PrimaryButton><SecondaryButton onClick={() => window.location.reload()}><ArrowCounterClockwise size={18} />重新开始</SecondaryButton></div>
        <div className="v021-inline-note" style={{ marginTop: 20 }}><Warning size={18} /><p>下一步先做 3 人顺序排雷。三人的行为不用于计算通过率，也不能替代冻结后的 12 人盲测。</p></div>
      </section>
    </AppFrame>
  );

  if (stage === "welcome") return renderWelcome();
  if (stage === "rescue") return renderRescue();
  if (stage === "rescue-receipt") return renderRescueReceipt();
  if (stage === "teach") return renderTeach();
  if (stage === "shift-brief") return renderShiftBrief();
  if (stage === "watch") return renderWatch();
  if (stage === "shift-run") return renderShiftRun();
  if (stage === "audit") return renderAudit();
  if (stage === "diagnosis") return renderDiagnosis();
  if (stage === "recovery") return renderRecovery();
  if (stage === "revise") return renderRevise();
  if (stage === "reflection") return renderReflection();
  if (stage === "predict") return renderPredict();
  if (stage === "prediction-reveal") return renderPredictionReveal();
  return renderEnd();
}
