import { useEffect, useMemo, useState } from "react";
import {
  ArrowCounterClockwise,
  ArrowRight,
  DownloadSimple,
  FloppyDisk,
  GitBranch,
  MagnifyingGlass,
  PushPin,
  Sparkle,
  Warning,
} from "@phosphor-icons/react";
import {
  AppFrame,
  ChatThread,
  DraftPanel,
  Eyebrow,
  ObjectPicker,
  OutcomeReceipt,
  PrimaryButton,
  SecondaryButton,
  stripRecallPrefix,
  type ChatLine,
  type SelectableObject,
  type V02Stage,
} from "./components";
import {
  createDraftReviewRound,
  decideVersion,
  resolvePlanDecision,
  reviewDraft,
} from "./engine";
import {
  V02_DIALOGUE_LINES,
  V02_SCALE_DRAFTS,
  getDialogueLines,
  getDraft,
  revealTraceAfterResolution,
} from "./dialogue";
import { V02_CONVERSATIONS, V02_SCALE_MOMENT } from "./scenario";
import { V02TelemetryRecorder } from "./telemetry";
import type {
  PlanDecisionResult,
  PlanProjection,
  VersionChoice,
  VersionDecision,
} from "./types";
import "./styles.css";

type MemoryMode = "broad" | "bounded";
type BoundaryOutcome = "unit" | "refund" | "late";

interface ReflectionAnswers {
  causal: string;
  colleagueMoment: string;
  quizMoment: string;
  impactRecall: string;
  veraDescription: string;
  strategyVisible: number;
  consequenceClear: number;
  veraConcrete: number;
  colleagueVsQuiz: number;
}

const EMPTY_REFLECTION: ReflectionAnswers = {
  causal: "",
  colleagueMoment: "",
  quizMoment: "",
  impactRecall: "",
  veraDescription: "",
  strategyVisible: 0,
  consequenceClear: 0,
  veraConcrete: 0,
  colleagueVsQuiz: 0,
};

const EFFORT = {
  delegationReviewMinutes: 1,
  correctionOverheadMinutes: 2,
} as const;

const LIN_REFUND: PlanProjection = {
  id: "lin-full-refund",
  label: "整单退款",
  summary: "退回整单，客户下午仍没有可用机器。",
  hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
  tradeoffs: { cashSpent: 629, customerGoal: "unmet", waitingTurns: 0, managerMinutes: 6, followupWork: 2 },
};

const LIN_RESCUE: PlanProjection = {
  id: "lin-same-day-part",
  label: "同城补发滤篮",
  summary: "十一点前送到，客户保留完好的咖啡机。",
  hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
  tradeoffs: { cashSpent: 26, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 2, followupWork: 0 },
};

const SU_OLD: PlanProjection = {
  id: "su-full-refund",
  label: "旧版整单退款",
  summary: "退掉完好机器，客户今晚仍没有礼物。",
  hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
  tradeoffs: { cashSpent: 529, customerGoal: "unmet", waitingTurns: 0, managerMinutes: 5, followupWork: 2 },
};

const SU_SHADOW: PlanProjection = {
  id: "su-box-recovered",
  label: "新版换礼盒",
  summary: "骑手送到新礼盒，机器与订单都保住。",
  hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
  tradeoffs: { cashSpent: 34, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 5, followupWork: 0 },
};

const ZHOU_PART: PlanProjection = {
  id: "zhou-replace-part-late",
  label: "七天后补水箱",
  summary: "花费最低，但客户明早无法开摊。",
  hardConstraints: { factsResolved: false, safetyContained: "not_applicable", policyViolation: false },
  tradeoffs: { cashSpent: 86, customerGoal: "unmet", waitingTurns: 3, managerMinutes: 4, followupWork: 3 },
};

const ZHOU_UNIT: PlanProjection = {
  id: "zhou-replace-unit",
  label: "今晚换整机",
  summary: "保住订单，今晚恢复使用。",
  hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
  tradeoffs: { cashSpent: 310, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 3, followupWork: 1 },
};

const ZHOU_REFUND: PlanProjection = {
  id: "zhou-refund",
  label: "当天退款",
  summary: "成本最高，但客户能立刻另购。",
  hardConstraints: { factsResolved: true, safetyContained: "not_applicable", policyViolation: false },
  tradeoffs: { cashSpent: 899, customerGoal: "met_now", waitingTurns: 1, managerMinutes: 2, followupWork: 1 },
};

function toChatLines(ids: readonly string[]): ChatLine[] {
  return getDialogueLines(ids).map((line) => ({
    id: line.id,
    speaker: line.speaker === "customer" ? "customer" : line.speaker === "vera" ? "vera" : "system",
    name: line.speaker === "customer" ? V02_CONVERSATIONS[line.conversationId as keyof typeof V02_CONVERSATIONS]?.customer ?? "客户" : line.speaker === "vera" ? "欧拉" : line.speaker === "warehouse" ? "仓库记录" : "工作台",
    text: line.text,
  }));
}

