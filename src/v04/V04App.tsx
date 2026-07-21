import { ArrowRight, ClipboardText, FileText } from "@phosphor-icons/react";
import { useEffect, useReducer, useRef, useState, type Dispatch } from "react";
import {
  CLIENT_NAME,
  TRIAL_CONTRACT,
  TRIAL_CONTRACT_NUMBER,
} from "./contracts";
import { AppFrame, Ledger, PrimaryButton } from "./components";
import {
  FULL_AUTHORITY,
  createGame,
  gameReducer,
  takeoverAvailability,
  type GameAction,
  type V04GameState,
} from "./game";
import { ServiceFlowWorkspace } from "./ServiceFlowWorkspace";
import { INITIAL_TRIAL_AUTHORITY } from "./notebook";
import { ReviewWorkspace } from "./ReviewWorkspace";
import { FULL_ONE_CASES, FULL_TWO_CASES, TRIAL_CASES } from "./scenarios";
import { SettlementWorkspace } from "./SettlementWorkspace";
import { TeachingWorkspace } from "./TeachingWorkspace";
import { downloadGameExport, persistCommittedGame, restoreGame } from "./telemetry";
import { TrialContractDocument } from "./TrialContractDocument";
import type { AftersalesCaseDefinition, CaseRun, GameStage } from "./types";

const PERSISTENCE_WARNING =
  "当前进度未能保存；刷新页面会丢失本次进度，请先导出经营记录。";

function money(value: number): string {
  return `¥${value.toLocaleString("zh-CN")}`;
}

function Welcome({ onStart }: { readonly onStart: () => void }) {
  const [contractOpen, setContractOpen] = useState(false);
  const contractTriggerRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <section className="v04-welcome" aria-labelledby="v04-welcome-title">
        <div className="v04-contract-brief">
          <p className="v04-kicker">
            <ClipboardText size={18} weight="duotone" aria-hidden="true" />
            8 笔售后 · 试运营委托
          </p>
          <h1 id="v04-welcome-title">{CLIENT_NAME}把旗舰手机售后交给了你</h1>
          <p className="v04-contract-lead">
            X7 发售期叠加大促，浸液、错发与退货争议正在涌入。你先亲自处理 2 笔复杂客诉并教欧拉怎样用手册，随后让她接手剩余订单。
          </p>
          <div className="v04-contract-parties" aria-label="合同双方">
            <div>
              <span>委托方</span>
              <strong>{CLIENT_NAME}</strong>
            </div>
            <div>
              <span>承接方</span>
              <strong>零员工公司</strong>
            </div>
            <div>
              <span>履约工具</span>
              <strong>数字同事欧拉</strong>
            </div>
          </div>
          <PrimaryButton className="v04-sign-button" onClick={onStart}>
            签下试运营合同
            <ArrowRight size={19} weight="bold" aria-hidden="true" />
          </PrimaryButton>
        </div>

        <section className="v04-contract-terms" aria-labelledby="v04-contract-terms-title">
          <div className="v04-section-heading">
            <span>{TRIAL_CONTRACT_NUMBER}</span>
            <h2 id="v04-contract-terms-title">试运营合同摘要</h2>
          </div>
          <div className="v04-contract-summary-scope">
            <p><span>服务范围</span><strong>{TRIAL_CONTRACT.caseCount} 笔指定手机售后</strong></p>
            <p><span>合同期限</span><strong>签署后至试运营验收</strong></p>
          </div>
          <Ledger
            caption="试运营合同金额"
            rows={[
              {
                label: "甲方处置预算",
                value: money(TRIAL_CONTRACT.dispositionBudget),
                note: "专款用于补件、换新、维修等售后处置，不计入公司收入。",
              },
              {
                label: "合同服务费",
                value: money(TRIAL_CONTRACT.serviceFee),
                note: "完成本期交付后确认，是零员工公司的经营收入。",
                tone: "healthy",
              },
              {
                label: "履约运营成本",
                value: money(TRIAL_CONTRACT.operatingCost),
                note: "由公司承担，结算时计入本期经营结果。",
              },
            ]}
          />
          <dl className="v04-contract-targets">
            <div>
              <dt>按时结案</dt>
              <dd>至少 {TRIAL_CONTRACT.onTimeTarget}/{TRIAL_CONTRACT.caseCount}</dd>
            </div>
            <div>
              <dt>满意客户</dt>
              <dd>至少 {TRIAL_CONTRACT.satisfactionTarget}/{TRIAL_CONTRACT.caseCount}</dd>
            </div>
            <div>
              <dt>重大事故</dt>
              <dd>0 次</dd>
            </div>
          </dl>
          <div className="v04-contract-summary-risk" aria-label="合同结算要点">
            <h3>结算要点</h3>
            <ul>
              <li>质量达标奖励 ¥150，预算支出不超过 ¥600 再奖励 ¥150。</li>
              <li>时效或满意度未达标，每项扣 ¥200；每次重大事故扣 ¥300。</li>
              <li>满意客户低于 4/8 仅确认 40% 服务费；两次重大事故终止合同。</li>
            </ul>
          </div>
          <button
            ref={contractTriggerRef}
            className="v04-button v04-button-secondary v04-contract-document-trigger"
            type="button"
            onClick={() => setContractOpen(true)}
            aria-expanded={contractOpen}
          >
            <FileText size={18} weight="duotone" aria-hidden="true" />
            查看完整合同
          </button>
        </section>
      </section>
      <TrialContractDocument
        open={contractOpen}
        onClose={() => setContractOpen(false)}
        triggerRef={contractTriggerRef}
      />
    </>
  );
}

