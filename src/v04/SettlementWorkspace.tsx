import {
  Bank,
  Buildings,
  CheckCircle,
  FlagCheckered,
  HandCoins,
  WarningCircle,
} from "@phosphor-icons/react";
import type { Dispatch } from "react";
import {
  EXPANSION_COST,
  EXPANSION_LOAN_PRINCIPAL,
  EXPANSION_LOAN_REPAYMENT,
  FULL_CONTRACT,
  TRIAL_CONTRACT,
} from "./contracts";
import {
  expansionReadiness,
  financialSummary,
  type GameAction,
  type GameEnding,
  type V04GameState,
} from "./game";
import { Ledger, PrimaryButton, SecondaryButton } from "./components";
import { FULL_ONE_CASES, FULL_TWO_CASES, TRIAL_CASES } from "./scenarios";
import { metricsForRuns } from "./simulation";
import type {
  AftersalesAction,
  AftersalesCaseDefinition,
  CaseRun,
  ContractDefinition,
  ContractSettlement,
} from "./types";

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

const TOOL_LABELS: Readonly<Record<string, string>> = {
  evidence_lookup: "订单与证据查询",
  remote_guidance: "远程指导台",
  part_dispatch: "补件发货通道",
  logistics_recall: "物流召回通道",
  onsite_network: "上门服务网络",
  repair_network: "维修服务网络",
  loaner_network: "备用设备网络",
  replacement_channel: "换新通道",
  return_channel: "退货通道",
  compensation_channel: "保价补偿通道",
};

const ENDING_LABELS: Readonly<Record<GameEnding, string>> = {
  terminated: "合同终止",
  overextended: "透支扩张",
  small_stable: "小而稳定",
  scaling: "公司开始规模化",
  preferred_provider: "优质服务商",
};

function endingLabel(game: V04GameState): string {
  if (game.expansionMode === null && game.trialSettlement?.passed === false) {
    return game.trialSettlement.deliveryProfit < 0 ? "试运营亏损" : "试运营未通过";
  }
  if (game.ending === "overextended" && game.expansionMode === null) {
    return "试运营亏损";
  }
  return game.ending ? ENDING_LABELS[game.ending] : "经营结论尚未生成";
}

function money(value: number): string {
  const amount = Math.abs(value).toLocaleString("zh-CN");
  return value < 0 ? `-¥${amount}` : `¥${amount}`;
}

function debit(value: number): string {
  return value === 0 ? money(0) : `-${money(value)}`;
}

function contractContext(game: V04GameState): {
  readonly contract: ContractDefinition;
  readonly settlement: ContractSettlement;
  readonly runs: readonly CaseRun[];
  readonly remaining: number;
  readonly caption: string;
} {
  if (game.stage === "trial_settlement" || game.stage === "remediation") {
    if (!game.trialSettlement) throw new Error("试运营结算缺失");
    return {
      contract: TRIAL_CONTRACT,
      settlement: game.trialSettlement,
      runs: game.trialRuns,
      remaining: game.trialBudgetRemaining,
      caption: "试运营结算明细",
    };
  }
  if (game.stage === "final" && game.fullSettlement) {
    return {
      contract: FULL_CONTRACT,
      settlement: game.fullSettlement,
      runs: [...game.fullOneRuns, ...game.fullTwoRuns],
      remaining: game.fullBudgetRemaining,
      caption: "全量合同结算明细",
    };
  }
  if (game.stage === "final" && game.trialSettlement) {
    return {
      contract: TRIAL_CONTRACT,
      settlement: game.trialSettlement,
      runs: game.trialRuns,
      remaining: game.trialBudgetRemaining,
      caption: "试运营结算明细",
    };
  }
  throw new Error("当前阶段没有可展示的合同结算");
}