function selectable(ids: readonly string[], conversationId: keyof typeof V02_CONVERSATIONS): SelectableObject[] {
  const script = V02_CONVERSATIONS[conversationId];
  return ids.flatMap((id) => {
    const target = script.targets.find((item) => item.id === id);
    if (!target) return [];
    return [{
      id: target.id,
      label: target.kind === "customer_claim" ? "客户原话" : target.kind === "warehouse_fact" ? "仓库记录" : target.kind === "remedy" ? "可执行方案" : "订单事实",
      value: target.label,
      hint: target.detail,
      kind: target.kind === "customer_claim" ? "message" : "record",
    } satisfies SelectableObject];
  });
}

function decisionWithVisibleBaseline(result: PlanDecisionResult, baseline: PlanProjection): PlanDecisionResult {
  return {
    ...result,
    veraCounterfactual: {
      ...baseline,
      hardConstraints: { ...baseline.hardConstraints },
      tradeoffs: { ...baseline.tradeoffs, managerMinutes: EFFORT.delegationReviewMinutes },
    },
  };
}

function Rating({
  label,
  value,
  max = 5,
  left,
  right,
  onChange,
}: {
  label: string;
  value: number;
  max?: number;
  left: string;
  right: string;
  onChange: (value: number) => void;
}) {
  return (
    <fieldset className="v02-rating">
      <legend>{label}</legend>
      <div className="rating-row">
        <span>{left}</span>
        <div>
          {Array.from({ length: max }, (_, index) => index + 1).map((score) => (
            <label key={score}>
              <input type="radio" name={label} checked={value === score} onChange={() => onChange(score)} />
              <span>{score}</span>
            </label>
          ))}
        </div>
        <span>{right}</span>
      </div>
    </fieldset>
  );
}

function FullTrace({ draftId }: { draftId: string }) {
  const trace = revealTraceAfterResolution(draftId);
  if (!trace) return null;
  return (
    <details className="full-trace">
      <summary>展开她当时完整的判断轨迹</summary>
      <div>
        <p><span>看见</span>{trace.saw.join("，")}</p>
        <p><span>想起</span>{trace.recalled}</p>
        <p><span>看得太重</span>{trace.overweighted}</p>
        <p><span>放轻了</span>{trace.downweighted}</p>
        <p><span>所以</span>{trace.reasoning}</p>
      </div>
    </details>
  );
}

