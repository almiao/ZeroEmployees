import {
  ArrowLeft,
  ClipboardText,
  GearSix,
  MagnifyingGlass,
  Notebook,
  UserFocus,
  WarningCircle,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { reviewExperienceOptionFor, type TakeoverAvailability } from "./game";
import { PrimaryButton, SecondaryButton } from "./components";
import { CustomerServiceChat } from "./CustomerServiceChat";
import { VerificationWorkbench } from "./VerificationWorkbench";
import { naturalCaseSource } from "./scenarios";
import { operatingModelForRuns } from "./simulation";
import {
  activeCitations,
  citationComparison,
  commitCitations,
  initialVerification,
  toggleCitation,
  type VerificationState,
} from "./verification";
import { verificationSpecFor } from "./verificationContent";
import type {
  AftersalesAction,
  AftersalesCaseDefinition,
  AuthorityState,
  CaseRoute,
  CaseRun,
  CustomerServiceLine,
  NotebookVersion,
} from "./types";

type ReviewFilter = "all" | "autonomous" | "owner_handled" | "owner_pending" | "dissatisfied" | "repeat" | "brand_risk";
type ReviewExperienceCaseId = string;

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

const FILTERS: readonly { readonly id: ReviewFilter; readonly label: string }[] = [
  { id: "all", label: "全部" },
  { id: "autonomous", label: "欧拉自主" },
  { id: "owner_handled", label: "老板处理" },
  { id: "owner_pending", label: "待老板处理" },
  { id: "dissatisfied", label: "客户不满意" },
  { id: "repeat", label: "二次售后" },
  { id: "brand_risk", label: "品牌风险" },
];

function filterRuns(runs: readonly CaseRun[], filter: ReviewFilter): readonly CaseRun[] {
  if (filter === "autonomous") return runs.filter((run) =>
    run.status === "completed" && run.authorizationUses.length > 0 &&
    run.authorizationUses.every(({ mode }) => mode === "autonomous"));
  if (filter === "owner_handled") return runs.filter((run) =>
    run.status === "completed" && run.authorizationUses.some(({ mode }) => mode === "owner"));
  if (filter === "owner_pending") return runs.filter(({ status }) => status === "owner_pending");
  if (filter === "dissatisfied") return runs.filter(({ satisfied }) => !satisfied);
  if (filter === "repeat") return runs.filter(({ repeatCase }) => repeatCase);
  if (filter === "brand_risk") return runs.filter(({ majorIncident }) => majorIncident);
  return runs;
}

function currency(value: number): string {
  return `¥${value.toLocaleString("zh-CN")}`;
}

function naturalStatus(run: CaseRun): string {
  if (run.status === "owner_pending") return "等待老板判断";
  if (run.majorIncident) return "发生事故，等待补救";
  if (!run.satisfied || run.repeatCase) return "方案被拒，客户继续追问";
  return "问题已解决，客户满意";
}

function contractImpact(run: CaseRun): string {
  if (run.status === "owner_pending") {
    return "尚未结案，验收时不会计入按时结案和满意客户；当前没有占用甲方预算。";
  }
  const timing = run.onTime ? "按时结案" : "未按时结案";
  const satisfaction = run.satisfied ? "客户满意" : "客户不满意";
  const repeat = run.repeatCase ? "产生二次售后" : "没有二次售后";
  const incident = run.majorIncident ? "触发品牌重大事故" : "未触发品牌事故";
  return `${timing}；${satisfaction}；${repeat}；${incident}。这笔结果会进入合同验收，处置预算不直接计入公司收入，但会影响奖金、罚款和最终利润。`;
}

function permissionText(run: CaseRun): string {
  if (run.status === "owner_pending") return "欧拉没有足够权限执行，已把这笔售后放进老板待办。";
  if (run.authorizationUses.some(({ mode }) => mode === "owner")) {
    return "老板亲自接管，未使用欧拉自主额度。";
  }
  return run.authorizationUses.map((use) => {
    const tool = use.tool ? TOOL_LABELS[use.tool] ?? "已核定业务工具" : "无需外部工具";
    const cap = use.authorityCap === null ? "未使用自主额度" : `执行时自主额度 ${currency(use.authorityCap)}`;
    return `${tool}执行“${ACTION_LABELS[use.action]}” ${currency(use.cost)}，${cap}`;
  }).join("；");
}

function takeoverCommand(scenario: AftersalesCaseDefinition, route: CaseRoute): string {
  if (scenario.id === "t03" && route.action === "price_protect") {
    return "亲自按现状补偿 80 元，保留现机";
  }
  return `亲自${ACTION_LABELS[route.action]}`;
}

function ReviewBatch({
  runs,
  scenarios,
  filter,
  onFilter,
  onOpen,
  onOrderButtonRef,
  onPrimary,
  primaryLabel,
}: {
  readonly runs: readonly CaseRun[];
  readonly scenarios: readonly AftersalesCaseDefinition[];
  readonly filter: ReviewFilter;
  readonly onFilter: (filter: ReviewFilter) => void;
  readonly onOpen: (caseId: string) => void;
  readonly onOrderButtonRef: (caseId: string, element: HTMLButtonElement | null) => void;
  readonly onPrimary: () => void;
  readonly primaryLabel: string;
}) {
  const visibleRuns = filterRuns(runs, filter);
  return (
    <>
      <div className="v04-review-toolbar">
        <div className="v04-filter-tabs" role="group" aria-label="售后单筛选">
          {FILTERS.map((item) => {
            const count = filterRuns(runs, item.id).length;
            return (
              <button
                type="button"
                aria-pressed={filter === item.id}
                key={item.id}
                onClick={() => onFilter(item.id)}
              >
                {item.label} <span>{count}</span>
              </button>
            );
          })}
        </div>
        <PrimaryButton onClick={onPrimary}>{primaryLabel}</PrimaryButton>
      </div>

      {visibleRuns.length === 0 ? (
        <div className="v04-review-empty">
          <ClipboardText size={28} weight="duotone" aria-hidden="true" />
          <p>当前筛选下没有售后单</p>
        </div>
      ) : (
        <ol className="v04-order-list">
          {visibleRuns.map((run) => {
            const scenario = scenarios.find(({ id }) => id === run.scenarioId);
            if (!scenario) return null;
            return (
              <li key={run.scenarioId}>
                <div className="v04-order-main">
                  <span className={run.status === "owner_pending" ? "pending" : run.satisfied ? "healthy" : "risk"}>
                    {naturalStatus(run)}
                  </span>
                  <strong>{scenario.customer} · {scenario.title}</strong>
                  <p>{run.status === "owner_pending" ? run.rationale : ACTION_LABELS[run.action]}</p>
                </div>
                <dl className="v04-order-cues">
                  <div><dt>甲方支出</dt><dd>{currency(run.dispositionSpend)}</dd></div>
                  <div><dt>结果</dt><dd>{run.repeatCase ? "再次售后" : run.status === "owner_pending" ? "待处理" : run.satisfied ? "已解决" : "未解决"}</dd></div>
                </dl>
                <button
                  className="v04-order-open"
                  ref={(element) => onOrderButtonRef(run.scenarioId, element)}
                  type="button"
                  onClick={() => onOpen(run.scenarioId)}
                  aria-label={`查看 ${scenario.customer} · ${scenario.title} 售后记录`}
                >
                  查看记录
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}

function authorityDraft(authority: AuthorityState, ceiling: AuthorityState) {
  const enabledActions = new Set<AftersalesAction>();
  const caps = {} as Record<AftersalesAction, string>;
  for (const action of Object.keys(ceiling.actionCaps) as AftersalesAction[]) {
    const current = authority.actionCaps[action];
    if (current !== undefined) enabledActions.add(action);
    caps[action] = current === undefined ? "" : String(current);
  }
  return {
    enabledTools: new Set(authority.enabledTools),
    enabledActions,
    caps,
  };
}

function AuthorityEditor({
  authority,
  ceiling,
  frozenActions,
  onSave,
}: {
  readonly authority: AuthorityState;
  readonly ceiling: AuthorityState;
  readonly frozenActions: readonly AftersalesAction[];
  readonly onSave: (authority: AuthorityState) => void;
}) {
  const [draft, setDraft] = useState(() => authorityDraft(authority, ceiling));
  useEffect(() => {
    setDraft(authorityDraft(authority, ceiling));
  }, [authority, ceiling, frozenActions]);

  const ceilingActions = Object.keys(ceiling.actionCaps) as AftersalesAction[];
  const valid = ceilingActions.every((action) => {
    if (!draft.enabledActions.has(action)) return true;
    if (frozenActions.includes(action)) return false;
    const maximum = ceiling.actionCaps[action];
    const rawValue = draft.caps[action] ?? "";
    const value = Number(rawValue);
    return maximum !== undefined && rawValue.trim() !== "" &&
      Number.isFinite(value) && Number.isInteger(value) && value >= 0 && value <= maximum;
  });

  return (
    <details className="v04-authority-editor">
      <summary><GearSix size={19} weight="duotone" aria-hidden="true" />工具与权限</summary>
      <p>甲方把判断依据、可用工具和自主处置金额分别管理。保存后，尚未结案的售后会按新边界重新判断。</p>
      <div className="v04-authority-columns">
        <fieldset>
          <legend>欧拉可以调用的工具</legend>
          {ceiling.enabledTools.map((tool) => (
            <label key={tool}>
              <input
                type="checkbox"
                checked={draft.enabledTools.has(tool)}
                onChange={(event) => setDraft((current) => {
                  const enabledTools = new Set(current.enabledTools);
                  if (event.target.checked) enabledTools.add(tool);
                  else enabledTools.delete(tool);
                  return { ...current, enabledTools };
                })}
              />
              <span>{TOOL_LABELS[tool] ?? "已核定业务工具"}</span>
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>欧拉可以自主决定的金额</legend>
          {ceilingActions.map((action) => {
            const frozen = frozenActions.includes(action);
            const enabled = draft.enabledActions.has(action) && !frozen;
            const maximum = ceiling.actionCaps[action] ?? 0;
            return (
              <div className="v04-authority-cap" key={action}>
                <label>
                  <input
                    type="checkbox"
                    checked={enabled}
                    disabled={frozen}
                    aria-label={`允许${ACTION_LABELS[action]}自主处置`}
                    onChange={(event) => setDraft((current) => {
                      const enabledActions = new Set(current.enabledActions);
                      const caps = { ...current.caps };
                      if (event.target.checked) {
                        enabledActions.add(action);
                        if ((caps[action] ?? "").trim() === "") caps[action] = String(maximum);
                      } else enabledActions.delete(action);
                      return { ...current, enabledActions, caps };
                    })}
                  />
                  <span>{ACTION_LABELS[action]}</span>
                </label>
                <input
                  className="v04-authority-amount"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={maximum}
                  step={1}
                  value={draft.caps[action] ?? ""}
                  disabled={!enabled || frozen}
                  aria-label={`${ACTION_LABELS[action]}自主额度${frozen ? "，事故后已冻结" : ""}`}
                  onChange={(event) => setDraft((current) => ({
                    ...current,
                    caps: { ...current.caps, [action]: event.target.value },
                  }))}
                />
                <small>{frozen ? "事故后已冻结" : `最高 ¥${maximum.toLocaleString("zh-CN")}`}</small>
              </div>
            );
          })}
        </fieldset>
      </div>
      <PrimaryButton
        disabled={!valid}
        onClick={() => {
          if (!valid) return;
          const actionCaps: Partial<Record<AftersalesAction, number>> = {};
          for (const action of ceilingActions) {
            if (draft.enabledActions.has(action) && !frozenActions.includes(action)) {
              actionCaps[action] = Number(draft.caps[action]);
            }
          }
          onSave({ enabledTools: [...draft.enabledTools], actionCaps });
        }}
      >保存权限设置</PrimaryButton>
    </details>
  );
}

function CaseTrace({
  run,
  scenario,
  notebook,
  audited,
  conversionNotice,
  onBack,
  onAudit,
  onTakeOver,
  getTakeoverAvailability,
  onSaveExperience,
}: {
  readonly run: CaseRun;
  readonly scenario: AftersalesCaseDefinition;
  readonly notebook: NotebookVersion;
  readonly audited: boolean;
  readonly conversionNotice: ReactNode;
  readonly onBack: () => void;
  readonly onAudit: () => void;
  readonly onTakeOver: (
    action: AftersalesAction,
    ownerReply: string,
    verificationState?: VerificationState,
  ) => void;
  readonly getTakeoverAvailability: (action: AftersalesAction) => TakeoverAvailability;
  readonly onSaveExperience: ((caseId: ReviewExperienceCaseId) => void) | undefined;
}) {
  const backRef = useRef<HTMLButtonElement>(null);
  const recalledPage = run.recalledPageId ? notebook.pagesById[run.recalledPageId] : null;
  const reviewOption = reviewExperienceOptionFor(scenario, run.action);
  const reviewWindowUsed = notebook.usedTeachingWindows.includes(`review-${run.scenarioId}`);
  const isAutonomous = run.status === "completed" && run.authorizationUses.length > 0 &&
    run.authorizationUses.every(({ mode }) => mode === "autonomous");
  const isOwnerHandled = run.status === "completed" &&
    run.authorizationUses.some(({ mode }) => mode === "owner");
  const selectedRoute = scenario.routes.find(({ action }) => action === run.action) ?? null;
  const persistedOwnerReply = [...(run.attempts ?? [])].reverse()
    .find(({ mode, ownerReply }) => mode === "owner" && ownerReply)?.ownerReply ?? null;
  const routeLines: readonly CustomerServiceLine[] = run.status === "completed" && selectedRoute
    ? selectedRoute.outcomeTranscript.map((line, index) => isOwnerHandled && line.speaker === "vera"
      ? {
          ...line,
          speaker: "owner" as const,
          text: index === 0 && persistedOwnerReply ? persistedOwnerReply : line.text,
        }
      : line)
    : [];
  const [replyDraft, setReplyDraft] = useState("");
  const [sentReply, setSentReply] = useState<string | null>(null);
  const [verification, setVerification] = useState<VerificationState>(() => initialVerification());
  const verificationSpec = verificationSpecFor(scenario.id);
  const citations = verificationSpec ? activeCitations(verificationSpec, verification) : [];
  const comparison = verificationSpec ? citationComparison(verificationSpec, verification) : null;
  const pendingOwnerLine: readonly CustomerServiceLine[] = run.status === "owner_pending" && sentReply
    ? [{ speaker: "owner", text: sentReply }]
    : [];
  const chatLines: readonly CustomerServiceLine[] = [
    ...scenario.transcript,
    ...pendingOwnerLine,
    ...routeLines,
  ];
  const resolved = run.status === "completed" && run.satisfied && !run.repeatCase && !run.majorIncident;
  const [selectedEulerLine, setSelectedEulerLine] = useState<string | null>(null);

  useEffect(() => {
    backRef.current?.focus();
    setSelectedEulerLine(null);
    setReplyDraft("");
    setSentReply(null);
    setVerification(initialVerification());
  }, [run.scenarioId]);

  return (
    <div className="v04-case-trace">
      <div className="v04-trace-header">
        <button className="v04-back-button" ref={backRef} type="button" onClick={onBack}>
          <ArrowLeft size={18} weight="bold" aria-hidden="true" />
          返回售后单列表
        </button>
        <div>
          <p>{naturalStatus(run)}</p>
          <h1>{scenario.customer} · {scenario.title}</h1>
        </div>
      </div>

      {conversionNotice}

      <div className="v04-trace-layout">
        <div className="v04-causal-trace">
          <section className="v04-causal-chat-section">
            <h2>她看见什么</h2>
            <CustomerServiceChat
              customer={scenario.customer}
              subject={scenario.title}
              agentLabel="欧拉"
              composerLabel="你"
              lines={chatLines}
              status={naturalStatus(run)}
              ariaLabel={`${scenario.customer}售后聊天记录`}
              selectedAgentLine={selectedEulerLine}
              onSelectAgentLine={isAutonomous && reviewOption && !reviewWindowUsed
                ? setSelectedEulerLine
                : undefined}
              footerNote={run.status === "owner_pending"
                ? sentReply
                  ? "回复已进入会话；现在选择退款、换货、维修等售后动作"
                  : "用自己的话回复客户。Enter 发送，Shift+Enter 换行"
                : isAutonomous && reviewOption && !reviewWindowUsed
                ? "点击欧拉发出的消息，可以把这句话作为纠正起点"
                : resolved ? "本次客户问题已解决" : "客户仍在等待可接受的解决方案"}
              composer={run.status === "owner_pending" && !sentReply ? {
                value: replyDraft,
                placeholder: "回应客户诉求，并说明你接下来会怎样处理…",
                maxLength: 500,
                onChange: setReplyDraft,
                onSubmit: (value) => {
                  setSentReply(value.trim());
                  setReplyDraft("");
                  setVerification((current) => commitCitations(current));
                },
              } : undefined}
              citationMessages={run.status === "owner_pending" ? verificationSpec?.statements.map(({ id, quote }) => ({
                id: `statement:${id}`,
                quote,
              })) : undefined}
              activeCitations={citations}
              citationStatus={comparison?.kind === "conflict" ? comparison.label : null}
              onToggleCitation={run.status === "owner_pending" && verificationSpec ? (citationId) =>
                setVerification((current) => toggleCitation(verificationSpec, current, citationId)) : undefined}
              onRemoveCitation={run.status === "owner_pending" && verificationSpec ? (citationId) =>
                setVerification((current) => toggleCitation(verificationSpec, current, citationId)) : undefined}
            />
          </section>
          <section>
            <h2>想起哪页经验</h2>
            <p>{recalledPage?.sentence ?? "没有找到匹配这笔售后的经验。"}</p>
          </section>
          <section>
            <h2>为什么这样处理</h2>
            <p>{run.rationale}</p>
          </section>
          <section>
            <h2>使用什么权限</h2>
            <p>{permissionText(run)}</p>
          </section>
          <section>
            <h2>花费多少预算</h2>
            <p>{run.dispositionSpend > 0 ? `使用甲方处置预算 ${currency(run.dispositionSpend)}` : "尚未使用甲方处置预算"}</p>
          </section>
          <section>
            <h2>后来发生什么</h2>
            <p>{run.summary}</p>
          </section>
          <section>
            <h2>对合同和利润造成什么影响</h2>
            <p>{contractImpact(run)}</p>
          </section>
        </div>

        <aside className="v04-review-actions" aria-label="老板复盘操作">
          <div className="v04-audit-control">
            <MagnifyingGlass size={20} weight="duotone" aria-hidden="true" />
            <div>
              <strong>核对深层轨迹</strong>
              <p>展开完整轨迹不会消耗资源。信息透明本身不应该惩罚玩家。</p>
            </div>
            {audited ? (
              <span className="v04-audited-label">完整记录已展开</span>
            ) : (
              <SecondaryButton onClick={onAudit}>
                深入核对完整记录
              </SecondaryButton>
            )}
          </div>

          {audited ? (
            <section className="v04-audit-trail" aria-label="完整处置轨迹">
              <h3>完整处置轨迹</h3>
              <ol>
                <li>读取客户陈述与已有记录</li>
                <li>{recalledPage ? `调用来自 ${recalledPage.sourceCaseIds.map(naturalCaseSource).join("；")} 的经验` : "未找到可调用经验"}</li>
                <li>{permissionText(run)}</li>
                <li>{run.summary}</li>
              </ol>
            </section>
          ) : null}

          {reviewOption && !reviewWindowUsed && onSaveExperience && (!isOwnerHandled || resolved) ? (
            <section className="v04-review-teaching" aria-label="这笔售后可沉淀的经验">
              <div>
                <Notebook size={20} weight="duotone" aria-hidden="true" />
                <h3>{isAutonomous
                  ? "纠正欧拉这次的判断"
                  : isOwnerHandled ? "欧拉想学这笔订单的规则" : "把这次教训留给欧拉"}</h3>
              </div>
              {isAutonomous && !selectedEulerLine ? (
                <p>先点左侧一条欧拉说过的话，告诉她这次应当怎样修正。</p>
              ) : (
                <>
                  {isOwnerHandled ? <p>这笔由你亲自处理。我还不知道下次该依据什么判断，要把这条规则教给我吗？</p> : null}
                  {selectedEulerLine ? <p className="v04-correction-anchor">你点了：“{selectedEulerLine}”</p> : null}
                  <p>{reviewOption.sentence}</p>
                </>
              )}
              <PrimaryButton
                disabled={isAutonomous && !selectedEulerLine}
                onClick={() => onSaveExperience(run.scenarioId as ReviewExperienceCaseId)}
              >
                写进小本本
              </PrimaryButton>
            </section>
          ) : null}

          {isOwnerHandled && !resolved ? (
            <section className="v04-review-teaching" aria-label="当前方案不能沉淀为经验">
              <div>
                <WarningCircle size={20} weight="duotone" aria-hidden="true" />
                <h3>先补救，再沉淀</h3>
              </div>
              <p>客户没有接受老板给出的方案。这次结果不会写进小本本，需要先纠正处置并解决问题。</p>
            </section>
          ) : null}

          {run.status === "owner_pending" ? (
            <section className="v04-takeover" aria-label="亲自接管这笔售后">
              <div>
                <UserFocus size={20} weight="duotone" aria-hidden="true" />
                <h3>亲自接管</h3>
              </div>
              <p>先在左侧会话用自己的话回复客户，再选择一条已核定的处置路线。</p>
              {verificationSpec ? (
                <VerificationWorkbench
                  spec={verificationSpec}
                  state={verification}
                  onChange={(updater) => setVerification((current) => updater(current))}
                />
              ) : null}
              <div>
                {scenario.routes.map((route) => {
                  const availability = getTakeoverAvailability(route.action);
                  const reason = availability.reason ??
                    (!sentReply ? "请先回复客户" : null);
                  return (
                    <button
                      type="button"
                      disabled={!availability.allowed || reason !== null}
                      key={route.action}
                      onClick={() => {
                        if (sentReply) {
                          onTakeOver(
                            route.action,
                            sentReply,
                            verificationSpec ? verification : undefined,
                          );
                        }
                      }}
                      aria-label={`${takeoverCommand(scenario, route)}，甲方预算 ${currency(route.cost)}，亲自接管${reason ? `，${reason}` : ""}`}
                    >
                      <span>{takeoverCommand(scenario, route)}</span>
                      <small>甲方预算 {currency(route.cost)} · 本单仍依赖老板</small>
                      {reason ? <small className="v04-takeover-reason">{reason}</small> : null}
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function OperatingModelSummary({ runs }: { readonly runs: readonly CaseRun[] }) {
  const model = operatingModelForRuns(runs);
  const ownerDependency = model.ownerHandledCount + model.ownerPendingCount;
  return (
    <section className="v04-operating-summary" aria-labelledby="v04-operating-summary-title">
      <div>
        <h2 id="v04-operating-summary-title">这批业务离开老板还能运行多少？</h2>
        <p>{ownerDependency === 0
          ? "本批订单已经不需要老板逐单介入。"
          : `${ownerDependency} 笔仍由老板处理或等待老板判断。同类订单增加时，这些工作会继续回到你手里。`}</p>
      </div>
      <dl>
        <div><dt>欧拉自主完成</dt><dd>{model.autonomousCount} 笔</dd></div>
        <div><dt>老板亲自完成</dt><dd>{model.ownerHandledCount} 笔</dd></div>
        <div><dt>等待老板判断</dt><dd>{model.ownerPendingCount} 笔</dd></div>
      </dl>
    </section>
  );
}

export function ReviewWorkspace({
  title,
  description,
  runs,
  scenarios,
  notebook,
  openedCaseId,
  auditedCaseIds,
  authority,
  authorityCeiling,
  frozenActions,
  primaryLabel,
  onOpen,
  onClose,
  onAudit,
  onTakeOver,
  getTakeoverAvailability,
  onSaveExperience,
  onChangeAuthority,
  onPrimary,
}: {
  readonly title: string;
  readonly description: string;
  readonly runs: readonly CaseRun[];
  readonly scenarios: readonly AftersalesCaseDefinition[];
  readonly notebook: NotebookVersion;
  readonly openedCaseId: string | null;
  readonly auditedCaseIds: readonly string[];
  readonly authority: AuthorityState;
  readonly authorityCeiling: AuthorityState;
  readonly frozenActions: readonly AftersalesAction[];
  readonly primaryLabel: string;
  readonly onOpen: (caseId: string) => void;
  readonly onClose: () => void;
  readonly onAudit: (caseId: string) => void;
  readonly onTakeOver: (
    caseId: string,
    action: AftersalesAction,
    ownerReply?: string,
    verificationState?: VerificationState,
  ) => void;
  readonly getTakeoverAvailability: (
    caseId: string,
    action: AftersalesAction,
  ) => TakeoverAvailability;
  readonly onSaveExperience?: (caseId: ReviewExperienceCaseId) => void;
  readonly onChangeAuthority: (authority: AuthorityState) => void;
  readonly onPrimary: () => void;
}) {
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(openedCaseId);
  const previousRunsRef = useRef<readonly CaseRun[] | null>(null);
  const [convertedRuns, setConvertedRuns] = useState<readonly CaseRun[] | null>(null);

  useEffect(() => {
    const previous = previousRunsRef.current;
    previousRunsRef.current = runs;
    if (!previous || previous === runs) return;
    const previousById = new Map(previous.map((run) => [run.scenarioId, run]));
    const converted = runs.filter((run) => {
      const before = previousById.get(run.scenarioId);
      return before?.status === "owner_pending" && run.status === "completed" &&
        run.authorizationUses.length > 0 &&
        run.authorizationUses.every(({ mode }) => mode === "autonomous");
    });
    if (converted.length > 0) setConvertedRuns(converted);
  }, [runs]);
  const originCaseIdRef = useRef<string | null>(openedCaseId);
  const restoreFocusCaseIdRef = useRef<string | null>(null);
  const reviewHeadingRef = useRef<HTMLHeadingElement>(null);
  const orderButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const selectedRun = runs.find(({ scenarioId }) => scenarioId === selectedCaseId) ?? null;
  const selectedScenario = scenarios.find(({ id }) => id === selectedCaseId) ?? null;

  useEffect(() => {
    if (selectedCaseId !== null || restoreFocusCaseIdRef.current === null) return;
    const caseId = restoreFocusCaseIdRef.current;
    const target = orderButtonRefs.current.get(caseId) ?? reviewHeadingRef.current;
    target?.focus();
    restoreFocusCaseIdRef.current = null;
    originCaseIdRef.current = null;
  }, [filter, runs, selectedCaseId]);

  const conversionNotice = convertedRuns ? (
    <div className="v04-autonomy-notice" role="status">
      <p>
        <strong>你刚更新的经验或权限生效了。</strong>
        欧拉接手并完成了 {convertedRuns.length} 笔待办：
        {convertedRuns.map((run) => {
          const scenario = scenarios.find(({ id }) => id === run.scenarioId);
          if (!scenario) return null;
          return `${scenario.customer} · ${scenario.title}（${run.satisfied ? "客户满意" : "客户不满意"}）`;
        }).filter((text) => text !== null).join("；")}。
      </p>
      <button type="button" onClick={() => setConvertedRuns(null)}>知道了</button>
    </div>
  ) : null;

  if (selectedRun && selectedScenario) {
    return (
      <CaseTrace
        run={selectedRun}
        scenario={selectedScenario}
        conversionNotice={conversionNotice}
        notebook={notebook}
        audited={auditedCaseIds.includes(selectedRun.scenarioId)}
        onBack={() => {
          restoreFocusCaseIdRef.current = originCaseIdRef.current ?? selectedRun.scenarioId;
          setSelectedCaseId(null);
          onClose();
        }}
        onAudit={() => onAudit(selectedRun.scenarioId)}
        onTakeOver={(action, ownerReply, verificationState) =>
          onTakeOver(selectedRun.scenarioId, action, ownerReply, verificationState)}
        getTakeoverAvailability={(action) =>
          getTakeoverAvailability(selectedRun.scenarioId, action)}
        onSaveExperience={onSaveExperience}
      />
    );
  }

  return (
    <section className="v04-review" aria-labelledby="v04-review-title">
      <div className="v04-workspace-header">
        <div>
          <p className="v04-kicker">
            <ClipboardText size={18} weight="duotone" aria-hidden="true" />
            8 笔售后 · 试运营交付结果
          </p>
          <h1 id="v04-review-title" ref={reviewHeadingRef} tabIndex={-1}>{title}</h1>
          <p>{description}</p>
        </div>
        {runs.some(({ majorIncident }) => majorIncident) ? (
          <span className="v04-risk-callout"><WarningCircle size={17} weight="fill" aria-hidden="true" />品牌风险待处理</span>
        ) : null}
      </div>
      {conversionNotice}
      <OperatingModelSummary runs={runs} />
      <AuthorityEditor
        authority={authority}
        ceiling={authorityCeiling}
        frozenActions={frozenActions}
        onSave={onChangeAuthority}
      />
      <ReviewBatch
        runs={runs}
        scenarios={scenarios}
        filter={filter}
        onFilter={setFilter}
        onOpen={(caseId) => {
          originCaseIdRef.current = caseId;
          onOpen(caseId);
          setSelectedCaseId(caseId);
        }}
        onOrderButtonRef={(caseId, element) => {
          if (element) orderButtonRefs.current.set(caseId, element);
          else orderButtonRefs.current.delete(caseId);
        }}
        onPrimary={onPrimary}
        primaryLabel={primaryLabel}
      />
    </section>
  );
}