function SettlementLedger({
  settlement,
  contract,
  caption,
}: {
  readonly settlement: ContractSettlement;
  readonly contract: ContractDefinition;
  readonly caption: string;
}) {
  return (
    <Ledger
      caption={caption}
      rows={[
        { label: "确认合同服务费", value: money(settlement.recognizedServiceFee), tone: "healthy" },
        { label: "质量奖励", value: money(settlement.qualityBonus), tone: "healthy" },
        { label: "效率奖励", value: money(settlement.efficiencyBonus), tone: "healthy" },
        { label: "履约运营成本", value: debit(contract.operatingCost), tone: "risk" },
        { label: "履约罚款", value: debit(settlement.penalties), tone: settlement.penalties ? "risk" : "default" },
        { label: "甲方预算超支", value: debit(settlement.budgetOverage), tone: settlement.budgetOverage ? "risk" : "default" },
        { label: "本期交付利润", value: money(settlement.deliveryProfit), tone: settlement.deliveryProfit >= 0 ? "healthy" : "risk" },
      ]}
    />
  );
}

function BudgetUse({
  contract,
  runs,
  remaining,
}: {
  readonly contract: ContractDefinition;
  readonly runs: readonly CaseRun[];
  readonly remaining: number;
}) {
  const used = metricsForRuns(runs).dispositionSpend;
  return (
    <div className="v04-budget-summary">
      <dl className="v04-budget-ledger" aria-label="甲方处置预算使用情况">
        <div><dt>甲方处置预算总额</dt><dd>{money(contract.dispositionBudget)}</dd></div>
        <div><dt>甲方处置预算已用</dt><dd>{money(used)}</dd></div>
        <div><dt>甲方处置预算剩余</dt><dd>{money(remaining)}</dd></div>
      </dl>
      <p>这是甲方用于具体售后处置的专款，未使用部分不属于公司收入或利润。</p>
    </div>
  );
}

function ExpansionChoices({ game, dispatch }: {
  readonly game: V04GameState;
  readonly dispatch: Dispatch<GameAction>;
}) {
  const readiness = expansionReadiness(game);
  const cashAfter = game.company.cash - EXPANSION_COST;
  const canPayCash = cashAfter >= 0 && readiness.ready;
  return (
    <section className="v04-expansion" aria-labelledby="v04-expansion-title">
      <div className="v04-section-heading">
        <span>下一份合同</span>
        <h2 id="v04-expansion-title">决定公司如何承接 16 笔全量售后</h2>
      </div>
      <section className={`v04-capacity-test ${readiness.ready ? "is-ready" : "is-blocked"}`} aria-label="扩张压力测试">
        <div>
          <strong>{readiness.ready ? "当前流程可以支持扩张" : "当前流程仍然依赖老板"}</strong>
          <p>{readiness.reason}</p>
        </div>
        <dl>
          <div><dt>预计欧拉自主完成</dt><dd>{readiness.projectedAutonomousCount}/16</dd></div>
          <div><dt>预计回到老板手里</dt><dd>{readiness.projectedOwnerDependencyCount}/16</dd></div>
        </dl>
      </section>
      <div className="v04-expansion-options">
        <article>
          <Buildings size={24} weight="duotone" aria-hidden="true" />
          <h3>自有现金扩张</h3>
          <strong>投入 {money(EXPANSION_COST)}</strong>
          <p>当前 {money(game.company.cash)} · 投入后 {money(cashAfter)}</p>
          {!readiness.ready
            ? <small>先证明至少一半试运营订单能由欧拉自主完成。</small>
            : !canPayCash ? <small>公司现金还不足以承担这次投入。</small> : null}
          <PrimaryButton
            disabled={!canPayCash}
            aria-label={`自有现金扩张，投入 ${money(EXPANSION_COST)}`}
            onClick={() => dispatch({ type: "expand_with_cash" })}
          >用公司现金承接</PrimaryButton>
        </article>
        <article>
          <Bank size={24} weight="duotone" aria-hidden="true" />
          <h3>借款扩张</h3>
          <strong>借款 {money(EXPANSION_LOAN_PRINCIPAL)}，最终偿还 {money(EXPANSION_LOAN_REPAYMENT)}</strong>
          <p>利息压力 {money(EXPANSION_LOAN_REPAYMENT - EXPANSION_LOAN_PRINCIPAL)}，全量结算后优先偿还。</p>
          {!readiness.ready ? <small>借款能补现金，不能替代可扩张的运营流程。</small> : null}
          <PrimaryButton
            disabled={!readiness.ready}
            aria-label={`借款扩张，借款 ${money(EXPANSION_LOAN_PRINCIPAL)}，最终偿还 ${money(EXPANSION_LOAN_REPAYMENT)}`}
            onClick={() => dispatch({ type: "expand_with_loan" })}
          >借款承接全量合同</PrimaryButton>
        </article>
        <article>
          <HandCoins size={24} weight="duotone" aria-hidden="true" />
          <h3>保持小规模</h3>
          <strong>本期不再投入</strong>
          <p>保留现有现金和经验，暂不承接 16 笔全量合同。</p>
          <SecondaryButton onClick={() => dispatch({ type: "stay_small" })}>
            暂不扩张
          </SecondaryButton>
        </article>
      </div>
    </section>
  );
}