type ServiceFlowStage = "trial_review" | "full_one_review" | "full_two_review";

interface ServiceFlowState {
  readonly stage: ServiceFlowStage;
  readonly caseIds: readonly string[];
}

const SERVICE_FLOW_COPY: Readonly<Record<ServiceFlowStage, {
  readonly title: string;
  readonly intro: string;
}>> = {
  trial_review: {
    title: "欧拉开始独立处理剩下的售后",
    intro: "前两笔你亲自处理，她在旁听。剩下的订单她按小本本里的经验逐笔处理，说明依据、花费和客户结果；拿不准的会转回给你。",
  },
  full_one_review: {
    title: "欧拉承接全量合同第一批",
    intro: "扩张后的第一批售后由欧拉按现有经验和权限处理，超出边界的会转回给你。",
  },
  full_two_review: {
    title: "欧拉处理全量合同第二批",
    intro: "这是全量合同的最后一批售后，处理结果将直接进入最终验收。",
  },
};

function serviceFlowForTransition(
  previousStage: GameStage,
  game: V04GameState,
): ServiceFlowState | null {
  if (previousStage === "teaching" && game.stage === "trial_review") {
    return {
      stage: "trial_review",
      caseIds: game.trialRuns
        .filter((run) => !run.authorizationUses.some(({ mode }) => mode === "owner"))
        .map(({ scenarioId }) => scenarioId),
    };
  }
  if (previousStage === "trial_settlement" && game.stage === "full_one_review") {
    return {
      stage: "full_one_review",
      caseIds: game.fullOneRuns.map(({ scenarioId }) => scenarioId),
    };
  }
  if (previousStage === "full_one_review" && game.stage === "full_two_review") {
    return {
      stage: "full_two_review",
      caseIds: game.fullTwoRuns.map(({ scenarioId }) => scenarioId),
    };
  }
  return null;
}

function serviceFlowRuns(game: V04GameState, serviceFlow: ServiceFlowState): readonly CaseRun[] {
  const runs = serviceFlow.stage === "trial_review"
    ? game.trialRuns
    : serviceFlow.stage === "full_one_review" ? game.fullOneRuns : game.fullTwoRuns;
  return runs.filter(({ scenarioId }) => serviceFlow.caseIds.includes(scenarioId));
}

function serviceFlowScenarios(stage: ServiceFlowStage): readonly AftersalesCaseDefinition[] {
  if (stage === "trial_review") return TRIAL_CASES;
  return stage === "full_one_review" ? FULL_ONE_CASES : FULL_TWO_CASES;
}

function teachingCase(game: V04GameState) {
  const t01Handled = game.notebook.usedTeachingWindows.includes("guided-t01") ||
    game.skippedTeachingCaseIds.includes("t01");
  const caseId = t01Handled ? "t05" : "t01";
  const scenario = TRIAL_CASES.find(({ id }) => id === caseId);
  if (!scenario) throw new Error(`缺少引导案例 ${caseId}`);
  return scenario as AftersalesCaseDefinition & { readonly id: "t01" | "t05" };
}

