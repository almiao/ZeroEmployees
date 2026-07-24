import {
  BookOpen,
  Camera,
  Check,
  ChatCircleDots,
  ClockCountdown,
  FileText,
  IdentificationCard,
  MagnifyingGlass,
  Notebook,
  Package,
  PencilSimple,
  Quotes,
  Robot,
  Scroll,
  Truck,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import {
  SERVICE_MANUAL,
  clauseById,
  searchManual,
  supplementsForClause,
  type ManualClause,
} from "./manual";
import {
  askFollowUp,
  availableArtifacts,
  citeManualClause,
  openArtifact,
  openManualClause,
  toggleCitation,
  verificationOnTime,
  type CaseVerificationSpec,
  type VerificationState,
} from "./verification";
import type { EvidenceKind } from "./types";
import { CASE_MATERIAL_SECTIONS } from "./caseMaterials";
import { useWorkspaceAccess } from "./workspaceAccess";
import type { CaseSpec, EvidenceItem, MaterialComponent, OrderDetail } from "../caseSpec/types";
import { MaterialRenderer } from "../caseSpec/MaterialRenderer";
import { ArtifactTemplateViewer } from "../caseSpec/ArtifactTemplateViewer";
import {
  artifactTemplateBindingsForCase,
  templateViewLabel,
  templateBindingAppliesToOrder,
  type ArtifactTemplateContext,
  type ArtifactTemplateBinding,
  type ArtifactTemplateDescriptor,
} from "../caseSpec/artifactTemplates";

const ARTIFACT_ICONS: Readonly<Record<EvidenceKind, ComponentType<{ size?: number; weight?: "duotone" }>>> = {
  customer: FileText,
  order: Package,
  logistics: Truck,
  photo: Camera,
  device: IdentificationCard,
  account: Scroll,
  policy: Scroll,
};

function clauseSearchMatches(query: string): ReadonlySet<string> | null {
  if (!query.trim()) return null;
  return new Set(searchManual(query)
    .filter(({ kind }) => kind === "clause")
    .map(({ id }) => id));
}

export function ManualReader({
  state,
  onChange,
}: {
  readonly state?: VerificationState;
  readonly onChange?: (updater: (current: VerificationState) => VerificationState) => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedClauseId, setSelectedClauseId] = useState<string | null>(null);
  const matches = useMemo(() => clauseSearchMatches(query), [query]);
  const selectedClause = selectedClauseId ? clauseById(selectedClauseId) : null;
  const notices = selectedClause ? supplementsForClause(selectedClause.id) : [];

  const selectClause = (clause: ManualClause) => {
    setSelectedClauseId(clause.id);
    onChange?.((current) => openManualClause(current, clause.id));
  };

  return (
    <section className="v04-manual-reader" aria-label="凌讯售后服务手册">
      <header className="v04-manual-header">
        <div>
          <BookOpen size={18} weight="duotone" aria-hidden="true" />
          <span>凌讯科技</span>
        </div>
        <strong>售后服务手册</strong>
        <small>{SERVICE_MANUAL.version} · {SERVICE_MANUAL.effectiveDate} 生效</small>
      </header>

      <label className="v04-manual-search">
        <span className="v04-visually-hidden">搜索手册条款</span>
        <MagnifyingGlass size={15} aria-hidden="true" />
        <input
          type="search"
          value={query}
          placeholder="搜索：浸液、退货、3.1…"
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </label>

      <div className="v04-manual-layout">
        <nav className="v04-manual-index" aria-label="手册条款目录">
          {SERVICE_MANUAL.chapters.map((chapter) => {
            const clauses = chapter.clauses.filter(({ id }) => !matches || matches.has(id));
            if (!clauses.length) return null;
            return (
              <section key={chapter.id}>
                <h3>{chapter.title}</h3>
                {clauses.map((clause) => (
                  <button
                    type="button"
                    key={clause.id}
                    aria-current={selectedClauseId === clause.id ? "true" : undefined}
                    onClick={() => selectClause(clause)}
                  >
                    <span>{clause.id}</span>
                    {clause.title}
                    {state?.openedClauseIds.includes(clause.id)
                      ? <Check size={12} weight="bold" aria-label="已阅读" />
                      : null}
                  </button>
                ))}
              </section>
            );
          })}
          {matches?.size === 0 ? <p>没有匹配条款，换个关键词试试。</p> : null}
        </nav>

        <article className="v04-manual-clause" aria-live="polite">
          {selectedClause ? (
            <>
              <span>条款 {selectedClause.id}</span>
              <h3>{selectedClause.title}</h3>
              <p>{selectedClause.text}</p>
              {notices.map((notice) => (
                <aside key={notice.id}>
                  <strong>{notice.title}</strong>
                  <p>{notice.text}</p>
                </aside>
              ))}
              {state && onChange ? (
                <button
                  type="button"
                  className="v04-manual-cite"
                  disabled={state.citedClauseIds.includes(selectedClause.id)}
                  onClick={() => onChange((current) => citeManualClause(current, selectedClause.id))}
                >
                  <Quotes size={14} weight="bold" aria-hidden="true" />
                  {state.citedClauseIds.includes(selectedClause.id)
                    ? "已作为本单依据"
                    : `引用条款 ${selectedClause.id}`}
                </button>
              ) : null}
            </>
          ) : (
            <div className="v04-manual-empty">
              <BookOpen size={24} weight="duotone" aria-hidden="true" />
              <strong>先找判断依据</strong>
              <p>搜索或从目录打开具体条款；深单处置必须引用条款。</p>
            </div>
          )}
        </article>
      </div>

      <details className="v04-manual-appendix">
        <summary>附录 · 型号档案与补充通知</summary>
        <div>
          {SERVICE_MANUAL.models.map((model) => (
            <article key={model.modelId}>
              <strong>{model.name} · {model.serialPrefix} 序列号</strong>
              <p>标配：{model.standardItems.map(({ name, reshipPrice }) =>
                reshipPrice === null ? name : `${name}（¥${reshipPrice}）`).join("、")}</p>
              <p>{model.deadPixelStandard}</p>
              {model.advisories.map((advisory) => (
                <p key={advisory.id}><b>{advisory.title}：</b>{advisory.text}</p>
              ))}
            </article>
          ))}
          {SERVICE_MANUAL.supplements.map((notice) => (
            <article key={notice.id}>
              <strong>{notice.title}</strong>
              <p>{notice.text}</p>
            </article>
          ))}
        </div>
      </details>
    </section>
  );
}

export interface WorkbenchSuggestedReply {
  readonly reply: string;
  readonly purpose: string;
}

export type WorkbenchTab = "assistant" | "customer_info" | "service_history" | "order_info" | "logistics_info" | "operations" | "service_manual" | "product_manual";

const TEMPLATE_TAB_BY_COMPONENT: Readonly<Record<MaterialComponent, WorkbenchTab>> = {
  order_detail: "order_info",
  product_page: "product_manual",
  firmware_update: "service_history",
  reship_ticket: "order_info",
  repair_report: "service_history",
  logistics: "logistics_info",
  account_devices: "customer_info",
  device_screen: "service_history",
  price_protection: "order_info",
  telemetry: "service_history",
  diagnostic_report: "service_history",
  enterprise_console: "service_history",
  service_advisory: "service_manual",
  livestream: "service_history",
};

function formatOrderPrice(amount: number | null) {
  if (amount === null) return "源材料未提供";
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    minimumFractionDigits: 2,
  }).format(amount);
}

