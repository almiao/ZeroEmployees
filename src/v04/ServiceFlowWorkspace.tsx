import {
  ArrowRight,
  Check,
  FastForward,
  Notebook,
  Robot,
  SkipForward,
  UserFocus,
} from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { CaseEvidenceWorkbench, evidenceRecordsFor } from "./CaseEvidenceWorkbench";
import { CustomerServiceChat } from "./CustomerServiceChat";
import { VerificationWorkbench } from "./VerificationWorkbench";
import {
  activeCitations,
  citationComparison,
  commitCitations,
  initialVerification,
  toggleCitation,
  type VerificationState,
} from "./verification";
import { verificationSpecFor } from "./verificationContent";
import { PrimaryButton, SecondaryButton } from "./components";
import { reviewExperienceOptionFor } from "./game";
import { metricsForRuns, operatingModelForRuns } from "./simulation";
import type {
  AftersalesAction,
  AftersalesCaseDefinition,
  CaseRun,
  EvidenceKind,
  NotebookVersion,
  CustomerServiceLine,
} from "./types";
import type { TakeoverAvailability } from "./game";

const ACTION_LABELS: Readonly<Record<AftersalesAction, string>> = {
  verify: "核对订单与证据",
  remote_guide: "远程指导恢复使用",
  reship_part: "补发配件",
  recall_and_reship: "召回错件并重新发货",
  onsite_service: "安排上门服务",
  repair: "安排维修",
  loaner: "安排备用设备",
  replace: "安排换新",
  return: "安排退货",
  price_protect: "进行保价或补偿",
  isolate: "先停用隔离，再安全换新",
  escalate: "交由老板确认",
};

const EVIDENCE_LABELS: Readonly<Record<string, string>> = {
  customer: "客户陈述",
  order: "订单记录",
  logistics: "物流记录",
  photo: "客户照片",
  device: "设备状态",
  account: "账号信息",
  policy: "售后政策",
};

const FLOW_INTERVAL_MS = 700;
const AUTO_ADVANCE_MS = 1_000;

