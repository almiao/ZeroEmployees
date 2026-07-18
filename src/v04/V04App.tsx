import { ArrowRight, CheckCircle, ClipboardText, FlagCheckered } from "@phosphor-icons/react";
import { useReducer, useState, type Dispatch } from "react";
import { TRIAL_CONTRACT } from "./contracts";
import { AppFrame, Ledger, PrimaryButton } from "./components";
import {
  createGame,
  gameReducer,
  takeoverAvailability,
  type GameAction,
  type V04GameState,
} from "./game";
import { ReviewWorkspace } from "./ReviewWorkspace";
import { TRIAL_CASES } from "./scenarios";
import { TeachingWorkspace } from "./TeachingWorkspace";
import type { AftersalesCaseDefinition } from "./types";
import "./styles.css";

function money(value: number): string {
  return `¥${value.toLocaleString("zh-CN")}`;
}

function createSessionId(): string {
  return crypto.randomUUID();
}

function Welcome({ onStart }: { readonly onStart: () => void }) {
  return (
    <section className="v04-welcome" aria-labelledby="v04-welcome-title">
      <div className="v04-contract-brief">
        <p className="v04-kicker">
          <ClipboardText size={18} weight="duotone" aria-hidden="true" />
          8 笔售后 · 试运营委托
        </p>
        <h1 id="v04-welcome-title">松岚家电数码把试运营交给了你</h1>
        <p className="v04-contract-lead">
          甲方希望你接住商品交付后的使用问题：先让客户恢复正常使用，再守住时效、满意度和品牌口碑。
        </p>
        <div className="v04-contract-parties" aria-label="合同双方">
          <div>
            <span>委托方</span>
            <strong>松岚家电数码</strong>
          </div>
          <div>
            <span>承接方</span>
            <strong>零员工公司</strong>
          </div>
          <div>
            <span>数字同事</span>
            <strong>欧拉</strong>
          </div>
        </div>
        <PrimaryButton className="v04-sign-button" onClick={onStart}>
          签下试运营合同
          <ArrowRight size={19} weight="bold" aria-hidden="true" />
        </PrimaryButton>
      </div>

      <section className="v04-contract-terms" aria-labelledby="v04-contract-terms-title">
        <div className="v04-section-heading">
          <span>SL-T-001</span>
          <h2 id="v04-contract-terms-title">本期合同账本</h2>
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
            <dd>{TRIAL_CONTRACT.onTimeTarget}/{TRIAL_CONTRACT.caseCount}</dd>
          </div>
          <div>
            <dt>满意客户</dt>
            <dd>{TRIAL_CONTRACT.satisfactionTarget}/{TRIAL_CONTRACT.caseCount}</dd>
          </div>
          <div>
            <dt>重大事故</dt>
            <dd>0 次</dd>
          </div>
        </dl>
      </section>
    </section>
  );
}

function teachingCase(game: V04GameState) {
  const t01Handled = game.notebook.usedTeachingWindows.includes("guided-t01") ||
    game.skippedTeachingCaseIds.includes("t01");
  const caseId = t01Handled ? "t05" : "t01";
  const scenario = TRIAL_CASES.find(({ id }) => id === caseId);
  if (!scenario) throw new Error(`缺少引导案例 ${caseId}`);
  return scenario as AftersalesCaseDefinition & { readonly id: "t01" | "t05" };
}

function FinalHandoff({ game }: { readonly game: V04GameState }) {
  const pendingCount = game.trialRuns.filter(({ status }) => status === "owner_pending").length;
  const clientOutcome = game.trialSettlement?.passed
    ? "松岚已经确认本期试运营结果。"
    : "松岚未通过试运营验收，双方不再继续本期扩张。";
  const companyOutcome = game.ending === "small_stable"
    ? "公司保留现有现金与经验，暂时维持小规模经营。"
    : "公司将按本期结果收束这份合作。";

  return (
    <section className="v04-settlement-handoff" aria-labelledby="v04-final-title">
      <div className="v04-workspace-header">
        <div>
          <p className="v04-kicker">
            <FlagCheckered size={18} weight="duotone" aria-hidden="true" />
            松岚售后运营 · 合作结论
          </p>
          <h1 id="v04-final-title">这份试运营合作告一段落</h1>
          <p>{clientOutcome}</p>
        </div>
      </div>
      <div className="v04-final-summary">
        <p>{game.trialRuns.length} 笔售后中，仍有 {pendingCount} 笔等待老板处理。</p>
        <p>零员工公司以 {money(game.company.cash)} 现金结束这次合作。</p>
        <p>{companyOutcome}</p>
      </div>
    </section>
  );
}

