import {
  BookOpen,
  Camera,
  Check,
  FileText,
  IdentificationCard,
  Package,
  Scroll,
  Truck,
} from "@phosphor-icons/react";
import { useState, type ComponentType } from "react";
import { SERVICE_MANUAL, clauseById } from "./manual";
import {
  findingLabel,
  markPair,
  openArtifact,
  requiredFindings,
  verificationRecord,
  type CaseVerificationSpec,
  type MarkClaim,
  type VerificationState,
} from "./verification";
import type { EvidenceKind } from "./types";

const ARTIFACT_ICONS: Readonly<Record<EvidenceKind, ComponentType<{ size?: number; weight?: "duotone" }>>> = {
  customer: FileText,
  order: Package,
  logistics: Truck,
  photo: Camera,
  device: IdentificationCard,
  account: Scroll,
  policy: Scroll,
};

export function ManualReader() {
  return (
    <details className="v04-manual-reader">
      <summary>
        <BookOpen size={16} weight="duotone" aria-hidden="true" />
        翻开《{SERVICE_MANUAL.brand}售后服务手册》（{SERVICE_MANUAL.version} 版）
      </summary>
      <div className="v04-manual-body">
        {SERVICE_MANUAL.chapters.map((chapter) => (
          <section key={chapter.id} aria-label={chapter.title}>
            <h3>{chapter.title}</h3>
            <dl>
              {chapter.clauses.map((clause) => (
                <div key={clause.id}>
                  <dt>{clause.id} {clause.title}</dt>
                  <dd>{clause.text}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <section aria-label="附录 型号档案">
          <h3>附录 型号档案</h3>
          {SERVICE_MANUAL.models.map((model) => (
            <article key={model.modelId}>
              <h4>{model.name}（序列号前缀 {model.serialPrefix}）</h4>
              <p>
                标配：{model.standardItems.map(({ name, reshipPrice }) =>
                  reshipPrice === null ? name : `${name}（补发 ¥${reshipPrice}）`).join("、")}
              </p>
              <p>坏点标准：{model.deadPixelStandard}</p>
              {model.advisories.map((advisory) => (
                <p key={advisory.id} className="v04-manual-advisory">
                  <strong>{advisory.title}</strong>
                  {advisory.serialBatches?.length
                    ? `（批次段 ${advisory.serialBatches[0]}–${advisory.serialBatches.at(-1)}）`
                    : null}
                  ：{advisory.text}
                </p>
              ))}
            </article>
          ))}
        </section>
      </div>
    </details>
  );
}

export function VerificationWorkbench({
  spec,
  state,
  onChange,
}: {
  readonly spec: CaseVerificationSpec;
  readonly state: VerificationState;
  /** 函数式更新：连续操作不会互相覆盖。 */
  readonly onChange: (updater: (current: VerificationState) => VerificationState) => void;
}) {
  const [selectedFieldIds, setSelectedFieldIds] = useState<readonly string[]>([]);
  const record = verificationRecord(spec, state);
  const openedArtifacts = spec.artifacts.filter(({ id }) =>
    state.openedArtifactIds.includes(id));
  const lastResponseIsFinding = state.lastResponse !== null &&
    spec.findings.some(({ statement }) => statement === state.lastResponse);

  const toggleField = (fieldId: string) => {
    setSelectedFieldIds((current) => {
      if (current.includes(fieldId)) return current.filter((id) => id !== fieldId);
      return current.length >= 2 ? [current[1], fieldId] : [...current, fieldId];
    });
  };

  const markSelected = (claim: MarkClaim) => {
    if (selectedFieldIds.length !== 2) return;
    const [fieldA, fieldB] = selectedFieldIds;
    onChange((current) => markPair(spec, current, fieldA, fieldB, claim).state);
    setSelectedFieldIds([]);
  };

  const proofTargets = requiredFindings(spec);

  return (
    <section className="v04-verify-workbench" aria-label="核验桌面">
      <div className="v04-verify-heading">
        <div>
          <h2>核验桌面</h2>
          <p>原始件不下结论。打开材料，选中两个字段，标记它们对不上还是相互印证。</p>
        </div>
        <span>
          已开 {openedArtifacts.length}/{spec.artifacts.length} 份，
          发现 {record.length}/{spec.findings.length} 条
        </span>
      </div>

      {proofTargets.length ? (
        <section className="v04-verify-targets" aria-label="本单待证明">
          <h3>本单待证明</h3>
          <ul>
            {proofTargets.map((finding) => {
              const satisfied = state.confirmedFindingIds.includes(finding.id);
              return (
                <li key={finding.id} className={satisfied ? "done" : ""}>
                  {satisfied
                    ? <Check size={13} weight="bold" aria-label="已证明" />
                    : <span className="v04-verify-target-slot" aria-label="待证明" />}
                  <span>{findingLabel(finding)}</span>
                </li>
              );
            })}
          </ul>
          <p>用材料里的字段支撑这些判断，处置路线才会解锁。</p>
        </section>
      ) : null}

      <div className="v04-verify-artifact-tabs" role="group" aria-label="订单原始件">
        {spec.artifacts.map((artifact) => {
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
              <span>{artifact.source}</span>
              {opened ? <Check size={13} weight="bold" aria-label="已打开" /> : null}
            </button>
          );
        })}
      </div>

      {openedArtifacts.length ? (
        <div className="v04-verify-artifacts">
          {openedArtifacts.map((artifact) => (
            <article key={artifact.id} className="v04-verify-artifact" aria-label={artifact.source}>
              <strong>{artifact.source}</strong>
              <div role="group" aria-label={`${artifact.source}的字段`}>
                {artifact.fields.map((field) => (
                  <button
                    type="button"
                    key={field.id}
                    className="v04-verify-field"
                    aria-pressed={selectedFieldIds.includes(field.id)}
                    onClick={() => toggleField(field.id)}
                  >
                    <small>{field.label}</small>
                    <span>{field.value}</span>
                  </button>
                ))}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="v04-verify-empty">先打开一份原始件。字段要亲眼看过才能标记。</p>
      )}

      <div className="v04-verify-mark-bar">
        <button
          type="button"
          className="v04-verify-mark"
          disabled={selectedFieldIds.length !== 2}
          onClick={() => markSelected("mismatch")}
        >
          这两项对不上
        </button>
        <button
          type="button"
          className="v04-verify-mark corroborate"
          disabled={selectedFieldIds.length !== 2}
          onClick={() => markSelected("corroborate")}
        >
          这两项相互印证
        </button>
        <small>
          {selectedFieldIds.length === 2
            ? "选择你的判断"
            : `再选 ${2 - selectedFieldIds.length} 个字段`}
        </small>
      </div>

      {state.lastResponse ? (
        <p
          className={`v04-verify-response ${lastResponseIsFinding ? "hit" : "neutral"}`}
          role="status"
        >
          {state.lastResponse}
        </p>
      ) : null}

      <section className="v04-verify-record" aria-label="核验记录">
        <h3>核验记录</h3>
        {record.length ? (
          <ol>
            {record.map((entry) => {
              const clause = entry.clauseId ? clauseById(entry.clauseId) : null;
              return (
                <li key={entry.findingId}>
                  <Check size={14} weight="bold" aria-hidden="true" />
                  <span>
                    {entry.statement}
                    {clause ? <small>依据手册 {clause.id}《{clause.title}》</small> : null}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p>还没有确认的发现。处置路线按核验记录解锁。</p>
        )}
      </section>

      <ManualReader />
    </section>
  );
}