function scenarioForRun(run: CaseRun): AftersalesCaseDefinition | undefined {
  return [...TRIAL_CASES, ...FULL_ONE_CASES, ...FULL_TWO_CASES]
    .find(({ id }) => id === run.scenarioId);
}

function runLine(run: CaseRun): string | null {
  const scenario = scenarioForRun(run);
  if (!scenario) return null;
  return `${scenario.customer} · ${scenario.title}：${ACTION_LABELS[run.action]}，甲方支出 ${money(run.dispositionSpend)}`;
}

function experienceUsed(game: V04GameState, run: CaseRun): string {
  if (run.authorizationUses.some(({ mode }) => mode === "owner")) {
    return "这笔由老板亲自接管，没有调用欧拉的小本本。";
  }
  if (!run.recalledPageId) return "欧拉当时没有找到可引用的经验。";
  return game.notebook.pagesById[run.recalledPageId]?.sentence ?? "当时引用的经验已经归档。";
}

function authorizationUsed(run: CaseRun): string {
  if (run.status === "owner_pending") return "没有执行工具，也没有使用欧拉自主额度。";
  if (run.authorizationUses.some(({ mode }) => mode === "owner")) {
    return "老板亲自接管，未使用欧拉自主额度。";
  }
  return run.authorizationUses.map((use) => {
    const tool = use.tool ? TOOL_LABELS[use.tool] ?? "已核定业务工具" : "无需外部工具";
    const cap = use.authorityCap === null ? "未使用自主额度" : `执行时自主额度 ${money(use.authorityCap)}`;
    return `${tool} · ${ACTION_LABELS[use.action]} ${money(use.cost)}（${cap}）`;
  }).join("；");
}

function contractForScenario(scenario: AftersalesCaseDefinition): ContractDefinition {
  return scenario.phase === "trial" ? TRIAL_CONTRACT : FULL_CONTRACT;
}

function financialImpact(
  game: V04GameState,
  run: CaseRun,
  scenario: AftersalesCaseDefinition,
): string {
  if (run.status === "owner_pending") {
    return "甲方支出 0 元，这笔没有计入按时结案和满意客户，合同验收各少计 1 笔。";
  }

  const contract = contractForScenario(scenario);
  const efficientRoute = scenario.routes.find(({ action }) => action === scenario.efficientAction);
  const selectedRoute = scenario.routes.find(({ action }) => action === run.action);
  const parts: string[] = [];
  if (efficientRoute && selectedRoute && efficientRoute.action !== selectedRoute.action) {
    const difference = selectedRoute.cost - efficientRoute.cost;
    if (difference > 0) {
      parts.push(`比${ACTION_LABELS[efficientRoute.action].replace(/^安排/, "")}方案 ${money(efficientRoute.cost)} 多使用 ${money(difference)}`);
    }
  }
  if (run.majorIncident) {
    parts.push(`这次品牌重大事故计入 ${money(contract.incidentPenalty)} 事故罚款`);
  }
  if (run.repeatCase) parts.push("产生 1 笔二次售后并进入合同验收");
  if (!run.onTime) parts.push("未计入按时结案");
  if (!run.satisfied) parts.push("未计入满意客户");
  if (scenario.phase !== "trial" && !run.majorIncident) {
    const spend = metricsForRuns([...game.fullOneRuns, ...game.fullTwoRuns]).dispositionSpend;
    parts.push(spend <= contract.efficiencyLine
      ? `全量处置支出 ${money(spend)} 仍在效率线 ${money(contract.efficiencyLine)} 内`
      : `全量处置支出 ${money(spend)} 已超过效率线 ${money(contract.efficiencyLine)}`);
  }
  return parts.length ? `${parts.join("；")}。` : "这笔按时解决且客户满意，没有形成额外合同扣减。";
}