function StructuredOrderSummary({
  order,
  index,
  count,
  onOpenArtifact,
  onOpenProductPage,
  onOpenMobileOrder,
}: {
  readonly order: OrderDetail;
  readonly index: number;
  readonly count: number;
  readonly onOpenArtifact?: () => void;
  readonly onOpenProductPage?: () => void;
  readonly onOpenMobileOrder?: () => void;
}) {
  const itemDetail = [order.sku, order.color, order.serial].filter(Boolean).join(" · ");
  return (
    <section className="v04-commerce-order" aria-label={count > 1 ? `电商订单摘要 ${index + 1}` : "电商订单摘要"}>
      <header>
        <div><span>{count > 1 ? `关联订单 ${index + 1}` : "订单编号"}</span><strong>{order.orderNo}</strong></div>
        <b>{order.status ?? "状态待更新"}</b>
      </header>
      <dl>
        <div><dt>下单时间</dt><dd>{order.orderedAt ?? "待更新"}</dd></div>
        <div><dt>支付方式</dt><dd>{order.payment ?? "待更新"}</dd></div>
        <div><dt>实付金额</dt><dd>{formatOrderPrice(order.price)}</dd></div>
      </dl>
      <div className="v04-commerce-order-item">
        <Package size={18} weight="duotone" aria-hidden="true" />
        <span>
          <strong>{order.productName}</strong>
          <small>{itemDetail || order.kit || "数量 ×1 · 售后数量 ×1"}</small>
        </span>
      </div>
      <div className="v04-commerce-order-actions">
        {onOpenArtifact ? <button type="button" onClick={onOpenArtifact}>打开原始订单</button> : null}
        {onOpenProductPage ? <button type="button" onClick={onOpenProductPage}>查看商品页</button> : null}
        {onOpenMobileOrder ? <button type="button" onClick={onOpenMobileOrder}>查看移动端订单</button> : null}
      </div>
    </section>
  );
}

/** 把 CaseSpec 案卷资料（按 kind 归入当前资料分区）渲染进现有工作台栏目。 */
function CaseDossierRecords({ caseSpec, kinds, openedEvidenceIds, onOpenEvidence }: {
  readonly caseSpec: CaseSpec;
  readonly kinds: readonly string[];
  readonly openedEvidenceIds: readonly string[];
  readonly onOpenEvidence: (evidenceId: string) => void;
}) {
  const items = caseSpec.evidence.filter((item: EvidenceItem) => kinds.includes(item.kind ?? "order"));
  if (!items.length) return null;
  return (
    <section className="v06-casespec-dossier" aria-label="案卷资料">
      {items.map((item) => (
        <details
          key={item.id}
          className="case-evidence-item"
          onToggle={(event) => {
            if (event.currentTarget.open && !openedEvidenceIds.includes(item.id)) onOpenEvidence(item.id);
          }}
        >
          <summary>
            <FileText size={16} weight="duotone" aria-hidden="true" />
            <span><strong>{item.id}</strong>{item.source}</span>
          </summary>
          <div className="case-evidence-body">
            <p>{item.content}</p>
            {item.material ? <MaterialRenderer material={item.material} orders={caseSpec.orders} /> : null}
          </div>
        </details>
      ))}
    </section>
  );
}