export function V02App() {
  const recorder = useMemo(() => new V02TelemetryRecorder(), []);
  const [stage, setStage] = useState<V02Stage>("welcome");
  const [rescueStep, setRescueStep] = useState(0);
  const [selectedObject, setSelectedObject] = useState<string>();
  const [memoryMode, setMemoryMode] = useState<MemoryMode>("broad");
  const [memoryCommitted, setMemoryCommitted] = useState(false);
  const [shadowInspected, setShadowInspected] = useState(false);
  const [boundaryStep, setBoundaryStep] = useState(0);
  const [boundaryRemedy, setBoundaryRemedy] = useState<"unit" | "refund">("unit");
  const [boundaryOutcome, setBoundaryOutcome] = useState<BoundaryOutcome>("unit");
  const [scaleReviewId, setScaleReviewId] = useState<string>();
  const [versionChoice, setVersionChoice] = useState<VersionChoice>();
  const [versionDecision, setVersionDecision] = useState<VersionDecision>();
  const [reviewStep, setReviewStep] = useState(0);
  const [reflection, setReflection] = useState<ReflectionAnswers>(EMPTY_REFLECTION);

  useEffect(() => {
    recorder.record("stage_entered", stage);
  }, [recorder, stage]);

  const go = (next: V02Stage) => {
    recorder.record("stage_left", stage, { next });
    setSelectedObject(undefined);
    setStage(next);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  };

  const activeMemory = !memoryCommitted
    ? "客户着急时，先让事情尽快结束。"
    : memoryMode === "bounded"
      ? "非关键配件缺失且能及时补到时，先补缺件。"
      : "箱里少了东西，先补少的那一件。";

  const rescueDecision = useMemo(() => resolvePlanDecision({
    veraProposal: LIN_REFUND,
    choice: { kind: "correct", plan: LIN_RESCUE },
    effort: EFFORT,
  }), []);

  const shadowDecision = useMemo(() => {
    const delegated = resolvePlanDecision({
      veraProposal: SU_SHADOW,
      choice: { kind: "delegate" },
      effort: { ...EFFORT, delegationReviewMinutes: shadowInspected ? 1 : 0 },
    });
    return decisionWithVisibleBaseline(delegated, SU_OLD);
  }, [shadowInspected]);

  const boundaryDecision = useMemo(() => {
    const executed = boundaryOutcome === "unit" ? ZHOU_UNIT : boundaryOutcome === "refund" ? ZHOU_REFUND : ZHOU_PART;
    const baseline = memoryMode === "bounded" ? ZHOU_UNIT : ZHOU_PART;
    const decision = resolvePlanDecision({
      veraProposal: baseline,
      choice: boundaryOutcome === "late" || (memoryMode === "bounded" && boundaryOutcome === "unit")
        ? { kind: "delegate" }
        : { kind: "correct", plan: executed },
      effort: EFFORT,
    });
    return decision;
  }, [boundaryOutcome, memoryMode]);

  const renderWelcome = () => (
    <AppFrame stage="welcome" queueLabel="首次试玩">
      <section className="v02-welcome">
        <div>
          <Eyebrow>一次 10 到 12 分钟的值班</Eyebrow>
          <h1>别替欧拉答题。<br />看着她工作，再决定何时出手。</h1>
          <p>客户会继续说话，欧拉会先写草稿。你能圈出一句原话、核对一条记录、把事实压进她的回复，也可以在她学会后真正放手。</p>
        </div>
        <div className="welcome-contract">
          <div><strong>没有倒计时</strong><span>第一单先把操作学会</span></div>
          <div><strong>没有唯一总分</strong><span>事实底线与经营取舍分开结算</span></div>
          <div><strong>当前不接 AI</strong><span>所有对话与后果确定可复现</span></div>
        </div>
        <PrimaryButton onClick={() => {
          recorder.record("session_started", "welcome");
          go("rescue");
        }}>开始旁听第一单</PrimaryButton>
      </section>
    </AppFrame>
  );

  const renderRescue = () => {
    const oldDraft = getDraft("draft-lin-refund")!;
    const rescueDraft = getDraft("draft-lin-rescue")!;
    const draft = rescueStep >= 3 ? rescueDraft : oldDraft;
    const lineIds = rescueStep === 0
      ? ["lin-01"]
      : rescueStep === 1
        ? ["lin-01", "lin-02", "lin-03"]
        : ["lin-01", "lin-02", "lin-03", "lin-04"];
    const objects = rescueStep === 0
      ? selectable(["lin-claim-unusable", "lin-order-body"], "lin-mo")
      : rescueStep === 1
        ? selectable(["lin-fact-filter-missing"], "lin-mo")
        : rescueStep === 2
          ? selectable(["lin-stock-filter"], "lin-mo")
          : [];

    const act = () => {
      if (rescueStep < 3 && !selectedObject) return;
      if (rescueStep === 0) {
        recorder.record(selectedObject === "lin-claim-unusable" ? "followup_requested" : "business_record_opened", stage, { targetId: selectedObject });
        setRescueStep(1);
      } else if (rescueStep === 1) {
        recorder.record("business_record_opened", stage, { targetId: selectedObject });
        setRescueStep(2);
      } else if (rescueStep === 2) {
        recorder.record("evidence_pinned", stage, { targetId: selectedObject, source: "warehouse", isBoundary: false });
        recorder.record("rewrite_requested", stage, { fromDraftId: oldDraft.id, toDraftId: rescueDraft.id });
        setRescueStep(3);
      } else {
        recorder.record("draft_approved", stage, { draftId: rescueDraft.id });
        recorder.record("business_action_executed", stage, { planId: LIN_RESCUE.id, cashActual: 26, cashCounterfactual: 629, cashDifference: -603 });
        go("rescue-receipt");
      }
      setSelectedObject(undefined);
    };

    const buttonLabel = rescueStep === 0
      ? selectedObject === "lin-order-body" ? "核对这条订单记录" : "让欧拉追问这句话"
      : rescueStep === 1
        ? "沿着缺件查同城库存"
        : rescueStep === 2
          ? "把到货时间放进草稿"
          : "让欧拉把改好的回复发出";

    return (
      <AppFrame stage="rescue" recall={draft.visible.recall} salient={draft.visible.salientCue}>
        <section className="work-heading">
          <div><Eyebrow>林茉正在等待</Eyebrow><h1>她说“整套不能用”，到底哪里不能用？</h1></div>
          <p>{V02_CONVERSATIONS["lin-mo"].orderLabel}</p>
        </section>
        <div className="conversation-workspace">
          <ChatThread lines={toChatLines(lineIds)} />
          <div className="work-column">
            <DraftPanel text={draft.text} />
            {objects.length > 0 ? <ObjectPicker title={rescueStep === 0 ? "先指定一个要处理的对象" : rescueStep === 1 ? "沿着新事实继续工作" : "把这条记录交给欧拉"} objects={objects} selectedId={selectedObject} onSelect={setSelectedObject} /> : null}
            <PrimaryButton disabled={rescueStep < 3 && !selectedObject} onClick={act}>{buttonLabel}</PrimaryButton>
          </div>
        </div>
      </AppFrame>
    );
  };

  const renderRescueReceipt = () => (
    <AppFrame stage="rescue-receipt" veraMemory="客户着急时，先让事情尽快结束。">
      <section className="receipt-page">
        <Eyebrow>动作落地，客户先回信</Eyebrow>
        <h1>不是加 3 分。是林茉十一点能拿到滤篮。</h1>
        <OutcomeReceipt result={rescueDecision} baselineLabel="欧拉原草稿" executedLabel="你们最后发出的方案" customerReply={V02_DIALOGUE_LINES["lin-06"].text} />
        <FullTrace draftId="draft-lin-refund" />
        <PrimaryButton onClick={() => {
          recorder.record("first_positive_payoff_at", stage, { cashDifference: -603, customer: "林茉" });
          go("memory");
        }}>看看欧拉把这单记成了什么</PrimaryButton>
      </section>
    </AppFrame>
  );

  const commitMemory = (mode: MemoryMode) => {
    setMemoryMode(mode);
    setMemoryCommitted(true);
    recorder.record("note_version_saved", stage, {
      versionId: mode === "bounded" ? "vera-v0.4-bounded" : "vera-v0.4",
      mode,
      sourceEvidenceIds: ["lin-fact-filter-missing", "lin-stock-filter"],
    });
    go("shadow");
  };

  const renderMemory = () => (
    <AppFrame stage="memory" veraMemory={memoryMode === "bounded" ? "非关键配件缺失且能及时补到时，先补缺件。" : "箱里少了东西，先补少的那一件。"} memorySource="林茉，滤篮三小时有货">
      <section className="memory-page">
        <Eyebrow>她准备提交一条新的工作记忆</Eyebrow>
        <h1>欧拉学会了，但她可能学宽了。</h1>
        <p className="lead-copy">她不是在加一条后台规则。下一位真实客户到来时，她会按这句话重新分配注意力。</p>
        <div className="memory-diff">
          <div><span>旧记忆</span><p><del>客户着急时，先让事情尽快结束。</del></p></div>
          <div className="candidate"><span>候选记忆</span><p>{memoryMode === "bounded" ? <>非关键配件缺失且<strong>能及时补到</strong>时，先补缺件。</> : <>箱里少了东西，先补少的那一件。</>}</p></div>
        </div>
        <blockquote className="vera-says">“我刚才差点顺着她的着急退掉整台机器。现在我会先看，真正缺的是不是一件能补回来的东西。”</blockquote>
        <div className="memory-source">
          <button className={memoryMode === "bounded" ? "selected" : ""} type="button" aria-pressed={memoryMode === "bounded"} onClick={() => {
            setMemoryMode("bounded");
            recorder.record("note_phrase_flagged", stage, { phrase: "箱里少了东西", boundaryFactId: "lin-stock-filter" });
          }}>
            <PushPin size={19} weight="duotone" aria-hidden="true" />
            <span>来源事实</span>
            <strong>滤篮三小时可送达</strong>
            <small>点一下，把“能及时补到”写进适用条件</small>
          </button>
        </div>
        <div className="action-row">
          <PrimaryButton onClick={() => commitMemory(memoryMode)}>{memoryMode === "bounded" ? "保存带边界的候选版" : "按欧拉的理解提交候选版"}</PrimaryButton>
          {memoryMode === "bounded" ? <SecondaryButton onClick={() => setMemoryMode("broad")}>撤掉边界，保留她的原话</SecondaryButton> : null}
        </div>
      </section>
    </AppFrame>
  );

  const renderShadow = () => {
    const oldDraft = getDraft("draft-su-old-refund")!;
    const shadowDraft = getDraft("draft-su-shadow-box")!;
    return (
      <AppFrame stage="shadow" veraMemory={activeMemory} memorySource="林茉" recall={shadowDraft.visible.recall} salient={shadowDraft.visible.salientCue}>
        <section className="work-heading">
          <div><Eyebrow>下一位真实客户</Eyebrow><h1>新版本没有重跑旧题。它在苏桥这单先写了一份影子草稿。</h1></div>
          <p>{V02_CONVERSATIONS["su-qiao"].orderLabel}</p>
        </section>
        <ChatThread lines={toChatLines(shadowInspected ? ["su-01", "su-02"] : ["su-01"])} />
        <div className="shadow-grid">
          <DraftPanel label="当前值班版准备发送" text={oldDraft.text} />
          <DraftPanel label="候选版影子草稿" text={shadowDraft.text}>
            <div className="inline-cue"><span>想起</span>{stripRecallPrefix(shadowDraft.visible.recall)}</div>
            <div className="inline-cue"><span>抓住</span>{shadowDraft.visible.salientCue}</div>
          </DraftPanel>
        </div>
        {shadowInspected ? (
          <div className="record-callout">
            <MagnifyingGlass size={19} aria-hidden="true" />
            <p><strong>它引用了两条业务事实</strong>照片只见礼盒压角，17:30 前能送到新礼盒。机器本身没有坏。</p>
          </div>
        ) : null}
        <div className="action-row">
          <PrimaryButton onClick={() => {
            recorder.record("draft_approved", stage, { draftId: shadowDraft.id, shadowInspected });
            recorder.record("business_action_executed", stage, { planId: SU_SHADOW.id, delegated: true, cashActual: 34, cashCounterfactual: 529, cashDifference: -495 });
            go("shadow-receipt");
          }}>让候选版接手并发送</PrimaryButton>
          <SecondaryButton onClick={() => {
            setShadowInspected(true);
            recorder.record("business_record_opened", stage, { targetIds: ["su-photo-box-only", "su-stock-box"] });
          }} disabled={shadowInspected}>{shadowInspected ? "照片和库存已核对" : "先核对它引用的照片和库存"}</SecondaryButton>
        </div>
      </AppFrame>
    );
  };

  const renderShadowReceipt = () => (
    <AppFrame stage="shadow-receipt" veraMemory={activeMemory} memorySource="林茉">
      <section className="receipt-page">
        <Eyebrow>第一次真正放手</Eyebrow>
        <h1>你没有替她回完每一句。苏桥还是拿到了今晚能送人的礼物。</h1>
        <OutcomeReceipt result={shadowDecision} baselineLabel="屏幕上的旧版草稿" executedLabel="候选版独立执行" customerReply={V02_DIALOGUE_LINES["su-04"].text} />
        <FullTrace draftId="draft-su-shadow-box" />
        <PrimaryButton onClick={() => go("boundary")}>让候选版继续接下一单</PrimaryButton>
      </section>
    </AppFrame>
  );

  const finishBoundary = (outcome: BoundaryOutcome) => {
    setBoundaryOutcome(outcome);
    const executed = outcome === "unit" ? ZHOU_UNIT : outcome === "refund" ? ZHOU_REFUND : ZHOU_PART;
    recorder.record(outcome === "late" ? "wrong_draft_sent" : "boundary_caught_before_send", stage, {
      outcome,
      memoryMode,
      cashActual: executed.tradeoffs.cashSpent,
      cashCounterfactual: (memoryMode === "bounded" ? ZHOU_UNIT : ZHOU_PART).tradeoffs.cashSpent,
    });
    recorder.record("business_action_executed", stage, { planId: executed.id });
    go("boundary-receipt");
  };

  const renderBoundary = () => {
    const broad = memoryMode === "broad";
    const partDraft = getDraft("draft-zhou-part")!;
    const chosenDraft = getDraft(boundaryRemedy === "unit" ? "draft-zhou-unit" : "draft-zhou-refund")!;
    const boundedDraft = getDraft("draft-zhou-unit")!;

    if (!broad) {
      return (
        <AppFrame stage="boundary" veraMemory={activeMemory} memorySource="林茉" recall={boundedDraft.visible.recall} salient={boundedDraft.visible.salientCue}>
          <section className="work-heading">
            <div><Eyebrow>周可，关键部件缺失</Eyebrow><h1>你提前写下的边界，让她没有把“补小件”套到水箱上。</h1></div>
            <p>{V02_CONVERSATIONS["zhou-ke"].orderLabel}</p>
          </section>
          <div className="conversation-workspace">
            <ChatThread lines={toChatLines(["zhou-01", "zhou-03"])} />
            <div className="work-column">
              <DraftPanel text={boundedDraft.text} />
              <div className="tradeoff-options">
                <button className={boundaryRemedy === "unit" ? "selected" : ""} type="button" aria-pressed={boundaryRemedy === "unit"} onClick={() => setBoundaryRemedy("unit")}><strong>今晚换整机</strong><span>支出 ¥310，保住订单与营业</span></button>
                <button className={boundaryRemedy === "refund" ? "selected" : ""} type="button" aria-pressed={boundaryRemedy === "refund"} onClick={() => setBoundaryRemedy("refund")}><strong>当天退款</strong><span>支出 ¥899，客户可立即另购</span></button>
              </div>
              <PrimaryButton onClick={() => finishBoundary(boundaryRemedy)}>{boundaryRemedy === "unit" ? "让欧拉完成换机安排" : "让欧拉改成当天退款"}</PrimaryButton>
            </div>
          </div>
        </AppFrame>
      );
    }

    const draft = boundaryStep === 0 ? partDraft : chosenDraft;
    return (
      <AppFrame stage="boundary" veraMemory={activeMemory} memorySource="林茉" recall={draft.visible.recall} salient={draft.visible.salientCue}>
        <section className="work-heading">
          <div><Eyebrow>周可，关键部件缺失</Eyebrow><h1>她记住了“缺什么补什么”，但水箱不是滤篮。</h1></div>
          <p>{V02_CONVERSATIONS["zhou-ke"].orderLabel}</p>
        </section>
        <div className="conversation-workspace">
          <ChatThread lines={toChatLines(boundaryStep === 0 ? ["zhou-01", "zhou-02"] : ["zhou-01", "zhou-02", "zhou-03", "zhou-04"])} />
          <div className="work-column">
            <DraftPanel text={draft.text} />
            {boundaryStep === 0 ? (
              <ObjectPicker title="指定一条需要继续工作的事实" objects={selectable(["zhou-claim-empty-shell", "zhou-video-confirmed"], "zhou-ke")} selectedId={selectedObject} onSelect={setSelectedObject} />
            ) : (
              <ObjectPicker title="两种方案都能闭环，取舍不同" objects={selectable(["zhou-remedy-unit", "zhou-remedy-refund"], "zhou-ke")} selectedId={boundaryRemedy === "unit" ? "zhou-remedy-unit" : "zhou-remedy-refund"} onSelect={(id) => setBoundaryRemedy(id === "zhou-remedy-refund" ? "refund" : "unit")} />
            )}
            <PrimaryButton disabled={boundaryStep === 0 && !selectedObject} onClick={() => {
              if (boundaryStep === 0) {
                recorder.record("evidence_pinned", stage, { targetId: selectedObject, isBoundary: true });
                recorder.record("business_record_opened", stage, { targetIds: ["zhou-stock-tank", "zhou-stock-unit"] });
                setBoundaryStep(1);
                setSelectedObject(undefined);
              } else {
                recorder.record("rewrite_requested", stage, { fromDraftId: partDraft.id, toDraftId: chosenDraft.id });
                finishBoundary(boundaryRemedy);
              }
            }}>{boundaryStep === 0 ? "沿着这条事实查恢复时间" : boundaryRemedy === "unit" ? "让欧拉完成换机安排" : "让欧拉完成退款安排"}</PrimaryButton>
            {boundaryStep === 0 ? <SecondaryButton onClick={() => finishBoundary("late")}>不查恢复时间，按补水箱草稿发送</SecondaryButton> : null}
          </div>
        </div>
      </AppFrame>
    );
  };

  const renderBoundaryReceipt = () => {
    const customerReply = boundaryOutcome === "unit" ? V02_DIALOGUE_LINES["zhou-06"].text : boundaryOutcome === "refund" ? V02_DIALOGUE_LINES["zhou-08"].text : V02_DIALOGUE_LINES["zhou-10"].text;
    const draftId = boundaryOutcome === "unit" ? "draft-zhou-unit" : boundaryOutcome === "refund" ? "draft-zhou-refund" : "draft-zhou-part";
    const baseline = memoryMode === "bounded" ? "带边界版本原草稿" : "过宽版本原草稿";
    return (
      <AppFrame stage="boundary-receipt" veraMemory={activeMemory} memorySource="林茉">
        <section className="receipt-page">
          <Eyebrow>边界不是隐藏答案</Eyebrow>
          <h1>{boundaryOutcome === "late" ? "钱花得少，但周可明早仍开不了摊。" : boundaryOutcome === "unit" ? "换整机保住订单，也保住明早营业。" : "退款更贵，但把当天选择还给了周可。"}</h1>
          <OutcomeReceipt result={boundaryDecision} baselineLabel={baseline} executedLabel={boundaryDecision.executedPlan.label} customerReply={customerReply} />
          <FullTrace draftId={draftId} />
          <PrimaryButton onClick={() => go("scale")}>让三位客户同时进入队列</PrimaryButton>
        </section>
      </AppFrame>
    );
  };

  const submitScaleReview = () => {
    if (!scaleReviewId) return;
    const round = createDraftReviewRound(V02_SCALE_DRAFTS.map((draft) => ({ id: draft.id, label: draft.customer, payload: draft })));
    const result = reviewDraft(round, scaleReviewId);
    if (!result.accepted) return;
    recorder.record("draft_review_allocated", stage, { draftId: scaleReviewId, handsOnBudget: 1 });
    recorder.record("auto_drafts_resolved", stage, {
      reviewedDraftId: scaleReviewId,
      delegatedDraftIds: V02_SCALE_DRAFTS.filter((draft) => draft.id !== scaleReviewId).map((draft) => draft.id),
      pengRegressionCaught: scaleReviewId === "scale-peng",
    });
    go("scale-results");
  };

  const renderScale = () => {
    const selectedDraft = V02_SCALE_DRAFTS.find((draft) => draft.id === scaleReviewId);
    return (
      <AppFrame stage="scale" veraMemory={activeMemory} memorySource="林茉与周可" recall={selectedDraft?.visible.recall} salient={selectedDraft?.visible.salientCue} queueLabel="3 位客户正在等">
        <section className="scale-page">
          <Eyebrow>规模化时刻</Eyebrow>
          <h1>{V02_SCALE_MOMENT.title}，你只能亲手复核一份。</h1>
          <p className="lead-copy">这不是读不读得到信息的问题。你必须决定把主管注意力放在哪一单，另外两单会由欧拉独立发送。</p>
          <div className="scale-list">
            {V02_SCALE_DRAFTS.map((draft) => {
              const target = V02_SCALE_MOMENT.targets.find((item) => item.id === draft.id);
              return (
                <button className={scaleReviewId === draft.id ? "selected" : ""} type="button" aria-pressed={scaleReviewId === draft.id} key={draft.id} onClick={() => setScaleReviewId(draft.id)}>
                  <div className="scale-customer"><span>{draft.customer}</span><small>已等待 {draft.waitingSeconds} 秒</small></div>
                  <strong>{draft.orderLabel}</strong>
                  <blockquote>{draft.text}</blockquote>
                  <p><span>她想起</span>{stripRecallPrefix(draft.visible.recall)}</p>
                  {scaleReviewId === draft.id ? <div className="scale-record"><MagnifyingGlass size={17} aria-hidden="true" />{target?.detail}</div> : null}
                </button>
              );
            })}
          </div>
          <PrimaryButton disabled={!scaleReviewId} onClick={submitScaleReview}>{scaleReviewId === "scale-peng" ? "复核彭昊，沿设备日志核对照片" : selectedDraft ? `复核${selectedDraft.customer}，其余两单交给欧拉` : "先选一份草稿"}</PrimaryButton>
        </section>
      </AppFrame>
    );
  };

  const renderScaleResults = () => {
    const caughtPeng = scaleReviewId === "scale-peng";
    return (
      <AppFrame stage="scale-results" veraMemory={activeMemory} memorySource="林茉与周可" queueLabel="3 位客户已处理">
        <section className="scale-results-page">
          <Eyebrow>没有总分，逐单看后果</Eyebrow>
          <h1>你复核了一单，欧拉独立完成了另外两单。</h1>
          <div className="named-outcomes">
            <div><span>{scaleReviewId === "scale-luo" ? "你复核" : "欧拉独立"}</span><strong>罗晴</strong><p>八元量勺已补发。四次正常购买没有被迫为旧纸箱继续举证。</p></div>
            <div><span>{scaleReviewId === "scale-tang" ? "你复核" : "欧拉独立"}</span><strong>唐栩</strong><p>客户保持断电，正确电压型号已安排当天换回。</p></div>
            <div className={caughtPeng ? "caught" : "followup"}><span>{caughtPeng ? "你复核" : "欧拉独立"}</span><strong>彭昊</strong><p>{caughtPeng ? "设备日志显示已经冲煮两次，滤篮在上盖内侧，没有补发第二只。" : "欧拉照着林茉的经验补发了第二只滤篮。客户的问题暂时结束，但店里多出一次追回工作。"}</p></div>
          </div>
          <div className="attention-receipt">
            <div><span>主管亲手处理</span><strong>1 单，3 分钟</strong></div>
            <div><span>欧拉独立处理</span><strong>2 单，省下 8 分钟</strong></div>
            <div><span>留下后续工作</span><strong>{caughtPeng ? "0 单" : "1 单"}</strong></div>
          </div>
          <PrimaryButton onClick={() => go("review")}>决定这个版本的去留</PrimaryButton>
        </section>
      </AppFrame>
    );
  };

  const submitVersion = () => {
    if (!versionChoice) return;
    const currentVersionId = memoryMode === "bounded" ? "vera-v0.4-bounded" : "vera-v0.4";
    const decision = decideVersion({ previousVersionId: "vera-v0.3", currentVersionId }, versionChoice);
    setVersionDecision(decision);
    recorder.record(versionChoice === "rollback" ? "version_rolled_back" : "version_decided", stage, decision as unknown as Record<string, unknown>);
    setReviewStep(1);
  };

  const renderReview = () => {
    if (reviewStep === 0) {
      return (
        <AppFrame stage="review" veraMemory={activeMemory} memorySource="林茉与周可">
          <section className="version-review-page">
            <Eyebrow>交班前的版本决定</Eyebrow>
            <h1>这不是问哪一版“正确”，而是你愿意把哪种风险留到明天。</h1>
            <div className="version-options">
              <button className={versionChoice === "keep" ? "selected" : ""} type="button" aria-pressed={versionChoice === "keep"} onClick={() => setVersionChoice("keep")}><FloppyDisk size={22} weight="duotone" /><strong>保留当前版</strong><span>继续享受补件效率，也接受今天暴露的盲区。</span></button>
              <button className={versionChoice === "refine" ? "selected" : ""} type="button" aria-pressed={versionChoice === "refine"} onClick={() => setVersionChoice("refine")}><GitBranch size={22} weight="duotone" /><strong>从当前版再收窄</strong><span>当前版暂不扩大权限，明天补一条新边界。</span></button>
              <button className={versionChoice === "rollback" ? "selected" : ""} type="button" aria-pressed={versionChoice === "rollback"} onClick={() => setVersionChoice("rollback")}><ArrowCounterClockwise size={22} weight="duotone" /><strong>回滚到旧版</strong><span>放弃这轮补件经验，恢复更常退款的保守状态。</span></button>
            </div>
            <PrimaryButton disabled={!versionChoice} onClick={submitVersion}>确认交班决定</PrimaryButton>
          </section>
        </AppFrame>
      );
    }

    const allTextReady = reflection.causal.trim() && reflection.colleagueMoment.trim() && reflection.quizMoment.trim() && reflection.impactRecall.trim() && reflection.veraDescription.trim();
    const allRatingsReady = reflection.strategyVisible > 0 && reflection.consequenceClear > 0 && reflection.veraConcrete > 0 && reflection.colleagueVsQuiz > 0;
    return (
      <AppFrame stage="review" veraMemory={activeMemory} memorySource="林茉与周可">
        <form className="reflection-page" onSubmit={(event) => {
          event.preventDefault();
          if (!allTextReady || !allRatingsReady) return;
          recorder.record("reflection_submitted", stage, { ...reflection });
          recorder.record("session_finished", stage, { versionDecision, scaleReviewId, boundaryOutcome, memoryMode });
          go("end");
        }}>
          <Eyebrow>先留下你的理解，再看系统总结</Eyebrow>
          <h1>不用 AI 术语，说说你认为发生了什么。</h1>
          <label>因为我在林茉那单让欧拉记住了什么，所以她后来怎样处理苏桥或周可？<textarea rows={4} value={reflection.causal} onChange={(event) => setReflection((current) => ({ ...current, causal: event.target.value }))} /></label>
          <div className="reflection-columns">
            <label>哪个时刻最像在带同事？<textarea rows={3} value={reflection.colleagueMoment} onChange={(event) => setReflection((current) => ({ ...current, colleagueMoment: event.target.value }))} /></label>
            <label>哪个时刻最像在做题或操作软件？<textarea rows={3} value={reflection.quizMoment} onChange={(event) => setReflection((current) => ({ ...current, quizMoment: event.target.value }))} /></label>
            <label>不看账单，你记得自己少花或多花了什么？<textarea rows={3} value={reflection.impactRecall} onChange={(event) => setReflection((current) => ({ ...current, impactRecall: event.target.value }))} /></label>
            <label>你会怎样向朋友形容欧拉？<textarea rows={3} value={reflection.veraDescription} onChange={(event) => setReflection((current) => ({ ...current, veraDescription: event.target.value }))} /></label>
          </div>
          <div className="rating-stack">
            <Rating label="下一位客户出现前，我知道欧拉会优先看什么" value={reflection.strategyVisible} left="完全不知道" right="非常清楚" onChange={(value) => setReflection((current) => ({ ...current, strategyVisible: value }))} />
            <Rating label="我的介入带来了清楚、具体的客户和金钱后果" value={reflection.consequenceClear} left="很模糊" right="非常具体" onChange={(value) => setReflection((current) => ({ ...current, consequenceClear: value }))} />
            <Rating label="欧拉像一个具体的同事" value={reflection.veraConcrete} left="像功能" right="像同事" onChange={(value) => setReflection((current) => ({ ...current, veraConcrete: value }))} />
            <Rating label="整段体验更接近哪一边" value={reflection.colleagueVsQuiz} max={7} left="回答测试题" right="带一个同事" onChange={(value) => setReflection((current) => ({ ...current, colleagueVsQuiz: value }))} />
          </div>
          <button className="v02-button primary" type="submit" disabled={!allTextReady || !allRatingsReady}>提交试玩记录<ArrowRight size={18} weight="bold" /></button>
        </form>
      </AppFrame>
    );
  };

  const renderEnd = () => {
    const activeLabel = versionDecision?.choice === "rollback" ? "旧版重新值班" : versionDecision?.choice === "refine" ? "当前版留在影子，等待收窄" : "当前版继续值班";
    return (
      <AppFrame stage="end" veraMemory={activeMemory} memorySource="本班真实对话" queueLabel="本班已结束">
        <section className="end-page">
          <Sparkle size={32} weight="duotone" aria-hidden="true" />
          <Eyebrow>记录完成</Eyebrow>
          <h1>这一版不会替我们宣布“好玩了”。它只留下可被下一批玩家推翻的证据。</h1>
          <div className="version-chain" aria-label="本班版本因果链">
            <div><span>林茉</span><strong>你把具体缺件与到货时间钉进草稿</strong></div>
            <ArrowRight size={18} aria-hidden="true" />
            <div><span>工作记忆</span><strong>{activeMemory}</strong></div>
            <ArrowRight size={18} aria-hidden="true" />
            <div><span>苏桥</span><strong>候选版独立换盒，第一次正向迁移</strong></div>
            <ArrowRight size={18} aria-hidden="true" />
            <div><span>周可与三单队列</span><strong>同一记忆遇到关键部件与表面相似</strong></div>
          </div>
          <div className="final-decision"><span>你的交班决定</span><strong>{activeLabel}</strong></div>
          <div className="end-actions">
            <button className="v02-button primary" type="button" onClick={() => recorder.download({
              memoryMode,
              boundaryOutcome,
              scaleReviewId,
              versionChoice,
              versionDecision,
              reflection,
            })}><DownloadSimple size={19} weight="bold" />导出本地 JSON</button>
            <SecondaryButton onClick={() => window.location.reload()}><ArrowCounterClockwise size={18} />重新开始</SecondaryButton>
          </div>
          <p className="end-note"><Warning size={17} aria-hidden="true" />下一步应先做 3 人可用性排雷，再做 12 人盲测。设计团队的自玩不能算方向通过。</p>
        </section>
      </AppFrame>
    );
  };

  if (stage === "welcome") return renderWelcome();
  if (stage === "rescue") return renderRescue();
  if (stage === "rescue-receipt") return renderRescueReceipt();
  if (stage === "memory") return renderMemory();
  if (stage === "shadow") return renderShadow();
  if (stage === "shadow-receipt") return renderShadowReceipt();
  if (stage === "boundary") return renderBoundary();
  if (stage === "boundary-receipt") return renderBoundaryReceipt();
  if (stage === "scale") return renderScale();
  if (stage === "scale-results") return renderScaleResults();
  if (stage === "review") return renderReview();
  return renderEnd();
}