function causalRuns(game: V04GameState): readonly CaseRun[] {
  const allRuns = [...game.trialRuns, ...game.fullOneRuns, ...game.fullTwoRuns];
  return allRuns.filter((run) => {
    const scenario = scenarioForRun(run);
    if (!scenario) return false;
    const keyEvidencePending = run.status === "owner_pending" &&
      scenario.flags.includes("existing_evidence") &&
      scenario.flags.includes("pre_delivery_damage");
    const inefficient = run.status === "completed" && run.action !== scenario.efficientAction;
    const manual = run.authorizationUses.some(({ mode }) => mode === "owner");
    return keyEvidencePending || inefficient || run.repeatCase || run.majorIncident || manual;
  });
}

function terminationCause(game: V04GameState): string | null {
  const fullContract = game.fullSettlement?.terminated === true;
  const settlement = fullContract ? game.fullSettlement : game.trialSettlement;
  if (!settlement?.terminated) return null;
  const metrics = metricsForRuns(fullContract
    ? [...game.fullOneRuns, ...game.fullTwoRuns]
    : game.trialRuns);
  const incidentTrigger = metrics.majorIncidentCount >= 2;
  const satisfactionTrigger = fullContract && metrics.satisfiedCount < 10;
  if (incidentTrigger && satisfactionTrigger) {
    return "两次品牌重大事故与满意客户少于 10 笔，共同触发只确认 40% 服务费";
  }
  if (incidentTrigger) return "两次品牌重大事故共同触发只确认 40% 服务费";
  if (satisfactionTrigger) return "满意客户少于 10 笔触发只确认 40% 服务费";
  return "甲方依据本期整体交付结果终止合同";
}