export function VerificationWorkbench({
  spec,
  caseSpec,
  state,
  onChange,
  orderOperations = [],
  onExecuteOperation,
  executeOperationDisabled = true,
  onUseSuggestedReply,
  onDirectSuggestedReply,
  directSuggestedReplyDisabled = false,
  onRegenerateSuggestedReply,
  suggestedReplies: providedSuggestedReplies,
  allowAuthoredCustomerFollowUps = true,
  assistantSummary,
  activeTab: controlledActiveTab,
  onActiveTabChange,
}: {
  readonly spec?: CaseVerificationSpec;
  readonly caseSpec: CaseSpec;
  readonly state: VerificationState;
  readonly onChange: (updater: (current: VerificationState) => VerificationState) => void;
  readonly orderOperations?: readonly {
    readonly id: string;
    readonly label: string;
    readonly description: string;
    readonly costLabel: string;
    readonly disabled: boolean;
    readonly selected: boolean;
    readonly onSelect: () => void;
  }[];
  readonly onExecuteOperation?: () => void;
  readonly executeOperationDisabled?: boolean;
  readonly onUseSuggestedReply?: (reply: string) => void;
  readonly onDirectSuggestedReply?: (reply: string) => void;
  readonly directSuggestedReplyDisabled?: boolean;
  readonly onRegenerateSuggestedReply?: (reply: string, feedback: string) => void;
  readonly suggestedReplies?: readonly WorkbenchSuggestedReply[];
  readonly allowAuthoredCustomerFollowUps?: boolean;
  readonly assistantSummary?: ReactNode;
  readonly activeTab?: WorkbenchTab;
  readonly onActiveTabChange?: (tab: WorkbenchTab) => void;
}) {
  const workspaceAccess = useWorkspaceAccess();
  const [manualOpen, setManualOpen] = useState(false);
  const [internalActiveTab, setInternalActiveTab] = useState<WorkbenchTab>("assistant");
  const activeTab = controlledActiveTab ?? internalActiveTab;
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(null);
  const [replyFeedback, setReplyFeedback] = useState<Readonly<Record<string, "helpful" | "problem">>>({});
  const [replyCorrections, setReplyCorrections] = useState<Readonly<Record<string, string>>>({});
  const [submittedCorrections, setSubmittedCorrections] = useState<readonly string[]>([]);
  const [problemReply, setProblemReply] = useState<WorkbenchSuggestedReply | null>(null);
  const [problemFeedback, setProblemFeedback] = useState("");
  const [openTemplate, setOpenTemplate] = useState<{
    readonly template: ArtifactTemplateDescriptor;
    readonly context: ArtifactTemplateContext;
  } | null>(null);
  const manualTriggerRef = useRef<HTMLButtonElement>(null);
  const manualDrawerRef = useRef<HTMLElement>(null);
  const manualCloseRef = useRef<HTMLButtonElement>(null);
  const selectedOperationRef = useRef<HTMLButtonElement>(null);
  const selectTab = (tab: WorkbenchTab) => {
    if (controlledActiveTab === undefined) setInternalActiveTab(tab);
    onActiveTabChange?.(tab);
  };
  const visibleArtifacts = spec ? availableArtifacts(spec, state) : [];
  const openedArtifacts = visibleArtifacts.filter(({ id }) => state.openedArtifactIds.includes(id));
  const activeMaterialSection = activeTab === "assistant" || activeTab === "operations" || activeTab === "product_manual"
    ? null
    : CASE_MATERIAL_SECTIONS.find(({ id }) => id === activeTab) ?? null;
  const activeSectionArtifacts = activeMaterialSection
    ? visibleArtifacts.filter(({ kind }) => activeMaterialSection.kinds.includes(kind))
    : [];
  const activeSectionEvidence = activeMaterialSection
    ? caseSpec.evidence.filter(({ kind }) => activeMaterialSection.kinds.includes(kind ?? "order"))
    : [];
  const selectedArtifact = openedArtifacts.find(({ id }) => id === selectedArtifactId) ?? null;
  const displayedArtifact = selectedArtifact && activeSectionArtifacts.some(({ id }) => id === selectedArtifact.id)
    ? selectedArtifact
    : activeSectionArtifacts[0] ?? null;
  const orderArtifact = visibleArtifacts.find(({ kind }) => kind === "order") ?? null;
  const signedAt = orderArtifact?.fields.find(({ label }) => label.includes("签收"))?.value ?? "待更新";
  const orderNumber = orderArtifact?.source.match(/\d{5,}/)?.[0] ?? caseSpec.orders[0].orderNo;
  const orderItem = orderArtifact?.fields.find(({ label }) => /商品|规格|套装/.test(label))?.value ?? "凌讯产品售后订单";
  const caseSeed = [...caseSpec.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const orderAmount = 2999 + (caseSeed % 16) * 100;
  const orderDay = 10 + (caseSeed % 9);
  const orderHour = 9 + (caseSeed % 11);
  const customerFollowUps = allowAuthoredCustomerFollowUps
    ? (spec?.followUps ?? []).filter(({ target }) => target === "customer")
    : [];
  const contextualFollowUps = (spec?.followUps ?? []).filter(({ target }) =>
    activeTab === "logistics_info"
        ? target === "logistics"
        : activeTab === "order_info" && (target === "warehouse" || target === "service_center"));
  const orders = caseSpec.orders;
  const templateBindings = artifactTemplateBindingsForCase(caseSpec);
  const activeTemplateBindings = templateBindings.filter(({ material }) =>
    !caseSpec.evidence.some((evidence) => evidence.material === material) &&
    TEMPLATE_TAB_BY_COMPONENT[material.component] === activeTab &&
    material.component !== "order_detail" && material.component !== "product_page");
  const bindingForOrder = (
    order: OrderDetail,
    predicate: (binding: ArtifactTemplateBinding) => boolean,
  ) => templateBindings.find((binding) => predicate(binding) && templateBindingAppliesToOrder(binding, order));

  useEffect(() => {
    if (!manualOpen) return;
    const trigger = manualTriggerRef.current;
    const drawer = manualDrawerRef.current;
    manualCloseRef.current?.focus();

    const focusableElements = () => {
      if (!drawer) return [];
      return [...drawer.querySelectorAll<HTMLElement>(
        "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
      )];
    };

    const containFocus = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setManualOpen(false);
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = focusableElements();
      if (focusable.length === 0) {
        event.preventDefault();
        drawer?.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (focusable.length === 1 || !drawer?.contains(active)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", containFocus);
    return () => {
      document.removeEventListener("keydown", containFocus);
      trigger?.focus();
    };
  }, [manualOpen]);

  const selectedOperationId = orderOperations.find(({ selected }) => selected)?.id ?? null;
  useEffect(() => {
    if (activeTab !== "operations" || !selectedOperationId) return;
    const selectedButton = selectedOperationRef.current;
    if (typeof selectedButton?.scrollIntoView === "function") selectedButton.scrollIntoView({ block: "nearest" });
    selectedButton?.focus({ preventScroll: true });
  }, [activeTab, selectedOperationId]);

  const onTime = spec ? verificationOnTime(spec, state) : true;
  const defaultSuggestedReplies: readonly WorkbenchSuggestedReply[] = [
    {
      reply: "收到，我先核对这笔订单和现有材料，再给您明确的处理方案。",
      purpose: "先确认已经收到客户诉求，避免直接承诺结果。",
    },
    ...(allowAuthoredCustomerFollowUps ? spec?.followUps ?? [] : [])
      .filter(({ target }) => target === "customer")
      .map(({ label }) => ({
        reply: `${label.replace(/^请客户/, "麻烦您")}，这样我可以继续为您核实。`,
        purpose: "当前材料不足以完成判断，只索取本次判断必需的信息。",
      })),
  ];
  const suggestedReplies = providedSuggestedReplies ?? defaultSuggestedReplies;

  return (
    <section className="v04-verify-workbench" aria-label="调查与资料">
      <nav className="v04-backoffice-tabs" aria-label="公司后台栏目" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "assistant"}
          onClick={() => selectTab("assistant")}
        >
          <Robot size={15} weight="duotone" aria-hidden="true" />
          欧拉助手
        </button>
        {CASE_MATERIAL_SECTIONS.map((section) => {
          const count = section.id === "operations"
            ? orderOperations.length
            : section.id === "product_manual"
              ? SERVICE_MANUAL.models.length
              : section.id === "service_manual"
                ? Math.max(1, caseSpec.evidence.filter(({ kind }) => section.kinds.includes(kind ?? "order")).length)
                : caseSpec.evidence.filter(({ kind }) => section.kinds.includes(kind ?? "order")).length;
          return (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === section.id}
              key={section.id}
              onClick={() => selectTab(section.id)}
            >
              {section.label}
              <small>{count}</small>
            </button>
          );
        })}
      </nav>

      <div className="v04-backoffice-tab-panel" role="tabpanel">
        {activeTab === "assistant" ? (
          <section className="v04-assistant-workbench" aria-labelledby="v04-assistant-workbench-title">
            <div className="v04-assistant-heading">
              <div>
                <h2 id="v04-assistant-workbench-title">欧拉助手</h2>
                <p>推荐可直接发送给客户的表达，也保留必要的调查工具。</p>
              </div>
              {workspaceAccess ? (
                <button
                  ref={workspaceAccess.notebookTriggerRef}
                  type="button"
                  className="v04-assistant-notebook-button"
                  onClick={workspaceAccess.onToggleNotebook}
                  aria-expanded={workspaceAccess.notebookOpen}
                  aria-controls="v04-notebook-drawer"
                >
                  <Notebook size={16} weight="duotone" aria-hidden="true" />
                  欧拉的小本本
                  {workspaceAccess.stalePageCount > 0 ? <span>{workspaceAccess.stalePageCount}</span> : null}
                </button>
              ) : null}
            </div>

            {assistantSummary}

            <section className="v04-suggested-replies" aria-label="欧拉推荐回复">
              <h3><ChatCircleDots size={15} weight="duotone" aria-hidden="true" />推荐回复</h3>
              <div>
                {suggestedReplies.map((reply, index) => (
                  <article key={reply.reply} className="v04-recommendation-card">
                    <div className="v04-recommendation-copy">
                      <p>{reply.reply}</p>
                      <details>
                        <summary>推荐原因与判断路径</summary>
                        <ol>
                          <li>{reply.purpose}</li>
                          <li>{index === 0 ? "说明下一步会核对订单与材料，让客户知道正在推进。" : "只索取本次判断必需的信息，减少重复举证。"}</li>
                          <li>保留最终处置空间，核实后再给出明确方案。</li>
                        </ol>
                      </details>
                    </div>
                    <div className="v04-recommendation-actions">
                      {onDirectSuggestedReply ? (
                        <button
                          type="button"
                          disabled={directSuggestedReplyDisabled}
                          onClick={() => onDirectSuggestedReply(reply.reply)}
                        >直接回复</button>
                      ) : onUseSuggestedReply ? (
                        <button type="button" onClick={() => onUseSuggestedReply(reply.reply)}>填入输入框</button>
                      ) : null}
                      {onDirectSuggestedReply && onUseSuggestedReply ? (
                        <button
                          type="button"
                          className="v04-icon-button v04-recommendation-icon-action"
                          onClick={() => onUseSuggestedReply(reply.reply)}
                          aria-label="编辑回复"
                          title="编辑回复"
                        >
                          <PencilSimple size={16} weight="bold" aria-hidden="true" />
                        </button>
                      ) : null}
                      {onRegenerateSuggestedReply ? (
                        <button
                          type="button"
                          className="v04-icon-button v04-recommendation-icon-action"
                          onClick={() => {
                            setProblemReply(reply);
                            setProblemFeedback("");
                          }}
                          aria-label="指出这条回复有问题"
                          title="指出这条回复有问题"
                        >
                          <WarningCircle size={16} weight="bold" aria-hidden="true" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-pressed={replyFeedback[reply.reply] === "helpful"}
                          onClick={() => setReplyFeedback((current) => ({ ...current, [reply.reply]: "helpful" }))}
                        >推荐合适</button>
                      )}
                      {!onRegenerateSuggestedReply ? (
                        <button
                          type="button"
                          aria-pressed={replyFeedback[reply.reply] === "problem"}
                          onClick={() => setReplyFeedback((current) => ({ ...current, [reply.reply]: "problem" }))}
                        >有问题</button>
                      ) : null}
                    </div>
                    {replyFeedback[reply.reply] === "problem" ? (
                      <div className="v04-recommendation-correction">
                        <label>
                          <span>告诉欧拉哪里判断错了，以及下次应该怎么改</span>
                          <textarea
                            value={replyCorrections[reply.reply] ?? ""}
                            onChange={(event) => {
                              const value = event.currentTarget.value;
                              setReplyCorrections((current) => ({ ...current, [reply.reply]: value }));
                            }}
                            placeholder="例如：已经有完整开箱照，不要再次让客户重复举证；先引用现有照片。"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={!(replyCorrections[reply.reply] ?? "").trim()}
                          onClick={() => setSubmittedCorrections((current) => current.includes(reply.reply) ? current : [...current, reply.reply])}
                        >提交给欧拉</button>
                        {submittedCorrections.includes(reply.reply) ? <span role="status">欧拉已记录这条修正</span> : null}
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            </section>

            {customerFollowUps.length ? (
              <section className="v04-context-actions" aria-label="补充沟通建议">
                <h3>补充沟通建议</h3>
                <div>{customerFollowUps.map((followUp) => {
                  const asked = state.askedFollowUpIds.includes(followUp.id);
                  return <button type="button" key={followUp.id} disabled={asked} onClick={() => spec && onChange((current) => askFollowUp(spec, current, followUp.id))}>
                    <span>{followUp.label}</span><small>{asked ? "已完成" : "发起沟通"}</small>
                  </button>;
                })}</div>
              </section>
            ) : null}

            <div className="v04-assistant-status">
              <span>
                欧拉可读取 {caseSpec.evidence.length} 份资料
              </span>
              <span className={onTime ? "" : "late"}>
                <ClockCountdown size={14} weight="duotone" aria-hidden="true" />
                {state.responseTurns > 0
                  ? `调查往返 ${state.responseTurns} 次${onTime ? "" : "，响应偏慢"}`
                  : "尚未发起额外调查"}
              </span>
            </div>

            {state.askedFollowUpIds.length ? (
              <div className="v04-assistant-results" aria-label="调查返回">
                {state.askedFollowUpIds.map((followUpId) => {
                  const followUp = spec?.followUps?.find(({ id }) => id === followUpId);
                  if (!followUp) return null;
                  const sourceStatement = spec?.statements.find(({ followUpIds }) => followUpIds.includes(followUp.id));
                  return (
                    <article className="v04-verify-interview-result" key={followUp.id}>
                      <strong>{followUp.target === "customer" ? `${sourceStatement?.speaker ?? "客户"}回应` : "调查返回"}</strong>
                      <p>{followUp.response}</p>
                      {followUp.revisedStatement ? <blockquote>修正后的陈述：{followUp.revisedStatement}</blockquote> : null}
                    </article>
                  );
                })}
              </div>
            ) : null}

            {state.lastResponse ? (
              <p className="v04-verify-response neutral" role="status">{state.lastResponse}</p>
            ) : null}
          </section>
        ) : activeTab === "operations" ? (
          <section className="v04-order-operations" aria-labelledby="v04-order-operations-title">
            <header>
              <div>
                <h2 id="v04-order-operations-title">订单操作</h2>
                <p>固定业务动作。选择后将按对应预算直接执行。</p>
              </div>
              <span>{orderOperations.length} 项操作</span>
            </header>
            {orderOperations.length ? (
              <div className="v04-order-operation-list" role="group" aria-label="选择售后动作">
                {orderOperations.map((operation) => (
                  <button
                    type="button"
                    key={operation.id}
                    ref={operation.selected ? selectedOperationRef : undefined}
                    disabled={operation.disabled}
                    aria-pressed={operation.selected}
                    aria-label={`${operation.label}，${operation.costLabel}`}
                    onClick={operation.onSelect}
                  >
                    <span><strong>{operation.label}</strong><small>{operation.description}</small></span>
                    <b>{operation.costLabel}</b>
                    {operation.selected ? <Check size={15} weight="bold" aria-label="已选择" /> : null}
                  </button>
                ))}
              </div>
            ) : <p className="v04-verify-empty">当前订单暂无可执行操作。</p>}
            {onExecuteOperation ? (
              <div className="v04-order-operation-submit">
                <span>选择一项可用操作</span>
                <button type="button" disabled={executeOperationDisabled} onClick={onExecuteOperation}>
                  <Check size={16} weight="bold" aria-hidden="true" />
                  确认并执行
                </button>
              </div>
            ) : null}
          </section>
        ) : activeTab === "product_manual" ? (
          <section className="v04-product-manual" aria-labelledby="v04-product-manual-title">
            <header>
              <div>
                <h2 id="v04-product-manual-title">产品手册</h2>
                <p>查看型号标配、序列号规则与当前产品公告。</p>
              </div>
              <span>{SERVICE_MANUAL.models.length} 个型号</span>
            </header>
            <div className="v04-product-manual-list">
              {SERVICE_MANUAL.models.map((model) => {
                const productBinding = templateBindings.find((binding) =>
                  binding.material.component === "product_page" &&
                  (binding.template.manualModelId === model.modelId || binding.material.data.manualModelId === model.modelId));
                const productOrder = productBinding
                  ? orders?.find((order) => templateBindingAppliesToOrder(productBinding, order))
                  : undefined;
                return <article key={model.modelId}>
                  <header>
                    <IdentificationCard size={18} weight="duotone" aria-hidden="true" />
                    <div><strong>{model.name}</strong><small>序列号前缀 {model.serialPrefix}</small></div>
                  </header>
                  <dl>
                    <div><dt>标准包装</dt><dd>{model.standardItems.map(({ name }) => name).join("、")}</dd></div>
                    <div><dt>屏幕标准</dt><dd>{model.deadPixelStandard}</dd></div>
                  </dl>
                  {model.advisories.map((advisory) => (
                    <aside key={advisory.id}><strong>{advisory.title}</strong><p>{advisory.text}</p></aside>
                  ))}
                  {productBinding && productOrder ? (
                    <button
                      type="button"
                      className="v06-template-entry"
                      onClick={() => setOpenTemplate({
                        template: productBinding.template,
                        context: { order: productOrder, initialView: productBinding.material.initialView, data: productBinding.material.data },
                      })}
                    >查看{productBinding.template.title}</button>
                  ) : null}
                </article>
              })}
            </div>
          </section>
        ) : activeMaterialSection ? (
          <section className="v04-material-browser" aria-labelledby={`v04-material-${activeMaterialSection.id}`}>
            <header>
              <div>
                <h2 id={`v04-material-${activeMaterialSection.id}`}>{activeMaterialSection.label}</h2>
                <p>只展示来源和原始字段，不预判哪条记录更可信。</p>
              </div>
              <span>{activeSectionEvidence.length} 份案卷资料</span>
            </header>
            <CaseDossierRecords
              caseSpec={caseSpec}
              kinds={activeMaterialSection.kinds}
              openedEvidenceIds={state.openedArtifactIds}
              onOpenEvidence={(evidenceId) => onChange((current) => openArtifact(current, evidenceId))}
            />
            {activeTemplateBindings.length ? (
              <section className="v06-case-template-list" aria-label={`${activeMaterialSection.label}关联页面`}>
                {activeTemplateBindings.map((binding, index) => {
                  const bindingOrder = orders?.find((order) => templateBindingAppliesToOrder(binding, order)) ?? orders?.[0];
                  return <button
                    type="button"
                    key={`${binding.template.id}-${binding.material.initialView ?? index}`}
                    onClick={() => setOpenTemplate({
                      template: binding.template,
                      context: { order: bindingOrder, initialView: binding.material.initialView, data: binding.material.data },
                    })}
                  >
                    <span>{binding.template.title}</span>
                    <strong>{templateViewLabel(binding.material.initialView)}</strong>
                  </button>;
                })}
              </section>
            ) : null}
            {activeMaterialSection.id === "service_manual" ? (
              <button
                ref={manualTriggerRef}
                type="button"
                className="v04-policy-manual-entry"
                aria-label="服务手册"
                aria-expanded={manualOpen}
                aria-controls="v04-case-manual-drawer"
                onClick={() => setManualOpen(true)}
              >
                <BookOpen size={18} weight="duotone" aria-hidden="true" />
                <span><strong>凌讯售后服务手册</strong><small>{SERVICE_MANUAL.version} · 当前生效版本</small></span>
                <span>查看手册</span>
              </button>
            ) : null}
            {activeMaterialSection.id === "customer_info" ? (
              <div className="v04-customer-sections">
                <section>
                  <h3>基本信息</h3>
                  <dl className="v04-customer-profile" aria-label="客户基本信息">
                    <div><dt>客户姓名</dt><dd>{caseSpec.card.customer}</dd></div>
                    <div><dt>当前联系渠道</dt><dd>售后在线会话</dd></div>
                    <div><dt>客户身份</dt><dd>订单购买人</dd></div>
                  </dl>
                </section>
              </div>
            ) : null}
            {activeMaterialSection.id === "service_history" ? (
              <section className="v04-service-history" aria-label="历史沟通与服务记录">
                <h3>沟通与服务记录</h3>
                <p>{activeSectionEvidence.length
                  ? "本案附有沟通或服务记录，可在上方展开查看原始资料。"
                  : "本案未附沟通或历史服务记录。"}</p>
              </section>
            ) : null}
            {activeMaterialSection.id === "order_info" ? (
              orders ? orders.map((order, index) => {
                const productBinding = bindingForOrder(order, ({ material }) => material.component === "product_page");
                const mobileOrderBinding = bindingForOrder(order, ({ material }) => material.component === "order_detail");
                return <StructuredOrderSummary
                    key={order.orderNo}
                    order={order}
                    index={index}
                    count={orders.length}
                    onOpenArtifact={orderArtifact ? () => {
                      setSelectedArtifactId(orderArtifact.id);
                      onChange((current) => openArtifact(current, orderArtifact.id));
                    } : undefined}
                    onOpenProductPage={productBinding ? () => setOpenTemplate({
                      template: productBinding.template,
                      context: { order, initialView: productBinding.material.initialView, data: productBinding.material.data },
                    }) : undefined}
                    onOpenMobileOrder={mobileOrderBinding ? () => setOpenTemplate({
                      template: mobileOrderBinding.template,
                      context: { order, initialView: mobileOrderBinding.material.initialView ?? "order", data: mobileOrderBinding.material.data },
                    }) : undefined}
                  />;
              }) : (
                <section className="v04-commerce-order" aria-label="电商订单摘要">
                  <header><div><span>订单编号</span><strong>{orderNumber}</strong></div><b>已支付</b></header>
                  <dl>
                    <div><dt>下单时间</dt><dd>2026-07-{String(orderDay).padStart(2, "0")} {String(orderHour).padStart(2, "0")}:18</dd></div>
                    <div><dt>付款时间</dt><dd>2026-07-{String(orderDay).padStart(2, "0")} {String(orderHour).padStart(2, "0")}:19</dd></div>
                    <div><dt>实付金额</dt><dd>¥{orderAmount.toLocaleString("zh-CN")}.00</dd></div>
                  </dl>
                  <div className="v04-commerce-order-item"><Package size={18} weight="duotone" aria-hidden="true" /><span><strong>{orderItem}</strong><small>数量 ×1 · 售后数量 ×1</small></span></div>
                  {orderArtifact ? <button type="button" onClick={() => {
                    setSelectedArtifactId(orderArtifact.id);
                    onChange((current) => openArtifact(current, orderArtifact.id));
                  }}>打开原始订单</button> : null}
                </section>
              )
            ) : null}
            {activeMaterialSection.id === "logistics_info" && spec ? (
              <section className="v04-logistics-card" aria-label="物流详情">
                <header><div><span>承运商</span><strong>顺丰速运</strong></div><code>SF{String(caseSeed).padStart(10, "0")}</code></header>
                <ol>
                  <li><time>07-{String(orderDay + 1).padStart(2, "0")} 11:20</time><div><strong>商家已发货</strong><p>商品已由仓库复核并交承运商揽收。</p></div></li>
                  <li><time>07-{String(orderDay + 2).padStart(2, "0")} 07:54</time><div><strong>运输中</strong><p>包裹已到达收件城市配送站点。</p></div></li>
                  <li><time>{signedAt}</time><div><strong>已签收</strong><p>签收节点以承运商原始记录为准。</p></div></li>
                </ol>
              </section>
            ) : null}
            {contextualFollowUps.length ? (
              <section className="v04-context-actions" aria-label={`${activeMaterialSection.label}查询`}>
                <h3>后台查询</h3>
                <div>{contextualFollowUps.map((followUp) => {
                  const asked = state.askedFollowUpIds.includes(followUp.id);
                  return <button type="button" key={followUp.id} disabled={asked} onClick={() => spec && onChange((current) => askFollowUp(spec, current, followUp.id))}>
                    <span>{followUp.label}</span><small>{asked ? "已完成" : "执行查询"}</small>
                  </button>;
                })}</div>
              </section>
            ) : null}
            {activeSectionArtifacts.length ? <div className="v04-material-browser-layout">
              <div className="v04-material-record-list" role="group" aria-label={`${activeMaterialSection.label}记录`}>
                {activeSectionArtifacts.map((artifact) => {
                  const Icon = ARTIFACT_ICONS[artifact.kind];
                  const opened = state.openedArtifactIds.includes(artifact.id);
                  return (
                    <button
                      type="button"
                      key={artifact.id}
                      className={displayedArtifact?.id === artifact.id ? "active" : ""}
                      aria-pressed={displayedArtifact?.id === artifact.id}
                      onClick={() => {
                        setSelectedArtifactId(artifact.id);
                        onChange((current) => openArtifact(current, artifact.id));
                      }}
                    >
                      <Icon size={16} weight="duotone" aria-hidden="true" />
                      <span><strong>{artifact.source}</strong><small>{opened ? "已查看" : "打开原始记录"}</small></span>
                      {opened ? <Check size={13} weight="bold" aria-label="已查看" /> : null}
                    </button>
                  );
                })}
              </div>

              <div className="v04-material-record-detail">
                {displayedArtifact ? (
                  <article className="v04-verify-artifact" aria-label={displayedArtifact.source}>
                    <strong>{displayedArtifact.source}</strong>
                    <dl aria-label={`${displayedArtifact.source}的字段`}>
                      {displayedArtifact.fields.map((field) => (
                        <div key={field.id} className="v04-verify-field">
                          <dt>{field.label}</dt>
                          <dd>{field.value}</dd>
                          <button
                            type="button"
                            className="v04-field-citation-action"
                            aria-pressed={state.activeCitationIds.includes(`field:${field.id}`)}
                            aria-label={`引用这项记录：${displayedArtifact.source} ${field.label} ${field.value}`}
                            onClick={() => spec && onChange((current) => toggleCitation(spec, current, `field:${field.id}`))}
                          >
                            <Quotes size={13} weight="bold" aria-hidden="true" />
                            <span className="v04-visually-hidden">引用</span>
                          </button>
                        </div>
                      ))}
                    </dl>
                  </article>
                ) : null}
              </div>
            </div> : null}
          </section>
        ) : null}
      </div>

      {problemReply && onRegenerateSuggestedReply ? (
        <div className="v04-modal-layer">
          <button
            className="v04-drawer-scrim"
            type="button"
            tabIndex={-1}
            aria-label="关闭问题反馈对话框"
            onClick={() => setProblemReply(null)}
          />
          <section
            className="v04-suggestion-feedback-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="v04-suggestion-feedback-title"
            onKeyDown={(event) => {
              if (event.key === "Escape") setProblemReply(null);
            }}
          >
            <header>
              <div>
                <WarningCircle size={19} weight="duotone" aria-hidden="true" />
                <div>
                  <h2 id="v04-suggestion-feedback-title">这条回复哪里需要改？</h2>
                  <p>告诉欧拉问题，重新生成本轮回复。</p>
                </div>
              </div>
              <button
                className="v04-icon-button"
                type="button"
                onClick={() => setProblemReply(null)}
                aria-label="关闭问题反馈对话框"
                title="关闭"
              >
                <X size={18} weight="bold" aria-hidden="true" />
              </button>
            </header>
            <label>
              <span>问题描述</span>
              <textarea
                autoFocus
                value={problemFeedback}
                onChange={(event) => setProblemFeedback(event.currentTarget.value)}
                placeholder="例如：不要重复索取已经提交的照片，先基于现有材料回复。"
                maxLength={500}
              />
            </label>
            <footer>
              <button type="button" onClick={() => setProblemReply(null)}>取消</button>
              <button
                type="button"
                disabled={!problemFeedback.trim()}
                onClick={() => {
                  const reply = problemReply;
                  const feedback = problemFeedback.trim();
                  setProblemReply(null);
                  onRegenerateSuggestedReply(reply.reply, feedback);
                }}
              >重新生成回复</button>
            </footer>
          </section>
        </div>
      ) : null}

      {manualOpen ? (
        <div className="v04-modal-layer">
          <button
            className="v04-drawer-scrim"
            type="button"
            tabIndex={-1}
            aria-label="关闭本单手册遮罩"
            onClick={() => setManualOpen(false)}
          />
          <aside
            ref={manualDrawerRef}
            id="v04-case-manual-drawer"
            className="v04-global-manual-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="v04-case-manual-title"
            tabIndex={-1}
          >
            <div className="v04-notebook-header">
              <div>
                <BookOpen size={22} weight="duotone" aria-hidden="true" />
                <div>
                  <h2 id="v04-case-manual-title">查阅服务手册</h2>
                  <p>查找与当前处理直接相关的甲方规则</p>
                </div>
              </div>
              <button
                ref={manualCloseRef}
                className="v04-icon-button"
                type="button"
                onClick={() => setManualOpen(false)}
                aria-label="关闭本单手册"
              >
                <X size={20} weight="bold" aria-hidden="true" />
              </button>
            </div>
            <div className="v04-global-manual-body">
              <ManualReader state={state} onChange={onChange} />
            </div>
          </aside>
        </div>
      ) : null}

      {openTemplate ? (
        <ArtifactTemplateViewer
          template={openTemplate.template}
          context={openTemplate.context}
          onClose={() => setOpenTemplate(null)}
        />
      ) : null}
    </section>
  );
}