function currency(value: number): string {
  return `¥${value.toLocaleString("zh-CN")}`;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function ownerHandled(run: CaseRun): boolean {
  return run.authorizationUses.some(({ mode }) => mode === "owner");
}

function attemptsForRun(run: CaseRun) {
  if (run.attempts?.length) return run.attempts;
  if (run.status === "owner_pending") return [];
  return [{
    action: run.action,
    mode: ownerHandled(run) ? "owner" as const : "autonomous" as const,
    correctionAnchor: null,
  }];
}

function wasRecovered(run: CaseRun): boolean {
  return attemptsForRun(run).length > 1;
}

function isRoutineSuccess(run: CaseRun): boolean {
  return run.status === "completed" && !ownerHandled(run) && run.satisfied &&
    !run.repeatCase && !run.majorIncident;
}

function resultLabel(run: CaseRun): string {
  if (run.status === "owner_pending") return "等待老板判断";
  if (!run.satisfied) {
    return run.majorIncident
      ? "发生重大事故，客户仍待处理"
      : "客户拒绝方案，待继续处理";
  }
  if (wasRecovered(run) && run.satisfied) {
    if (run.majorIncident) return "问题已补救，事故仍计入验收";
    if (run.repeatCase) return "问题已补救，但已产生二次售后";
    return "老板继续处理后已解决";
  }
  if (run.majorIncident) return "客户问题已解决，但发生重大事故";
  if (run.repeatCase) return "已解决，但已产生二次售后";
  return ownerHandled(run) ? "老板已接管并结案" : "欧拉已自主结案";
}

function resultTone(run: CaseRun): "healthy" | "risk" | "pending" {
  if (run.status === "owner_pending") return "pending";
  return run.satisfied && !run.majorIncident && !run.repeatCase ? "healthy" : "risk";
}

function queueStatus(
  index: number,
  activeIndex: number,
  done: boolean,
  run: CaseRun,
): string {
  if (index > activeIndex) return "排队中";
  if (index === activeIndex && !done) return "处理中";
  return resultLabel(run);
}

function operationalSteps(
  scenario: AftersalesCaseDefinition,
  run: CaseRun,
  notebook: NotebookVersion,
): readonly string[] {
  const verificationSpec = verificationSpecFor(scenario.id);
  const evidenceSteps = verificationSpec
    ? verificationSpec.artifacts
      .filter(({ revealedByFollowUpId }) => !revealedByFollowUpId)
      .map(({ kind, source }) => `读取${EVIDENCE_LABELS[kind] ?? "原始件"}：${source}`)
    : evidenceRecordsFor(scenario).map((record) =>
      `核对${EVIDENCE_LABELS[record.kind] ?? record.label}：${record.finding}`);
  const recalled = run.recalledPageId ? notebook.pagesById[run.recalledPageId] : null;
  const learnedCheckSteps = recalled?.option.requiredChecks?.map((check, index, checks) =>
    `执行小本本核对 ${index + 1}/${checks.length}：${check}`) ?? [];
  const auditStep = run.qualityAuditPassed === undefined
    ? []
    : [run.qualityAuditPassed
        ? `甲方质检通过：处理依据与手册 ${run.citedClauseIds?.join("、") || "依据"} 完整`
        : `甲方质检击穿：${run.rationale}`];
  return [
    ...evidenceSteps,
    recalled ? `匹配到经验：“${recalled.sentence}”` : "没有找到能直接套用的经验",
    ...learnedCheckSteps,
    run.status === "owner_pending"
      ? "检查后发现超出经验或权限，暂停操作并请老板判断"
      : ownerHandled(run)
        ? "老板已接管，本单改由老板回复和处置"
        : "权限与处置预算均在边界内，可以自主执行",
    ...auditStep,
  ];
}

export function ServiceFlowWorkspace({
  title,
  intro,
  runs,
  scenarios,
  notebook,
  onTakeOver,
  onRecover,
  getTakeoverAvailability,
  getRecoveryAvailability,
  onSaveExperience,
  onFinish,
}: {
  readonly title: string;
  readonly intro: string;
  readonly runs: readonly CaseRun[];
  readonly scenarios: readonly AftersalesCaseDefinition[];
  readonly notebook: NotebookVersion;
  readonly onTakeOver: (
    caseId: string,
    action: AftersalesAction,
    ownerReply?: string,
    verificationState?: VerificationState,
  ) => void;
  readonly onRecover: (
    caseId: string,
    action: AftersalesAction,
    correctionAnchor: string,
    ownerReply?: string,
    verificationState?: VerificationState,
  ) => void;
  readonly getTakeoverAvailability: (
    caseId: string,
    action: AftersalesAction,
  ) => TakeoverAvailability;
  readonly getRecoveryAvailability: (
    caseId: string,
    action: AftersalesAction,
  ) => TakeoverAvailability;
  readonly onSaveExperience: (caseId: string, requiredChecks?: readonly string[]) => void;
  readonly onFinish: () => void;
}) {
  const reduceMotion = useMemo(prefersReducedMotion, []);
  const [caseIndex, setCaseIndex] = useState(0);
  const [flowStep, setFlowStep] = useState(() => reduceMotion ? Number.MAX_SAFE_INTEGER : 0);
  const [autoRoutine, setAutoRoutine] = useState(false);
  const [reviewedEvidenceByCase, setReviewedEvidenceByCase] = useState<
    Readonly<Record<string, readonly EvidenceKind[]>>
  >({});
  const [verificationByCase, setVerificationByCase] = useState<
    Readonly<Record<string, VerificationState>>
  >({});
  const [skippedTeachingCaseIds, setSkippedTeachingCaseIds] = useState<readonly string[]>([]);
  const [selectedReviewChecksByCase, setSelectedReviewChecksByCase] = useState<
    Readonly<Record<string, readonly string[]>>
  >({});
  const [selectedCorrectionByCase, setSelectedCorrectionByCase] = useState<
    Readonly<Record<string, string>>
  >({});
  const [replyDraftByCase, setReplyDraftByCase] = useState<Readonly<Record<string, string>>>({});
  const [sentReplyByCase, setSentReplyByCase] = useState<Readonly<Record<string, string>>>({});
  const currentRun = runs[caseIndex] ?? null;
  const currentScenario = currentRun
    ? scenarios.find(({ id }) => id === currentRun.scenarioId) ?? null
    : null;
  const attempts = currentRun ? attemptsForRun(currentRun) : [];
  const routeLines: readonly CustomerServiceLine[] = currentScenario
    ? attempts.flatMap((attempt, index) => {
      const route = currentScenario.routes.find(({ action }) => action === attempt.action);
      if (!route) return [];
      const handoff: readonly CustomerServiceLine[] = attempt.mode === "owner"
        ? [{
          speaker: "system" as const,
          text: index > 0
            ? attempts[index - 1]?.mode === "owner"
              ? "客户拒绝上一方案，老板继续处理"
              : "老板指出问题并接管会话，开始重新处理"
            : "老板已接管此会话，后续处置由你完成",
        }]
        : [];
      let ownerReplyInserted = false;
      return [...handoff, ...route.outcomeTranscript.map((line) => {
        if (attempt.mode !== "owner" || line.speaker !== "vera") return line;
        if (!ownerReplyInserted && attempt.ownerReply) {
          ownerReplyInserted = true;
          return { ...line, speaker: "owner" as const, text: attempt.ownerReply };
        }
        return { ...line, speaker: "owner" as const };
      })];
    })
    : [];
  const conversationLines = currentScenario
    ? [...currentScenario.transcript, ...routeLines]
    : [];
  const evidenceStepCount = currentScenario?.evidence.length ?? 0;
  const maxFlowStep = currentScenario
    ? Math.max(0, evidenceStepCount + conversationLines.length - 1)
    : 0;
  const currentDone = flowStep >= maxFlowStep;
  const visibleLineCount = currentScenario
    ? Math.min(conversationLines.length, 1 + Math.max(0, flowStep - evidenceStepCount))
    : 0;
  const shownRuns = runs.slice(0, caseIndex + (currentDone ? 1 : 0));
  const operating = operatingModelForRuns(shownRuns);
  const metrics = metricsForRuns(shownRuns);
  const allDone = currentDone && caseIndex === runs.length - 1;
  const reviewedEvidence = currentScenario
    ? reviewedEvidenceByCase[currentScenario.id] ?? []
    : [];
  const verificationSpec = currentScenario ? verificationSpecFor(currentScenario.id) : null;
  const verification = verificationSpec && currentScenario
    ? verificationByCase[currentScenario.id] ?? initialVerification()
    : null;
  const citations = verificationSpec && verification
    ? activeCitations(verificationSpec, verification)
    : [];
  const comparison = verificationSpec && verification
    ? citationComparison(verificationSpec, verification)
    : null;
  const lastAttempt = attempts.at(-1) ?? null;
  const unresolvedCase = Boolean(currentRun && currentDone && currentRun.status === "completed" &&
    !currentRun.satisfied);
  const autonomousFailure = unresolvedCase && lastAttempt?.mode === "autonomous";
  const ownerContinuation = unresolvedCase && lastAttempt?.mode === "owner";
  const selectedCorrection = currentScenario
    ? selectedCorrectionByCase[currentScenario.id] ?? null
    : null;
  const replyDraft = currentScenario ? replyDraftByCase[currentScenario.id] ?? "" : "";
  const sentReply = currentScenario ? sentReplyByCase[currentScenario.id] ?? null : null;
  const failedAttemptLines = autonomousFailure && currentScenario && lastAttempt
    ? currentScenario.routes.find(({ action }) => action === lastAttempt.action)
      ?.outcomeTranscript.filter(({ speaker }) => speaker === "vera").map(({ text }) => text) ?? []
    : [];
  const customerRejection = ownerContinuation && currentScenario && lastAttempt
    ? currentScenario.routes.find(({ action }) => action === lastAttempt.action)
      ?.outcomeTranscript.filter(({ speaker }) => speaker === "customer").at(-1)?.text ?? null
    : null;
  const continuationAnchor = ownerContinuation ? customerRejection : selectedCorrection;
  const ownerInputNeeded = Boolean(currentDone && (
    currentRun?.status === "owner_pending" || (unresolvedCase && continuationAnchor)
  ));
  const visibleConversationLines: readonly CustomerServiceLine[] = sentReply && ownerInputNeeded
    ? [...conversationLines.slice(0, visibleLineCount), { speaker: "owner", text: sentReply }]
    : conversationLines.slice(0, visibleLineCount);
  const ownerTeachingPending = Boolean(currentRun && currentScenario && currentDone && ownerHandled(currentRun) &&
    currentRun.satisfied && (wasRecovered(currentRun) ||
      (!currentRun.repeatCase && !currentRun.majorIncident)) &&
    !notebook.usedTeachingWindows.includes(`review-${currentRun.scenarioId}`) &&
    !skippedTeachingCaseIds.includes(currentRun.scenarioId));
  const reviewOption = ownerTeachingPending && currentRun && currentScenario
    ? reviewExperienceOptionFor(currentScenario, currentRun.action)
    : null;
  const selectedReviewChecks = reviewOption
    ? selectedReviewChecksByCase[currentRun.scenarioId] ?? reviewOption.requiredChecks ?? []
    : [];

  useEffect(() => {
    if (!currentScenario || currentDone || reduceMotion) return;
    const timer = window.setTimeout(
      () => setFlowStep((step) => step + 1),
      FLOW_INTERVAL_MS,
    );
    return () => window.clearTimeout(timer);
  }, [currentDone, currentScenario, flowStep, reduceMotion]);

  useEffect(() => {
    if (!autoRoutine || !currentRun || !currentDone || allDone || ownerTeachingPending ||
      !isRoutineSuccess(currentRun)) {
      return;
    }
    const timer = window.setTimeout(() => {
      setCaseIndex((index) => index + 1);
      setFlowStep(reduceMotion ? Number.MAX_SAFE_INTEGER : 0);
    }, AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [allDone, autoRoutine, currentDone, currentRun, ownerTeachingPending, reduceMotion]);

  if (!currentRun || !currentScenario) {
    return (
      <section className="v04-service-flow" aria-labelledby="v04-service-flow-title">
        <h1 id="v04-service-flow-title">没有待处理订单</h1>
        <PrimaryButton onClick={onFinish}>进入复盘</PrimaryButton>
      </section>
    );
  }

  const steps = operationalSteps(currentScenario, currentRun, notebook);
  const visibleStepCount = Math.min(steps.length, flowStep + 1);
  const agentLabel = ownerHandled(currentRun) ? "你" : "欧拉";

  const nextCase = () => {
    if (caseIndex >= runs.length - 1) return;
    setCaseIndex((index) => index + 1);
    setFlowStep(reduceMotion ? Number.MAX_SAFE_INTEGER : 0);
  };

  return (
    <section className="v04-service-flow" aria-labelledby="v04-service-flow-title">
      <h1 id="v04-service-flow-title" className="v04-visually-hidden">{title}</h1>
      <p id="v04-service-flow-intro" className="v04-visually-hidden">{intro}</p>
      <div className="v04-service-flow-toolbar" aria-describedby="v04-service-flow-intro">
        <div className="v04-service-flow-current">
          <Robot size={18} weight="duotone" aria-hidden="true" />
          <span>欧拉在线</span>
          <strong>{currentScenario.customer}：{currentScenario.title}</strong>
          <small>{caseIndex + 1}/{runs.length}</small>
        </div>
        <button
          type="button"
          className="v04-auto-routine"
          aria-pressed={autoRoutine}
          onClick={() => setAutoRoutine((enabled) => !enabled)}
        >
          <FastForward size={17} weight="bold" aria-hidden="true" />
          {autoRoutine ? "常规单自动处理已开" : "自动处理后续常规单"}
        </button>
      </div>

      <div className="v04-service-flow-grid">
        <aside className="v04-service-queue" aria-label="售后订单队列">
          <div className="v04-service-queue-heading">
            <strong>订单</strong>
            <span>{runs.length} 笔</span>
          </div>
          <ol>
            {runs.map((run, index) => {
              const scenario = scenarios.find(({ id }) => id === run.scenarioId);
              if (!scenario) return null;
              const status = queueStatus(index, caseIndex, currentDone, run);
              return (
                <li
                  key={run.scenarioId}
                  className={index === caseIndex ? "active" : index < caseIndex ? "complete" : ""}
                  aria-current={index === caseIndex ? "step" : undefined}
                  aria-label={`${scenario.customer}，${scenario.title}，${status}`}
                >
                  <strong>{scenario.customer}</strong>
                  <small>{status}</small>
                </li>
              );
            })}
          </ol>
        </aside>

        <CustomerServiceChat
          key={currentScenario.id}
          customer={currentScenario.customer}
          subject={currentScenario.title}
          agentLabel="欧拉"
          composerLabel={ownerInputNeeded ? "你" : agentLabel}
          lines={visibleConversationLines}
          status={currentDone ? resultLabel(currentRun) : `${agentLabel}处理中`}
          ariaLabel={`${currentScenario.customer}实时售后会话`}
          footerNote={currentDone
            ? currentRun.satisfied
              ? "本单会话已解决"
              : ownerInputNeeded
                ? sentReply
                  ? "回复已进入会话；现在从右侧选择售后动作"
                  : "用自己的话回复客户。Enter 发送，Shift+Enter 换行"
                : "客户仍在等待可接受的解决方案"
            : agentLabel === "欧拉" ? "欧拉正在核对信息，回复会逐句出现" : "本单已由你接管"}
          pendingLabel={!currentDone && flowStep > evidenceStepCount ? `${agentLabel}正在输入` : undefined}
          selectedAgentLine={selectedCorrection}
          selectableAgentLines={failedAttemptLines}
          onSelectAgentLine={autonomousFailure ? (line) => {
            setSelectedCorrectionByCase((current) => ({
              ...current,
              [currentScenario.id]: line,
            }));
          } : undefined}
          composer={ownerInputNeeded && !sentReply ? {
            value: replyDraft,
            placeholder: autonomousFailure
              ? "说明这次判断哪里有问题，以及你准备怎样回应客户…"
              : "回应客户刚刚的诉求，并说明下一步…",
            maxLength: 500,
            onChange: (value) => setReplyDraftByCase((current) => ({
              ...current,
              [currentScenario.id]: value,
            })),
            onSubmit: (value) => {
              setSentReplyByCase((current) => ({
                ...current,
                [currentScenario.id]: value.trim(),
              }));
              setReplyDraftByCase((current) => ({ ...current, [currentScenario.id]: "" }));
              if (verificationSpec) {
                setVerificationByCase((current) => ({
                  ...current,
                  [currentScenario.id]: commitCitations(
                    current[currentScenario.id] ?? initialVerification(),
                  ),
                }));
              }
            },
          } : undefined}
          citationMessages={ownerInputNeeded ? verificationSpec?.statements.map(({ id, quote }) => ({
            id: `statement:${id}`,
            quote,
          })) : undefined}
          activeCitations={citations}
          citationStatus={comparison?.kind === "conflict" ? comparison.label : null}
          onToggleCitation={ownerInputNeeded && verificationSpec ? (citationId) =>
            setVerificationByCase((current) => ({
              ...current,
              [currentScenario.id]: toggleCitation(
                verificationSpec,
                current[currentScenario.id] ?? initialVerification(),
                citationId,
              ),
            })) : undefined}
          onRemoveCitation={ownerInputNeeded && verificationSpec ? (citationId) =>
            setVerificationByCase((current) => ({
              ...current,
              [currentScenario.id]: toggleCitation(
                verificationSpec,
                current[currentScenario.id] ?? initialVerification(),
                citationId,
              ),
            })) : undefined}
        />

        <aside className="v04-service-console" aria-label="公司处理后台">
          <div className="v04-service-console-heading">
            <div>
              <span>{agentLabel === "欧拉" ? "欧拉处理台" : "老板处理台"}</span>
              <strong>{currentScenario.customer}的售后单</strong>
            </div>
            <span>{currentDone ? "本单已出结果" : "正在处理"}</span>
          </div>

          {currentDone && currentRun.status === "owner_pending" ? (
            verificationSpec && verification ? (
              <VerificationWorkbench
                spec={verificationSpec}
                state={verification}
                onChange={(updater) => setVerificationByCase((current) => ({
                  ...current,
                  [currentScenario.id]: updater(
                    current[currentScenario.id] ?? initialVerification(),
                  ),
                }))}
              />
            ) : (
              <CaseEvidenceWorkbench
                scenario={currentScenario}
                reviewedKinds={reviewedEvidence}
                onReview={(kind) => setReviewedEvidenceByCase((current) => ({
                  ...current,
                  [currentScenario.id]: current[currentScenario.id]?.includes(kind)
                    ? current[currentScenario.id]
                    : [...(current[currentScenario.id] ?? []), kind],
                }))}
              />
            )
          ) : (
            <section className="v04-operation-log" aria-live="polite" aria-label="当前处理步骤">
              <h2>欧拉的处理记录</h2>
              <ol>
                {steps.slice(0, visibleStepCount).map((step, index) => (
                  <li key={step} className={index < visibleStepCount - 1 || currentDone ? "complete" : "active"}>
                    {index < visibleStepCount - 1 || currentDone
                      ? <Check size={15} weight="bold" aria-hidden="true" />
                      : <span className="v04-operation-cursor" aria-hidden="true" />}
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {currentDone ? (
            <section className={`v04-service-result ${resultTone(currentRun)}`} role="status">
              <span>{resultLabel(currentRun)}</span>
              {currentRun.status === "completed" ? (
                <>
                  <strong>{ACTION_LABELS[currentRun.action]}</strong>
                  <p>{currentRun.summary}</p>
                  <small>甲方处置预算 {currency(currentRun.dispositionSpend)}</small>
                  {currentRun.verificationRecord?.length ? (
                    <small>
                      处理依据 {currentRun.verificationRecord.length} 条 · 引用手册{
                        currentRun.citedClauseIds?.join("、") || "缺失"
                      } · {currentRun.qualityAuditPassed ? "质检资料完整" : "质检将扣分"}
                    </small>
                  ) : null}
                </>
              ) : (
                <p>欧拉没有擅自处理。请选择一条核定路线，由老板接手当前会话。</p>
              )}
            </section>
          ) : null}

          {unresolvedCase ? (
            <section
              className="v04-inline-correction"
              aria-label={autonomousFailure ? "老板纠正欧拉并继续处理" : "客户拒绝后继续处理"}
            >
              <div>
                <UserFocus size={18} weight="duotone" aria-hidden="true" />
                <h2>{autonomousFailure ? "先点出欧拉哪句话有问题" : "客户还没接受，继续处理"}</h2>
              </div>
              {continuationAnchor ? (
                <>
                  <blockquote>{continuationAnchor}</blockquote>
                  <p>{autonomousFailure
                    ? "重新调查资料，再选择能继续解决客户需求的方案。原先造成的延误或事故仍会计入本单。"
                    : "这只是第一轮方案被拒绝，不是结案。根据客户刚刚说明的核心诉求，换一条可执行路线继续回复。此前花费与延误仍计入本单。"}</p>
                  {verificationSpec && verification ? (
                    <VerificationWorkbench
                      spec={verificationSpec}
                      state={verification}
                      onChange={(updater) => setVerificationByCase((current) => ({
                        ...current,
                        [currentScenario.id]: updater(
                          current[currentScenario.id] ?? initialVerification(),
                        ),
                      }))}
                    />
                  ) : (
                    <CaseEvidenceWorkbench
                      scenario={currentScenario}
                      reviewedKinds={reviewedEvidence}
                      onReview={(kind) => setReviewedEvidenceByCase((current) => ({
                        ...current,
                        [currentScenario.id]: current[currentScenario.id]?.includes(kind)
                          ? current[currentScenario.id]
                          : [...(current[currentScenario.id] ?? []), kind],
                      }))}
                    />
                  )}
                  <div className="v04-correction-routes">
                    {currentScenario.routes.filter(({ action }) => action !== lastAttempt?.action)
                      .map((route) => {
                        const availability = getRecoveryAvailability(currentRun.scenarioId, route.action);
                        const reason = availability.reason ??
                          (!sentReply ? "请先在左侧会话回复客户" : null);
                        return (
                          <button
                            type="button"
                            disabled={!availability.allowed || reason !== null}
                            key={route.action}
                            onClick={() => {
                              if (!sentReply) return;
                              onRecover(
                                currentRun.scenarioId,
                                route.action,
                                continuationAnchor,
                                sentReply,
                                verification ?? undefined,
                              );
                              setSentReplyByCase((current) => {
                                const next = { ...current };
                                delete next[currentScenario.id];
                                return next;
                              });
                            }}
                          >
                            <span>{ACTION_LABELS[route.action]}</span>
                            <small>{currency(route.cost)}{reason ? `，${reason}` : ""}</small>
                          </button>
                        );
                      })}
                  </div>
                </>
              ) : autonomousFailure ? (
                <p>点击左侧欧拉本次处置中的一条蓝色回复，告诉她问题出在哪里。</p>
              ) : <p>客户还没有给出明确反馈，请继续当前会话。</p>}
            </section>
          ) : null}

          {currentDone && currentRun.status === "owner_pending" ? (
            <section className="v04-inline-takeover" aria-label="老板接管当前订单">
              <div>
                <UserFocus size={18} weight="duotone" aria-hidden="true" />
                <h2>老板接管</h2>
              </div>
              <p>先在左侧用自己的话回复客户，再选择退款、换货、维修等售后动作。</p>
              <div>
                {currentScenario.routes.map((route) => {
                  const availability = getTakeoverAvailability(currentRun.scenarioId, route.action);
                  const reason = availability.reason ??
                    (!sentReply ? "请先在左侧会话回复客户" : null);
                  return (
                    <button
                      type="button"
                      disabled={!availability.allowed || reason !== null}
                      key={route.action}
                      aria-label={`${ACTION_LABELS[route.action]}，甲方预算 ${currency(route.cost)}${reason ? `，${reason}` : ""}`}
                      onClick={() => {
                        if (!sentReply) return;
                        onTakeOver(
                          currentRun.scenarioId,
                          route.action,
                          sentReply,
                          verification ?? undefined,
                        );
                        setSentReplyByCase((current) => {
                          const next = { ...current };
                          delete next[currentScenario.id];
                          return next;
                        });
                      }}
                    >
                      <span>{ACTION_LABELS[route.action]}</span>
                      <small>{currency(route.cost)}{reason ? `，${reason}` : ""}</small>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {reviewOption ? (
            <section className="v04-inline-owner-teaching" aria-label="欧拉询问如何自动处理同类订单">
              <div>
                <Notebook size={18} weight="duotone" aria-hidden="true" />
                <h2>欧拉：下次这类订单，我怎样自己处理？</h2>
              </div>
              <p>这单由你亲自处理并结案。把判断留给我，下次符合条件时我会先自己处理。</p>
              <blockquote>{reviewOption.sentence}</blockquote>
              {reviewOption.requiredChecks?.length ? (
                <fieldset className="v04-teaching-checks">
                  <legend>下次我需要核对哪几项？</legend>
                  <p>只会执行你写进小本本的项目；漏教的边界可能在回声单里击穿。</p>
                  {reviewOption.requiredChecks.map((check) => (
                    <label key={check}>
                      <input
                        type="checkbox"
                        checked={selectedReviewChecks.includes(check)}
                        onChange={(event) => setSelectedReviewChecksByCase((current) => {
                          const previous = current[currentRun.scenarioId] ?? reviewOption.requiredChecks ?? [];
                          return {
                            ...current,
                            [currentRun.scenarioId]: event.currentTarget.checked
                              ? [...new Set([...previous, check])]
                              : previous.filter((candidate) => candidate !== check),
                          };
                        })}
                      />
                      <span>{check}</span>
                    </label>
                  ))}
                </fieldset>
              ) : null}
              <div>
                <PrimaryButton onClick={() => onSaveExperience(
                  currentRun.scenarioId,
                  reviewOption.requiredChecks ? selectedReviewChecks : undefined,
                )}>
                  <Notebook size={17} weight="bold" aria-hidden="true" />
                  写进小本本
                </PrimaryButton>
                <SecondaryButton onClick={() => setSkippedTeachingCaseIds((current) =>
                  current.includes(currentRun.scenarioId)
                    ? current
                    : [...current, currentRun.scenarioId])}
                >
                  <SkipForward size={17} weight="bold" aria-hidden="true" />
                  仍由老板处理
                </SecondaryButton>
              </div>
            </section>
          ) : null}

          <div className="v04-service-flow-actions">
            {!currentDone ? (
              <SecondaryButton onClick={() => setFlowStep(maxFlowStep)}>
                立即显示本单
              </SecondaryButton>
            ) : ownerTeachingPending ? null
            : unresolvedCase ? (
              allDone ? (
                <SecondaryButton onClick={onFinish}>进入复盘</SecondaryButton>
              ) : (
                <SecondaryButton onClick={nextCase}>
                  稍后处理，继续下一单
                  <ArrowRight size={17} weight="bold" aria-hidden="true" />
                </SecondaryButton>
              )
            ) : allDone ? (
              <PrimaryButton onClick={onFinish}>
                进入复盘
                <ArrowRight size={17} weight="bold" aria-hidden="true" />
              </PrimaryButton>
            ) : currentRun.status === "completed" ? (
              <PrimaryButton onClick={nextCase}>
                处理下一单
                <ArrowRight size={17} weight="bold" aria-hidden="true" />
              </PrimaryButton>
            ) : (
              <SecondaryButton onClick={nextCase}>
                稍后处理，继续下一单
                <ArrowRight size={17} weight="bold" aria-hidden="true" />
              </SecondaryButton>
            )}
          </div>
        </aside>
      </div>

      <footer className="v04-service-flow-footer" aria-live="polite">
        已看完 {shownRuns.length}/{runs.length} 笔。欧拉自主完成 {operating.autonomousCount} 笔，
        老板处理或待处理 {operating.ownerHandledCount + operating.ownerPendingCount} 笔，
        当前满意 {metrics.satisfiedCount} 笔，甲方已支出 {currency(metrics.dispositionSpend)}。
      </footer>
    </section>
  );
}