function TrialSettlementHandoff({ game }: { readonly game: V04GameState }) {
  const settlement = game.trialSettlement;
  if (!settlement) throw new Error("试运营验收结果缺失");
  return (
    <section className="v04-settlement-handoff" aria-labelledby="v04-settlement-title">
      <header className="v04-workspace-header">
        <div>
          <p className="v04-kicker">
            <CheckCircle size={18} weight="fill" aria-hidden="true" />
            松岚售后运营 · 试运营验收
          </p>
          <h1 id="v04-settlement-title">试运营验收已生成</h1>
          <p>8 笔售后已经形成正式验收记录，扩张决策将在下一步开放。</p>
        </div>
        <span className="v04-case-status">验收通过</span>
      </header>
      <Ledger
        caption="试运营验收摘要"
        rows={[
          { label: "确认服务费", value: money(settlement.recognizedServiceFee), tone: "healthy" },
          { label: "质量与效率奖励", value: money(settlement.qualityBonus + settlement.efficiencyBonus), tone: "healthy" },
          { label: "履约罚款", value: money(settlement.penalties), tone: settlement.penalties > 0 ? "risk" : "default" },
          { label: "本期交付利润", value: money(settlement.deliveryProfit), tone: settlement.deliveryProfit >= 0 ? "healthy" : "risk" },
        ]}
      />
    </section>
  );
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
          onConfirm={(scope) => dispatch({ type: "save_experience", caseId: scenario.id, scope })}
          onSkip={() => dispatch({ type: "skip_guided_teaching", caseId: scenario.id })}
        />
      );
    }
    case "trial_review":
    case "remediation":
      return (
        <ReviewWorkspace
          title={game.stage === "remediation" ? "试运营需要整改" : "试运营复盘"}
          description={game.stage === "remediation"
            ? "验收暂未通过。补齐关键判断或亲自处理老板待办，再重新提交。"
            : "欧拉已经批量处理 8 笔售后。阅读不消耗精力，深查、教学和接管会消耗老板精力。"}
          runs={game.trialRuns}
          scenarios={TRIAL_CASES}
          notebook={game.notebook}
          openedCaseId={game.openedCaseId}
          auditedCaseIds={game.auditedCaseIds}
          ownerEnergy={game.company.ownerEnergy}
          primaryLabel={game.stage === "remediation" ? "完成整改并重新验收" : "提交试运营验收"}
          onOpen={(caseId) => dispatch({ type: "open_case", caseId })}
          onClose={() => dispatch({ type: "close_case" })}
          onAudit={(caseId) => dispatch({ type: "deep_audit", caseId })}
          onTakeOver={(caseId, action) => dispatch({ type: "take_over", caseId, action })}
          getTakeoverAvailability={(caseId, action) =>
            takeoverAvailability(game, caseId, action)}
          onSaveExperience={(caseId) => dispatch({ type: "save_review_experience", caseId })}
          onPrimary={() => dispatch({ type: game.stage === "remediation" ? "finish_remediation" : "submit_trial" })}
        />
      );
    case "trial_settlement":
      return <TrialSettlementHandoff game={game} />;
    case "final":
      return <FinalHandoff game={game} />;
    default:
      throw new Error(`V0.4 暂不支持阶段 ${game.stage}`);
  }
}

export function V04App() {
  const [game, dispatch] = useReducer(
    gameReducer,
    undefined,
    () => createGame(createSessionId()),
  );
  const [notebookOpen, setNotebookOpen] = useState(false);

  return (
    <AppFrame
      game={game}
      notebookOpen={notebookOpen}
      onToggleNotebook={() => setNotebookOpen((open) => !open)}
    >
      {renderStage(game, dispatch)}
    </AppFrame>
  );
}
