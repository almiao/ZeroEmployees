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
  ShieldCheck,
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
  assessFinding,
  askFollowUp,
  availableArtifacts,
  citeManualClause,
  findingReady,
  openArtifact,
  openManualClause,
  statementIsFlagged,
  verificationOnTime,
  verificationRecord,
  type AssessmentConclusion,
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
  const record = verificationRecord(spec, state);
  const visibleArtifacts = availableArtifacts(spec, state);
  const openedArtifacts = visibleArtifacts.filter(({ id }) => state.openedArtifactIds.includes(id));
  const flaggedStatements = spec.statements.filter(({ id }) => statementIsFlagged(state, id));
  const relevantFollowUpIds = new Set(flaggedStatements.flatMap(({ followUpIds }) => followUpIds));
  const relevantFindingIds = new Set(flaggedStatements.flatMap(({ findingIds }) => findingIds));
  const hasVerificationItem = flaggedStatements.length > 0;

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

  const assessmentFor = (findingId: string): AssessmentConclusion | null =>
    state.assessments.find((entry) => entry.findingId === findingId)?.conclusion ?? null;
  const relevantAssessments = state.assessments.filter(({ findingId }) => relevantFindingIds.has(findingId));
  const statementStatus = !hasVerificationItem
    ? "未建立核验项"
    : relevantAssessments.length === relevantFindingIds.size && relevantFindingIds.size > 0
      ? relevantAssessments.some(({ conclusion }) => conclusion === "mismatch")
        ? "仍有信息不一致"
        : relevantAssessments.some(({ conclusion }) => conclusion === "insufficient")
          ? "证据不足，需升级判断"
          : "现有材料支持陈述"
      : state.askedFollowUpIds.some((id) => relevantFollowUpIds.has(id))
        ? "澄清与核证中"
        : "待澄清";

  const onTime = verificationOnTime(spec, state);

  return (
    <section className="v04-verify-workbench" aria-label="核验桌面">
      <div className="v04-verify-heading">
        <div>
          <h2>争议核验桌面</h2>
          <p>引用客户消息建立核验项，先澄清，再根据有来源的记录作判断。</p>
        </div>
        <div className="v04-verify-heading-actions">
          {state.responseTurns > 0 ? (
            <span
              className={onTime ? "" : "late"}
              title="不会限制继续核验；往返过多会影响结案后的响应效率"
            >
              <ClockCountdown size={14} weight="duotone" aria-hidden="true" />
              {onTime
                ? `核验往返 ${state.responseTurns} 次`
                : `核验往返 ${state.responseTurns} 次，效率偏低`}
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
            为本单引用条款
          </button>
        </div>
      </div>

      <section className="v04-verify-statements" aria-label="客户消息中的待核实陈述">
        <div className="v04-verify-section-title">
          <div>
            <Quotes size={16} weight="duotone" aria-hidden="true" />
            <h3>本单核验项</h3>
          </div>
          <span className={hasVerificationItem ? "active" : ""}>{statementStatus}</span>
        </div>
        {flaggedStatements.length ? (
          <div className="v04-verify-statement-list">
            {flaggedStatements.map((statement) => (
              <article key={statement.id}>
                <span>{statement.speaker}原话</span>
                <q>{statement.quote}</q>
                <Check size={14} weight="bold" aria-label="已建立核验项" />
              </article>
            ))}
          </div>
        ) : (
          <div className="v04-verify-start-hint">
            <MagnifyingGlass size={18} weight="duotone" aria-hidden="true" />
            <div>
              <strong>尚未建立核验项</strong>
              <p>回到左侧会话，在需要确认的客户原话下点击“核验这条消息”。</p>
            </div>
          </div>
        )}
        <p className="v04-verify-guidance">核验项是内部工作记录，不代表客户说谎，也不会直接触发拒赔。</p>
      </section>

      {spec.followUps?.length ? (
        <section className="v04-verify-followups" aria-label="追问取证">
          <h3><ChatCircleDots size={15} weight="duotone" aria-hidden="true" />澄清与调查</h3>
          <p>先决定最小必要动作。可以问客户，也可以直接向后台、物流或维修中心取证。</p>
          <div>
            {spec.followUps
              .filter((followUp) => relevantFollowUpIds.has(followUp.id))
              .map((followUp) => {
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
                  disabled={asked || !hasVerificationItem}
                  onClick={() => onChange((current) => askFollowUp(spec, current, followUp.id))}
                >
                  <span>{followUp.label}</span>
                  <small>{asked ? "已完成" : targetLabel}</small>
                </button>
              );
            })}
          </div>
          {!hasVerificationItem ? <p className="v04-verify-blocked">先从左侧客户消息发起核验。</p> : null}
          {state.askedFollowUpIds.map((followUpId) => {
            const followUp = spec.followUps?.find(({ id }) => id === followUpId);
            if (!followUp || !relevantFollowUpIds.has(followUp.id)) return null;
            const sourceStatement = flaggedStatements.find(({ followUpIds }) => followUpIds.includes(followUp.id));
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
                      </div>
                    ))}
                  </dl>
                </article>
              ))}
            </div>
          ) : <p className="v04-verify-empty">先打开一份原始记录。每条记录都会保留来源。</p>}

          <section className="v04-verification-tasks" aria-label="核证任务">
            <div className="v04-verify-section-title">
              <div><ShieldCheck size={16} weight="duotone" aria-hidden="true" /><h3>记录核对结论</h3></div>
              <span>人工确认</span>
            </div>
            <p>系统不会替你判定客户真假。读完相关记录后，为每个明确问题留下结论。</p>
            <div className="v04-verification-task-list">
              {spec.findings
                .filter((finding) => relevantFindingIds.has(finding.id))
                .map((finding) => {
                  const ready = findingReady(spec, state, finding.id);
                  const assessment = assessmentFor(finding.id);
                  return (
                    <article key={finding.id} className={assessment ? "complete" : ""}>
                      <header>
                        <strong>{finding.requirementLabel ?? finding.statement}</strong>
                        <small>{ready ? "相关记录已打开" : "还需打开相关记录"}</small>
                      </header>
                      <div role="group" aria-label={`${finding.requirementLabel ?? finding.statement}的核对结论`}>
                        {([
                          ["support", "支持陈述"],
                          ["mismatch", "信息不一致"],
                          ["insufficient", "证据不足"],
                        ] as const).map(([conclusion, label]) => (
                          <button
                            type="button"
                            key={conclusion}
                            aria-pressed={assessment === conclusion}
                            disabled={!hasVerificationItem || !ready}
                            onClick={() => onChange((current) => assessFinding(spec, current, finding.id, conclusion))}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </article>
                  );
                })}
            </div>
          </section>

          {state.lastResponse ? (
            <p className="v04-verify-response neutral" role="status">
              {state.lastResponse}
            </p>
          ) : null}
      </div>

      <section className="v04-verify-record" aria-label="核验记录">
        <h3>核验记录</h3>
        {record.length ? (
          <ol>
            {record.map((entry) => {
              const clause = entry.clauseId ? clauseById(entry.clauseId) : null;
              return (
                <li key={entry.findingId}>
                  <Check size={14} weight="bold" aria-hidden="true" />
                  <span>{entry.statement}{clause ? <small>依据手册 {clause.id}《{clause.title}》</small> : null}</span>
                </li>
              );
            })}
          </ol>
        ) : <p>还没有确认的发现。成功核验会在这里生成可审计记录。</p>}
      </section>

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
                  <h2 id="v04-case-manual-title">为本单引用手册条款</h2>
                  <p>只把与当前判断直接相关的条款记入本单</p>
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