function FinalReport({ game, dispatch }: {
  readonly game: V04GameState;
  readonly dispatch: Dispatch<GameAction>;
}) {
  if (!game.ending) throw new Error("经营结论尚未生成");
  const hasFullContract = game.expansionMode !== null;
  const allRuns = hasFullContract
    ? [...game.trialRuns, ...game.fullOneRuns, ...game.fullTwoRuns]
    : [...game.trialRuns];
  const completed = allRuns.filter(({ status }) => status === "completed");
  const pending = allRuns.filter(({ status }) => status === "owner_pending");
  const manual = completed.filter((run) =>
    run.authorizationUses.some(({ mode }) => mode === "owner"));
  const incidents = completed.filter(({ majorIncident }) => majorIncident);
  const dissatisfied = completed.filter(({ satisfied }) => !satisfied);
  const repeats = completed.filter(({ repeatCase }) => repeatCase);
  const budgetLines = completed.filter(({ dispositionSpend }) => dispositionSpend > 0);
  const budgetSpendTotal = budgetLines.reduce(
    (total, run) => total + run.dispositionSpend,
    0,
  );
  const finance = financialSummary(game);
  const trialMetrics = metricsForRuns(game.trialRuns);
  const fullMetrics = metricsForRuns([...game.fullOneRuns, ...game.fullTwoRuns]);
  const trialMinimumAcceptance = Math.ceil(TRIAL_CONTRACT.caseCount / 2);
  const trialFeeRetained = trialMetrics.satisfiedCount < trialMinimumAcceptance;
  const keyCausalRuns = causalRuns(game);
  const collectiveTerminationCause = terminationCause(game);

  return (
    <section className="v04-final-report" aria-labelledby="v04-final-title">
      <div className="v04-workspace-header">
        <div>
          <p className="v04-kicker"><FlagCheckered size={18} weight="duotone" aria-hidden="true" />松岚售后运营 · 最终经营报告</p>
          <h1 id="v04-final-title">{endingLabel(game)}</h1>
          <p>这不是一个抽象评分，而是本局合同交付、甲方预算和公司现金共同形成的经营结论。</p>
        </div>
      </div>

      <section>
        <h2>甲方要求什么？</h2>
        <p>{hasFullContract
          ? "先恢复客户正常使用，并守住全量合同的按时结案、满意客户、二次售后与零重大事故要求。"
          : "先完成试运营交付，恢复客户正常使用，并守住试运营的按时结案与满意客户要求。"}</p>
      </section>
      <section>
        <h2>这一期完成了什么？</h2>
        <p>试运营按时结案 {trialMetrics.onTimeCount}/8，满意客户 {trialMetrics.satisfiedCount}/8{hasFullContract ? `；全量合同按时结案 ${fullMetrics.onTimeCount}/16，满意客户 ${fullMetrics.satisfiedCount}/16。` : "。"}</p>
        {!hasFullContract ? <p>公司未承接全量合同</p> : null}
        <p>最终产生 {repeats.length} 笔二次售后、{dissatisfied.length} 笔客户不满意和 {incidents.length} 次品牌重大事故。</p>
      </section>
      <section>
        <h2>甲方预算花在哪里？</h2>
        {budgetLines.length ? (
          <>
            <p>共 {budgetLines.length} 笔处置支出，合计 {money(budgetSpendTotal)}。</p>
            {budgetLines.length > 6 ? (
              <details className="v04-report-disclosure">
                <summary>查看 {budgetLines.length} 笔支出明细</summary>
                <ul className="v04-report-lines">
                  {budgetLines.map((run) => <li key={run.scenarioId}>{runLine(run)}</li>)}
                </ul>
              </details>
            ) : (
              <ul className="v04-report-lines">
                {budgetLines.map((run) => <li key={run.scenarioId}>{runLine(run)}</li>)}
              </ul>
            )}
          </>
        ) : <p>没有售后处置形成甲方预算支出。</p>}
      </section>
      <section>
        <h2>公司实际赚了多少钱？</h2>
        <Ledger caption="全局经营利润" rows={[
          { label: "试运营交付利润", value: money(finance.trialDeliveryProfit), tone: finance.trialDeliveryProfit >= 0 ? "healthy" : "risk" },
          ...(hasFullContract ? [
            { label: "全量合同交付利润", value: money(finance.fullDeliveryProfit), tone: finance.fullDeliveryProfit >= 0 ? "healthy" as const : "risk" as const },
            { label: "扩张投入", value: debit(finance.expansionInvestment), tone: finance.expansionInvestment ? "risk" as const : "default" as const },
            { label: "借款利息", value: debit(finance.borrowingInterest), tone: finance.borrowingInterest ? "risk" as const : "default" as const },
          ] : []),
          ...(game.company.loanBalance > 0 ? [{ label: "待偿债务", value: money(game.company.loanBalance), tone: "risk" as const }] : []),
          { label: "全局经营利润", value: money(finance.wholeGameProfit), tone: finance.wholeGameProfit >= 0 ? "healthy" : "risk" },
        ]} />
        {!hasFullContract && trialFeeRetained && finance.trialDeliveryProfit < 0 ? (
          <p>
            {trialMetrics.onTimeCount === 0 && trialMetrics.satisfiedCount === 0
              ? `${TRIAL_CONTRACT.caseCount} 笔售后均未形成有效交付，`
              : ""}
            满意客户 {trialMetrics.satisfiedCount}/{TRIAL_CONTRACT.caseCount}，低于最低验收线 {trialMinimumAcceptance}/{TRIAL_CONTRACT.caseCount}，甲方仅确认 40% 合同服务费；扣除运营成本与履约罚款后，公司亏损 {money(Math.abs(finance.trialDeliveryProfit))}。
          </p>
        ) : null}
        <p>公司最终现金 {money(game.company.cash)}；甲方未用预算没有计入这笔利润。</p>
        {game.company.loanBalance > 0 ? <p>仍有待偿债务 {money(game.company.loanBalance)}{game.ending === "overextended" ? "，公司因此处于透支扩张。" : "，后续经营需优先偿还。"}</p> : null}
      </section>
      <section>
        <h2>多少工作最终仍回到老板手里？</h2>
        <p>老板亲自完成 {manual.length} 笔；仍有 {pending.length} 笔等待判断。待处理订单没有被默认为已解决。</p>
      </section>
      <section>
        <h2>哪条经验和哪项权限造成了关键结果？</h2>
        {collectiveTerminationCause ? <p>{collectiveTerminationCause}</p> : null}
        {keyCausalRuns.length ? <div className="v04-causal-entries">{keyCausalRuns.map((run) => {
          const scenario = scenarioForRun(run);
          if (!scenario) return null;
          return (
            <article key={run.scenarioId}>
              <h3>{scenario.customer} · {scenario.title}</h3>
              <p><strong>当时采用的经验</strong>{experienceUsed(game, run)}</p>
              <p><strong>执行时的工具与权限</strong>{authorizationUsed(run)}</p>
              <p><strong>客户结果</strong>{run.summary}</p>
              <p><strong>合同与资金影响</strong>{financialImpact(game, run, scenario)}</p>
            </article>
          );
        })}</div> : <p>本局没有形成可复用经验，也没有完成足够交付，不能描述成成长。</p>}
      </section>
      <div className="v04-final-restart">
        <SecondaryButton onClick={() => dispatch({
          type: "restart",
          sessionId: crypto.randomUUID(),
        })}>
          重新开始一局
        </SecondaryButton>
      </div>
    </section>
  );
}