function renderStage(game: V04GameState, dispatch: Dispatch<GameAction>) {
  switch (game.stage) {
    case "welcome":
      return <Welcome onStart={() => dispatch({ type: "start" })} />;
    case "teaching": {
      const scenario = teachingCase(game);
      return (
        <TeachingWorkspace
          key={scenario.id}
          scenario={scenario}
          run={game.trialRuns.find(({ scenarioId }) => scenarioId === scenario.id) ?? null}
          onApprove={(action, ownerReply, verificationState) =>
            dispatch({
              type: "approve_guided_action",
              caseId: scenario.id,
              action,
              ownerReply,
              verificationState,
            })}
          onConfirm={(choices) =>
            dispatch({ type: "save_experience", caseId: scenario.id, choices })}
          onSkip={() => dispatch({ type: "skip_guided_teaching", caseId: scenario.id })}
        />
      );
    }
    case "trial_review":
      return (
        <ReviewWorkspace
          title="试运营复盘"
          description="你亲自处理了前 2 笔，欧拉随后尝试接手剩余 6 笔。所有记录都可以免费核对，需要时也能随时亲自接管。"
          runs={game.trialRuns}
          scenarios={TRIAL_CASES}
          notebook={game.notebook}
          openedCaseId={game.openedCaseId}
          auditedCaseIds={game.auditedCaseIds}
          authority={game.authority}
          authorityCeiling={INITIAL_TRIAL_AUTHORITY}
          frozenActions={game.frozenActions}
          primaryLabel="提交试运营验收"
          onOpen={(caseId) => dispatch({ type: "open_case", caseId })}
          onClose={() => dispatch({ type: "close_case" })}
          onAudit={(caseId) => dispatch({ type: "deep_audit", caseId })}
          onTakeOver={(caseId, action, ownerReply, verificationState) => dispatch({
            type: "take_over", caseId, action, ownerReply, verificationState,
          })}
          getTakeoverAvailability={(caseId, action) =>
            takeoverAvailability(game, caseId, action)}
          onSaveExperience={(caseId) => dispatch({ type: "save_review_experience", caseId })}
          onChangeAuthority={(authority) => dispatch({ type: "change_authority", authority })}
          onPrimary={() => dispatch({ type: "submit_trial" })}
        />
      );
    case "remediation":
      return (
        <div className="v04-remediation-stack">
          <SettlementWorkspace game={game} dispatch={dispatch} />
          <ReviewWorkspace
            title="试运营需要整改"
            description="验收暂未通过。补齐关键判断或亲自处理老板待办，再重新提交。已经完成的售后记录不会被重写。"
            runs={game.trialRuns}
            scenarios={TRIAL_CASES}
            notebook={game.notebook}
            openedCaseId={game.openedCaseId}
            auditedCaseIds={game.auditedCaseIds}
            authority={game.authority}
            authorityCeiling={INITIAL_TRIAL_AUTHORITY}
            frozenActions={game.frozenActions}
            primaryLabel="完成整改并重新验收"
            onOpen={(caseId) => dispatch({ type: "open_case", caseId })}
            onClose={() => dispatch({ type: "close_case" })}
            onAudit={(caseId) => dispatch({ type: "deep_audit", caseId })}
            onTakeOver={(caseId, action, ownerReply, verificationState) => dispatch({
              type: "take_over", caseId, action, ownerReply, verificationState,
            })}
            getTakeoverAvailability={(caseId, action) => takeoverAvailability(game, caseId, action)}
            onSaveExperience={(caseId) => dispatch({ type: "save_review_experience", caseId })}
            onChangeAuthority={(authority) => dispatch({ type: "change_authority", authority })}
            onPrimary={() => dispatch({ type: "finish_remediation" })}
          />
        </div>
      );
    case "trial_settlement":
      return <SettlementWorkspace game={game} dispatch={dispatch} />;
    case "full_one_review":
    case "full_two_review": {
      const firstBatch = game.stage === "full_one_review";
      return (
        <ReviewWorkspace
          title={firstBatch ? "全量合同 · 第一批复盘" : "全量合同 · 第二批复盘"}
          description={firstBatch
            ? "复盘首批 8 笔全量售后，确认已有经验是否正确覆盖新证据。"
            : "复盘第二批 8 笔售后，并确认全量合同的最终交付结果。"}
          runs={firstBatch ? game.fullOneRuns : game.fullTwoRuns}
          scenarios={firstBatch ? FULL_ONE_CASES : FULL_TWO_CASES}
          notebook={game.notebook}
          openedCaseId={game.openedCaseId}
          auditedCaseIds={game.auditedCaseIds}
          authority={game.authority}
          authorityCeiling={FULL_AUTHORITY}
          frozenActions={game.frozenActions}
          primaryLabel={firstBatch ? "进入第二批" : "提交全量合同验收"}
          onOpen={(caseId) => dispatch({ type: "open_case", caseId })}
          onClose={() => dispatch({ type: "close_case" })}
          onAudit={(caseId) => dispatch({ type: "deep_audit", caseId })}
          onTakeOver={(caseId, action, ownerReply, verificationState) => dispatch({
            type: "take_over", caseId, action, ownerReply, verificationState,
          })}
          getTakeoverAvailability={(caseId, action) => takeoverAvailability(game, caseId, action)}
          onSaveExperience={(caseId) => dispatch({ type: "save_review_experience", caseId })}
          onChangeAuthority={(authority) => dispatch({ type: "change_authority", authority })}
          onPrimary={() => dispatch({ type: firstBatch ? "submit_full_one" : "submit_full_two" })}
        />
      );
    }
    case "final":
      return <SettlementWorkspace game={game} dispatch={dispatch} />;
    default:
      throw new Error(`V0.4 暂不支持阶段 ${game.stage}`);
  }
}

