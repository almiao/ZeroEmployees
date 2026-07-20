import {
  BookOpen,
  Camera,
  Check,
  ChatCircleDots,
  ClockCountdown,
  FileText,
  IdentificationCard,
  MagnifyingGlass,
  Package,
  Quotes,
  Scroll,
  Truck,
  X,
} from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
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
    <section className="v04-manual-reader" aria-label="澜川售后服务手册">
      <header className="v04-manual-header">
        <div>
          <BookOpen size={18} weight="duotone" aria-hidden="true" />
          <span>澜川科技</span>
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

export function VerificationWorkbench({
  spec,
  state,
  onChange,
}: {
  readonly spec: CaseVerificationSpec;
  readonly state: VerificationState;
  readonly onChange: (updater: (current: VerificationState) => VerificationState) => void;
}) {
  const [manualOpen, setManualOpen] = useState(false);
  const manualTriggerRef = useRef<HTMLButtonElement>(null);
  const manualDrawerRef = useRef<HTMLElement>(null);
  const manualCloseRef = useRef<HTMLButtonElement>(null);
  const visibleArtifacts = availableArtifacts(spec, state);
  const openedArtifacts = visibleArtifacts.filter(({ id }) => state.openedArtifactIds.includes(id));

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

  const onTime = verificationOnTime(spec, state);

  return (
    <section className="v04-verify-workbench" aria-label="调查与资料">
      <div className="v04-verify-heading">
        <div>
          <h2>调查与资料</h2>
          <p>查看原始记录，或向客户、物流、仓库和维修中心继续了解情况。</p>
        </div>
        <div className="v04-verify-heading-actions">
          {state.responseTurns > 0 ? (
            <span
              className={onTime ? "" : "late"}
              title="不会限制继续调查；往返过多会影响结案后的响应效率"
            >
              <ClockCountdown size={14} weight="duotone" aria-hidden="true" />
              {onTime
                ? `调查往返 ${state.responseTurns} 次`
                : `调查往返 ${state.responseTurns} 次，响应偏慢`}
            </span>
          ) : null}
          <button
            ref={manualTriggerRef}
            type="button"
            className="v04-case-manual-trigger"
            aria-expanded={manualOpen}
            aria-controls="v04-case-manual-drawer"
            onClick={() => setManualOpen(true)}
          >
            <BookOpen size={15} weight="duotone" aria-hidden="true" />
            查看服务手册
          </button>
        </div>
      </div>

      {spec.followUps?.length ? (
        <section className="v04-verify-followups" aria-label="追问取证">
          <h3><ChatCircleDots size={15} weight="duotone" aria-hidden="true" />澄清与调查</h3>
          <p>可以直接问客户，也可以向后台、物流或维修中心调取新资料。</p>
          <div>
            {spec.followUps.map((followUp) => {
              const asked = state.askedFollowUpIds.includes(followUp.id);
              const targetLabel = followUp.target === "customer"
                ? "向客户澄清"
                : followUp.target === "logistics"
                  ? "调取物流记录"
                  : followUp.target === "warehouse"
                    ? "查询仓库"
                    : "查询维修中心";
              return (
                <button
                  type="button"
                  key={followUp.id}
                  disabled={asked}
                  onClick={() => onChange((current) => askFollowUp(spec, current, followUp.id))}
                >
                  <span>{followUp.label}</span>
                  <small>{asked ? "已完成" : targetLabel}</small>
                </button>
              );
            })}
          </div>
          {state.askedFollowUpIds.map((followUpId) => {
            const followUp = spec.followUps?.find(({ id }) => id === followUpId);
            if (!followUp) return null;
            const sourceStatement = spec.statements.find(({ followUpIds }) => followUpIds.includes(followUp.id));
            return (
              <article className="v04-verify-interview-result" key={followUp.id}>
                <strong>{followUp.target === "customer" ? `${sourceStatement?.speaker ?? "客户"}回应` : "调查返回"}</strong>
                <p>{followUp.response}</p>
                {followUp.revisedStatement ? <blockquote>修正后的陈述：{followUp.revisedStatement}</blockquote> : null}
              </article>
            );
          })}
        </section>
      ) : null}

      <div className="v04-deep-evidence-pane">
          <div className="v04-evidence-heading v04-deep-material-heading">
            <div>
              <h2>后台资料</h2>
              <p>与其他客诉单使用相同目录；调查返回的新记录会进入对应栏目。</p>
            </div>
            <span>{openedArtifacts.length}/{visibleArtifacts.length}</span>
          </div>
          <div className="v04-case-material-directory" role="group" aria-label="订单原始件">
            {CASE_MATERIAL_SECTIONS.map((section) => {
              const sectionArtifacts = visibleArtifacts.filter(({ kind }) => section.kinds.includes(kind));
              return (
                <section key={section.id}>
                  <h3>{section.label}</h3>
                  {sectionArtifacts.length ? sectionArtifacts.map((artifact) => {
                    const Icon = ARTIFACT_ICONS[artifact.kind];
                    const opened = state.openedArtifactIds.includes(artifact.id);
                    return (
                      <button
                        type="button"
                        key={artifact.id}
                        aria-pressed={opened}
                        onClick={() => onChange((current) => openArtifact(current, artifact.id))}
                      >
                        <Icon size={16} weight="duotone" aria-hidden="true" />
                        <span><strong>{artifact.source}</strong><small>{opened ? "已打开" : "点击查看原始记录"}</small></span>
                        {opened ? <Check size={13} weight="bold" aria-label="已打开" /> : null}
                      </button>
                    );
                  }) : <p>暂无记录</p>}
                </section>
              );
            })}
          </div>

          {openedArtifacts.length ? (
            <div className="v04-verify-artifacts">
              {openedArtifacts.map((artifact) => (
                <article key={artifact.id} className="v04-verify-artifact" aria-label={artifact.source}>
                  <strong>{artifact.source}</strong>
                  <dl aria-label={`${artifact.source}的字段`}>
                    {artifact.fields.map((field) => (
                      <div key={field.id} className="v04-verify-field">
                        <dt>{field.label}</dt>
                        <dd>{field.value}</dd>
                        <button
                          type="button"
                          className="v04-field-citation-action"
                          aria-pressed={state.activeCitationIds.includes(`field:${field.id}`)}
                          aria-label={`引用这项记录：${artifact.source} ${field.label} ${field.value}`}
                          onClick={() => onChange((current) => toggleCitation(spec, current, `field:${field.id}`))}
                        >
                          <Quotes size={13} weight="bold" aria-hidden="true" />
                          引用
                        </button>
                      </div>
                    ))}
                  </dl>
                </article>
              ))}
            </div>
          ) : <p className="v04-verify-empty">先打开一份原始记录。每条记录都会保留来源。</p>}

          {state.lastResponse ? (
            <p className="v04-verify-response neutral" role="status">
              {state.lastResponse}
            </p>
          ) : null}
      </div>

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
    </section>
  );
}