export function SettlementWorkspace({ game, dispatch }: {
  readonly game: V04GameState;
  readonly dispatch: Dispatch<GameAction>;
}) {
  if (game.stage === "final" && game.ending) {
    return <FinalReport game={game} dispatch={dispatch} />;
  }
  const { contract, settlement, runs, remaining, caption } = contractContext(game);
  const passed = settlement.passed;
  const SettlementHeading = game.stage === "remediation" ? "h2" : "h1";
  return (
    <section className="v04-settlement" aria-labelledby="v04-settlement-title">
      <div className="v04-workspace-header">
        <div>
          <p className="v04-kicker">
            {passed ? <CheckCircle size={18} weight="fill" aria-hidden="true" /> : <WarningCircle size={18} weight="fill" aria-hidden="true" />}
            松岚售后运营 · 合同验收
          </p>
          <SettlementHeading id="v04-settlement-title">甲方阶段验收</SettlementHeading>
          <p>{settlement.terminated ? "甲方依据重大事故与交付结果终止合同。" : passed ? "甲方确认本期达到合同要求。" : "甲方暂未通过本期验收，需先处理未达标事项。"}</p>
        </div>
        <span className={passed ? "v04-case-status" : "v04-risk-callout"}>{settlement.terminated ? "合同终止" : passed ? "验收通过" : "验收未通过"}</span>
      </div>
      <div className="v04-settlement-grid">
        <SettlementLedger settlement={settlement} contract={contract} caption={caption} />
        <BudgetUse contract={contract} runs={runs} remaining={remaining} />
      </div>
      {settlement.reasons.length ? (
        <section className="v04-settlement-reasons" aria-labelledby="v04-settlement-reasons-title">
          <h2 id="v04-settlement-reasons-title">甲方未通过的原因</h2>
          <ul>{settlement.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
        </section>
      ) : null}
      {game.stage === "trial_settlement" && passed ? <ExpansionChoices game={game} dispatch={dispatch} /> : null}
      {game.stage === "final" && !game.ending ? (
        <div className="v04-finalize">
          <p>扩张投入已在承接合同时支付，本次结算不再重复扣除。</p>
          {game.expansionMode === "loan" ? (
            <p>借款应偿还 {money(EXPANSION_LOAN_REPAYMENT)}，已偿还 {money(EXPANSION_LOAN_REPAYMENT - game.company.loanBalance)}，剩余 {money(game.company.loanBalance)}。</p>
          ) : <p>本期未使用扩张借款，无需偿还本息。</p>}
          <PrimaryButton onClick={() => dispatch({ type: "finish" })}>生成经营结论</PrimaryButton>
        </div>
      ) : null}
    </section>
  );
}