export function V04App() {
  const [game, dispatch] = useReducer(
    gameReducer,
    undefined,
    () => restoreGame() ?? createGame(crypto.randomUUID()),
  );
  const [notebookOpen, setNotebookOpen] = useState(false);
  const [persistenceFailed, setPersistenceFailed] = useState(false);
  const [serviceFlow, setServiceFlow] = useState<ServiceFlowState | null>(null);
  const [serviceFlowTrackedStage, setServiceFlowTrackedStage] = useState(game.stage);
  if (game.stage !== serviceFlowTrackedStage) {
    setServiceFlowTrackedStage(game.stage);
    setServiceFlow(serviceFlowForTransition(serviceFlowTrackedStage, game));
  }
  const [exportStatus, setExportStatus] = useState<
    | { readonly kind: "success"; readonly filename: string; readonly exportedAt: string }
    | { readonly kind: "error" }
    | null
  >(null);
  const previousStage = useRef(game.stage);

  useEffect(() => {
    const result = persistCommittedGame(game);
    setPersistenceFailed(!result.ok);
  }, [game]);

  useEffect(() => {
    if (previousStage.current !== game.stage) {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      previousStage.current = game.stage;
    }
  }, [game.stage]);

  const exportGame = () => {
    try {
      const receipt = downloadGameExport(game);
      setExportStatus({ kind: "success", ...receipt });
    } catch {
      setExportStatus({ kind: "error" });
    }
  };

  return (
    <AppFrame
      game={game}
      notebookOpen={notebookOpen}
      onToggleNotebook={() => setNotebookOpen((open) => !open)}
      exportStatus={exportStatus}
      onExport={exportGame}
      onAcknowledgeSupplement={(pageId) =>
        dispatch({ type: "acknowledge_supplement", pageId })}
      liveProcessing={Boolean(serviceFlow && serviceFlow.stage === game.stage)}
    >
      {persistenceFailed ? (
        <div className="v04-persistence-alert" role="alert">
          {PERSISTENCE_WARNING}
        </div>
      ) : null}
      {serviceFlow && serviceFlow.stage === game.stage ? (
        <ServiceFlowWorkspace
          key={serviceFlow.stage}
          title={SERVICE_FLOW_COPY[serviceFlow.stage].title}
          intro={SERVICE_FLOW_COPY[serviceFlow.stage].intro}
          runs={serviceFlowRuns(game, serviceFlow)}
          scenarios={serviceFlowScenarios(serviceFlow.stage)}
          notebook={game.notebook}
          onTakeOver={(caseId, action, ownerReply, verificationState) => dispatch({
            type: "take_over", caseId, action, ownerReply, verificationState,
          })}
          onRecover={(caseId, action, correctionAnchor, ownerReply, verificationState) => dispatch({
            type: "recover_case", caseId, action, correctionAnchor, ownerReply, verificationState,
          })}
          getTakeoverAvailability={(caseId, action) =>
            takeoverAvailability(game, caseId, action)}
          getRecoveryAvailability={(caseId, action) =>
            takeoverAvailability(game, caseId, action, true)}
          onSaveExperience={(caseId, requiredChecks) => dispatch({
            type: "save_review_experience", caseId, requiredChecks,
          })}
          onFinish={() => setServiceFlow(null)}
        />
      ) : renderStage(game, dispatch)}
    </AppFrame>
  );
}
